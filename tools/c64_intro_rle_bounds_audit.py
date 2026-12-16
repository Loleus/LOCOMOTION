#!/usr/bin/env python3
"""Verify the recovered PRESTIGE RLE bytes and both decoder outcomes.

The later unpacked_game.bin snapshot has $FF/$FF at $D123/$D124. A seeded
FLT-PRG load trace proves the bytes at that source location were $06/$80 after
the initial SPACE wait. That two-byte difference changes a short 6x$80 run to
a 255x$FF run, which causes $9F88 to skip its exact $3F40 endpoint.
"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from emu6502 import CPU
from c64_raster_machine import C64RasterCPU

RAW = (ROOT / 'tools/unpacked_game.bin').read_bytes()
BITMAP_START = 0x2000
BITMAP_BYTES = 8000
BITMAP_END = BITMAP_START + BITMAP_BYTES
MARKER = 0x19
RETURN_PC = 0x0200
PRESTIGE_FIXES = {0xD123: 0x06, 0xD124: 0x80}


def decode_stream(memory: bytes | bytearray, start: int):
    output = bytearray()
    source = start
    runs = []
    while len(output) < BITMAP_BYTES:
        at = source
        value = memory[source]
        source += 1
        count = 1
        if value == MARKER:
            count = memory[source] or 256
            value = memory[source + 1]
            source += 2
            runs.append((at, len(output), count, value))
        output.extend(bytes((value,)) * count)
    return bytes(output), source, len(output), runs


class BoundaryCPU(CPU):
    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        if BITMAP_END <= address < 0x4000:
            self.boundary_write = (address, value & 0xFF, self.PC, self.Y)
            raise RuntimeError('bitmap boundary crossed')
        super().wr(address, value)


def make_rle_cpu(memory: bytes | bytearray, source: int) -> BoundaryCPU:
    cpu = BoundaryCPU(memory)
    cpu.mem[1] = 0x37
    cpu.SP = 0xFD
    cpu.push((RETURN_PC - 1) >> 8)
    cpu.push((RETURN_PC - 1) & 0xFF)
    cpu.mem[0xDA] = source & 0xFF
    cpu.mem[0xDB] = source >> 8
    cpu.PC = 0x9F88
    return cpu


def run_until_return(cpu: BoundaryCPU, limit: int = 200_000) -> int:
    for steps in range(limit):
        if cpu.PC == RETURN_PC:
            return steps
        cpu.step()
    raise AssertionError(f'$9F88 did not return; PC=${cpu.PC:04X}')


# The late snapshot has a corrupted/modified run; pin why its old preview was
# noisy and why it crossed the decoder's exact-equality endpoint check.
raw_prefix, raw_end, raw_full, raw_runs = decode_stream(RAW, 0xD000)
assert RAW[0xD123:0xD125] == bytes.fromhex('ff ff')
assert raw_end == 0xD7DC and raw_full == 8180
assert (0xD122, 3264, 255, 0xFF) in raw_runs
raw_cpu = make_rle_cpu(RAW, 0xD000)
try:
    for _ in range(200_000):
        raw_cpu.step()
except RuntimeError as error:
    assert str(error) == 'bitmap boundary crossed'
else:
    raise AssertionError('late snapshot unexpectedly returned at the $3F40 endpoint')
assert raw_cpu.boundary_write == (0x3F40, 0xFF, 0x9FBF, 0x4B), raw_cpu.boundary_write
assert bytes(raw_cpu.mem[BITMAP_START:BITMAP_END]) == raw_prefix[:BITMAP_BYTES]

# The seeded PRG load trace recovers $06/$80, reducing the run to six $80
# bytes. The next source runs then fill exactly 8,000 bytes and $9F88 returns.
clean_memory = bytearray(RAW)
for address, value in PRESTIGE_FIXES.items():
    clean_memory[address] = value
assert clean_memory[0xD123:0xD125] == bytes.fromhex('06 80')
clean_prefix, clean_end, clean_full, clean_runs = decode_stream(clean_memory, 0xD000)
assert clean_end == 0xD7DF and clean_full == BITMAP_BYTES
assert clean_runs[-1] == (0xD7DC, 7931, 69, 0xFF)
clean_cpu = make_rle_cpu(clean_memory, 0xD000)
clean_steps = run_until_return(clean_cpu)
assert bytes(clean_cpu.mem[BITMAP_START:BITMAP_END]) == clean_prefix
assert (clean_cpu.mem[0xDA] | clean_cpu.mem[0xDB] << 8) == 0xD7DF
assert (clean_cpu.mem[0xDC] | clean_cpu.mem[0xDD] << 8) == BITMAP_END

# Run the source startup path with only those two loader-proven bytes fixed.
# It now reaches the page copy and enables multicolor for PRESTIGE.
class StartupCPU(C64RasterCPU):
    pass

boot = StartupCPU(clean_memory)
boot.PC = 0x8000
boot.SP = 0xFF
boot.mem[1] = 0x37
for boot_steps in range(3_000_000):
    if boot.PC == 0x9E47:  # return from $9EA8; $D016 has just been set to $D8
        break
    boot.step()
else:
    raise AssertionError(f'cleaned FLT startup did not reach PRESTIGE setup; PC=${boot.PC:04X}')
assert bytes(boot.mem[BITMAP_START:BITMAP_END]) == clean_prefix
assert bytes(boot.mem[0x0400:0x0800]) == bytes(clean_memory[0xF000:0xF400])
assert bytes(boot.color_ram) == bytes(value & 0x0F for value in clean_memory[0xF400:0xF800])
assert boot.vic[0x16] == 0xD8

# The final LOCOMOTION card remains a clean, unmodified control stream.
final_prefix, final_end, final_full, _ = decode_stream(RAW, 0xD800)
assert final_end == 0xEBAF and final_full == BITMAP_BYTES
final_cpu = make_rle_cpu(RAW, 0xD800)
final_steps = run_until_return(final_cpu)
assert bytes(final_cpu.mem[BITMAP_START:BITMAP_END]) == final_prefix

print('PRESTIGE source RLE audit ok:')
print('  late snapshot $D123/$D124=$FF/$FF adds a 249-byte bogus $FF run and crosses $3F40 by 180 bytes;')
print(f'  loaded-state $D123/$D124=$06/$80 restores exact 8,000-byte decode to $D7DF; $9F88 returns after {clean_steps:,} instructions;')
print(f'  natural FLT snapshot path reaches $9EA8 copy + D016=$D8 after {boot_steps:,} instructions; final LOCOMOTION control returns after {final_steps:,}.')
print('  This is a corrected FLT loaded-state trace, not proof of the separate PRG [I] startup.')

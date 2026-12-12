#!/usr/bin/env python3
"""Execute both RLE streams at $9F88 in the FLT-derived memory snapshot.

`unpacked_game.bin` comes from `tools/unpack_space.py`, which starts the
FairLight FLT PRG at $080B and saves post-depack RAM. This is not an execution
of the `[I]` PRG boot. The audit runs the actual 6502 routine found in that
snapshot and compares its visible 8,000-byte outputs with the exporter; the
first stream crosses the screen boundary while the final-card stream returns.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU
from c64_raster_machine import C64RasterCPU

MEMORY = (Path(__file__).resolve().parent / 'unpacked_game.bin').read_bytes()
DEST = 0x2000
VISIBLE_BYTES = 8000
END = DEST + VISIBLE_BYTES
MARKER = 0x19


def decode_visible(start: int) -> tuple[bytes, int, int, list[tuple[int, int, int, int]]]:
    """Decode whole source runs; return visible bytes, source end, full size, runs."""
    source = start
    output = bytearray()
    runs = []
    while len(output) < VISIBLE_BYTES:
        at = source
        value = MEMORY[source]
        source += 1
        length = 1
        if value == MARKER:
            count = MEMORY[source]
            value = MEMORY[source + 1]
            source += 2
            length = count or 256
            runs.append((at, len(output), length, value))
        output.extend(bytes((value,)) * length)
    return bytes(output[:VISIBLE_BYTES]), source, len(output), runs


class OutputBoundaryReached(Exception):
    pass


class ProbeCPU(CPU):
    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        if END <= address < 0x4000:
            self.extra_write = (address, value & 0xFF, self.PC, self.Y,
                                self.mem[0xDA] | self.mem[0xDB] << 8,
                                self.mem[0xDC] | self.mem[0xDD] << 8,
                                self.mem[0x9FFB])
            raise OutputBoundaryReached
        super().wr(address, value)


def make_cpu(source: int) -> ProbeCPU:
    cpu = ProbeCPU(MEMORY)
    cpu.mem[1] = 0x37
    cpu.SP = 0xFD
    # The decoder is normally called with JSR from $9E3E. Only its return
    # target matters here; use $0200 so a clean RTS is straightforward to test.
    cpu.push(0x01)
    cpu.push(0xFF)
    cpu.mem[0xDA] = source & 0xFF
    cpu.mem[0xDB] = source >> 8
    cpu.PC = 0x9F88
    return cpu


def run_to_return(cpu: ProbeCPU) -> int:
    for steps in range(200_000):
        if cpu.PC == 0x0200:
            return steps
        cpu.step()
    raise AssertionError(f'6502 RLE did not return; PC=${cpu.PC:04X}')


# Verify that the first RLE source expands to the exported visible bitmap but
# its final whole run crosses the $3F40 endpoint before the routine checks it.
first_source = 0xD000
first_expected, first_end, first_full_size, first_runs = decode_visible(first_source)
last = first_runs[-1]
assert first_end == 0xD7DC, f'unexpected first RLE source end: ${first_end:04X}'
assert first_full_size == 8180, f'unexpected complete first output size: {first_full_size}'
assert last == (0xD7D9, 7925, 255, 0xFF), f'unexpected final first run: {last!r}'
assert first_full_size - VISIBLE_BYTES == 180
assert MEMORY[0x9F88:0x9FB2] == bytes.fromhex(
    'a9 34 85 01 a9 00 85 dc a9 20 85 dd a0 00 b1 da c9 19 '
    'f0 16 91 dc 20 cb 9f a5 dc c9 40 d0 ed a5 dd c9 3f d0 e7 '
    'a9 35 85 01 60'
), 'source routine or endpoint compare changed'

first_cpu = make_cpu(first_source)
try:
    for _ in range(200_000):
        first_cpu.step()
except OutputBoundaryReached:
    pass
else:
    raise AssertionError('first source RLE unexpectedly returned without crossing $3F40')

address, value, pc_after, y, src_ptr, dst_ptr, run_count = first_cpu.extra_write
assert (address, value) == (END, 0xFF)
assert pc_after == 0x9FBF and y == 0x4B
assert src_ptr == 0xD7D9 and dst_ptr == 0x3EF5 and run_count == 0xFF
assert bytes(first_cpu.mem[DEST:END]) == first_expected, 'first source CPU bitmap differs from exported visible pixels'
print('FLT snapshot first bitmap ($D000 / PRESTIGE candidate): visible 8,000 CPU output bytes match source decode;')
print('  final $19/$FF/$FF run crosses $3F40 by 180 bytes; first extra store $3F40=$FF at $9FBD, Y=$4B.')

# The last LOCOMOTION card is a control case: its source runs end exactly on
# the visible endpoint, so the same 6502 routine returns normally.
last_source = 0xD800
last_expected, last_end, last_full_size, _ = decode_visible(last_source)
assert last_end == 0xEBAF, f'unexpected final-card RLE end: ${last_end:04X}'
assert last_full_size == VISIBLE_BYTES, f'final-card output should end exactly at 8,000 bytes, got {last_full_size}'
last_cpu = make_cpu(last_source)
last_steps = run_to_return(last_cpu)
assert getattr(last_cpu, 'extra_write', None) is None, 'final-card RLE crossed the visible endpoint'
assert (last_cpu.mem[0xDC] | last_cpu.mem[0xDD] << 8) == END
assert (last_cpu.mem[0xDA] | last_cpu.mem[0xDB] << 8) == last_end, 'final-card source pointer did not advance forward from $D800'
assert bytes(last_cpu.mem[DEST:END]) == last_expected, 'final-card CPU bitmap differs from exported visible pixels'
print(f'Final LOCOMOTION card ($D800): clean $9F88 return after {last_steps} instructions;')
print('  all 8,000 CPU output bytes match the exported source bitmap exactly.')


class NaturalBootBoundary(Exception):
    pass


class BootProbe(C64RasterCPU):
    def __init__(self, memory: bytes):
        super().__init__(memory)
        self.text_strings: list[int] = []
        self.endpoint_writes: list[tuple[int, int]] = []

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        if address in (0x9FA4, 0x9FAA):
            self.endpoint_writes.append((address, value & 0xFF))
        # Ignore earlier bitmap-clear writes; stop only on the first RLE repeat
        # store that crosses the visible end in the natural $8000 startup trace.
        if address == END and self.PC in (0x9FBD, 0x9FBF):
            self.boot_boundary = (
                address, value & 0xFF, self.PC, self.Y,
                self.mem[0xDA] | self.mem[0xDB] << 8,
                self.mem[0xDC] | self.mem[0xDD] << 8,
                self.mem[0x9FFB], self.irq_count,
            )
            raise NaturalBootBoundary
        super().wr(address, value)


boot = BootProbe(MEMORY)
boot.PC = 0x8000
boot.SP = 0xFF
boot.mem[1] = 0x37
for boot_steps in range(3_500_000):
    if boot.PC == 0x9E88:
        boot.text_strings.append(boot.mem[0x31] | boot.mem[0x32] << 8)
    try:
        boot.step()
    except NaturalBootBoundary:
        break
else:
    raise AssertionError(f'natural $8000 startup did not reach the first RLE overrun; PC=${boot.PC:04X}')

assert boot.text_strings == [0x88BC, 0x88CE], f'unexpected text-card order: {boot.text_strings!r}'
assert not boot.endpoint_writes, f'first-card endpoint was patched before decode: {boot.endpoint_writes!r}'
assert bytes(boot.mem[DEST:END]) == first_expected, 'natural $8000 first-card visible bitmap differs from the source decode'
boot_address, boot_value, boot_pc, boot_y, boot_src, boot_dst, boot_count, boot_irqs = boot.boot_boundary
assert (boot_address, boot_value, boot_pc, boot_y, boot_src, boot_dst, boot_count) == (
    END, 0xFF, 0x9FBF, 0x4B, 0xD7D9, 0x3EF5, 0xFF,
)
print('Snapshot diagnostic continuation ($8000, FLT-derived RAM): text masks $88BC then $88CE;')
print(f'  first bitmap boundary write reproduced after {boot_steps} instructions / {boot_irqs} IRQs; endpoint bytes were not patched.')
print('  This confirms only the FLT-derived snapshot path, not either variant’s complete original boot.')

#!/usr/bin/env python3
"""Verify the FLT menu-state sprite wipe from its original 6502 routines.

This is an isolated source-routine audit, not a full boot or VIC screenshot.
It executes $9A5E (start a sprite-pattern sequence) and $9A4B (advance one
raster tick) from the FLT post-depack snapshot, checks the 23 source frames at
$C000, and verifies the call/register data that links the wipe to state 1's
screen-draw path. No state byte is forced and no original code/data is patched.
"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
FRAME_BASE = 0xC000
FRAME_BYTES = 64
FRAME_COUNT = 23
SPRITE_BUFFER = 0x0380
RETURN_PC = 0x0200


def call(cpu: CPU, address: int, limit: int = 100_000) -> None:
    """Execute a source routine through RTS using a private sentinel return."""
    cpu.SP = 0xFF
    cpu.push((RETURN_PC - 1) >> 8)
    cpu.push((RETURN_PC - 1) & 0xFF)
    cpu.PC = address
    for _ in range(limit):
        if cpu.PC == RETURN_PC:
            return
        cpu.step()
    raise AssertionError(f'${address:04X} did not return; PC=${cpu.PC:04X}')


def frame_source(index: int) -> bytes:
    return MEMORY[FRAME_BASE + index * FRAME_BYTES:FRAME_BASE + (index + 1) * FRAME_BYTES]


def transformed(source: bytes, mode: int) -> bytes:
    return source if mode == 1 else bytes(value ^ 0xFF for value in source)


def trace_sequence(mode: int) -> list[bytes]:
    cpu = CPU(MEMORY)
    cpu.mem[1] = 0x37
    cpu.X = mode
    call(cpu, 0x9A5E)
    assert cpu.mem[0x9A96] == mode
    assert cpu.mem[0x9A97] == 64
    assert cpu.mem[0x9A98] == 0

    frames = [bytes(cpu.mem[SPRITE_BUFFER:SPRITE_BUFFER + FRAME_BYTES])]
    assert frames[0] == transformed(frame_source(0), mode)
    for tick in range(1, FRAME_COUNT + 1):
        call(cpu, 0x9A4B)
        frames.append(bytes(cpu.mem[SPRITE_BUFFER:SPRITE_BUFFER + FRAME_BYTES]))
        if tick < FRAME_COUNT:
            assert frames[-1] == transformed(frame_source(tick), mode), (
                f'mode {mode} tick {tick} is not source frame {tick}')
        else:
            assert cpu.mem[0x9A96] == 0 and cpu.mem[0x9A97] == 0
            assert frames[-1] == transformed(frame_source(FRAME_COUNT - 1), mode), (
                'the terminating IRQ should retain frame 22')
    return frames


# State 0 dispatches through $808F to state 1; its draw path reaches $8574.
assert MEMORY[0x8079:0x807D] == bytes.fromhex('8f 80 e2 80')
assert MEMORY[0x808F:0x8097] == bytes.fromhex('a9 01 8d 0c 9e 4c 67 80')
assert MEMORY[0x812D:0x8130] == bytes.fromhex('20 74 85')
assert MEMORY[0x8574:0x857F] == bytes.fromhex('a2 02 20 5e 9a a9 3b 8d 26 86 60')
assert MEMORY[0x8664:0x866C] == bytes.fromhex('ad 97 9a f0 06 20 4b 9a')

# Seven hires sprites form a contiguous horizontal strip after D010 extends
# sprites 5 and 6. The IRQ reuses them at four later Y coordinates; their
# initial Y is 50. X/Y expansion doubles each 24x21 source sprite to 48x42.
xy = MEMORY[0x954C:0x955C]
coords = [(xy[i], xy[i + 1]) for i in range(0, 16, 2)]
assert coords == [(24, 50), (72, 50), (120, 50), (168, 50),
                   (216, 50), (8, 50), (56, 50)] + [(100, 100)]
assert MEMORY[0x9564:0x956C] == bytes((0,) * 7 + (1,))
assert MEMORY[0x956C:0x9573] == bytes.fromhex('60 ff 00 01 01 7f 7f')
assert MEMORY[0x955C:0x9564] == bytes((0x0E,) * 7 + (0x38,))
assert MEMORY[0x86B6:0x86BA] == bytes((0x5C, 0x86, 0xB0, 0xDA))

# Each source frame adds black-pixel coverage from an empty 24x21 sprite to
# a full one. The first two set pixels are at opposite corners; with mode 2's
# inversion these become two reveal holes that grow toward the center. Counts
# exclude each 64-byte frame slot's unused 64th pad byte.
coverage = [sum(value.bit_count() for value in frame_source(index)[:63])
            for index in range(FRAME_COUNT)]
assert coverage[0] == 0 and coverage[-1] == 504
assert coverage == sorted(coverage)
first_pixels = []
first = frame_source(1)
for y in range(21):
    for x in range(24):
        if first[y * 3 + x // 8] & (0x80 >> (x % 8)):
            first_pixels.append((y, x))
assert first_pixels == [(0, 0), (20, 23)]

uncover = trace_sequence(2)
cover = trace_sequence(1)
assert uncover[0] == bytes([0xFF]) * FRAME_BYTES
assert uncover[FRAME_COUNT - 1][:63] == bytes(63)
assert cover[0][:63] == bytes(63)
assert cover[FRAME_COUNT - 1][:63] == bytes([0xFF]) * 63

print('FLT state-1 sprite wipe source audit ok: $80E2 -> $8574 -> $9A5E;')
print('  23 source frames at $C000 grow from two opposite-corner pixels to a full 24x21 mask;')
print('  seven 48x42 expanded sprites are multiplexed into five screen bands; mode 2 uncovers, mode 1 covers, one step per raster IRQ.')

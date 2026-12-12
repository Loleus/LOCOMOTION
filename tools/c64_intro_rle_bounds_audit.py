#!/usr/bin/env python3
"""Check the first intro bitmap RLE stream against the 6502 output boundary.

The PNG exporter intentionally crops the final RLE run to the 8,000 visible
bitmap bytes. This audit checks what the original $9F88 routine actually does:
its repeat loop finishes a run before checking the destination endpoint.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU

MEMORY = (Path(__file__).resolve().parent / 'unpacked_game.bin').read_bytes()
SOURCE = 0xD000
DEST = 0x2000
VISIBLE_BYTES = 8000
END = DEST + VISIBLE_BYTES
MARKER = 0x19

# Sum complete runs, rather than truncating the final run as the image exporter
# does. This is the 6502 routine's effective behavior: it cannot stop mid-run.
source = SOURCE
output = 0
blocks = []
while output < VISIBLE_BYTES:
    at = source
    value = MEMORY[source]
    source += 1
    if value == MARKER:
        count = MEMORY[source]
        value = MEMORY[source + 1]
        source += 2
        length = count or 256
        blocks.append((at, output, length, value))
    else:
        length = 1
    output += length

last = blocks[-1]
assert output == 8180, f'unexpected complete-run output size: {output}'
assert source == 0xD7DC, f'unexpected RLE source end: ${source:04X}'
assert last == (0xD7D9, 7925, 255, 0xFF), f'unexpected final run: {last!r}'
assert output - VISIBLE_BYTES == 180
assert MEMORY[0x9F88:0x9FB2] == bytes.fromhex(
    'a9 34 85 01 a9 00 85 dc a9 20 85 dd a0 00 b1 da c9 19 '
    'f0 16 91 dc 20 cb 9f a5 dc c9 40 d0 ed a5 dd c9 3f d0 e7 '
    'a9 35 85 01 60'
), 'source routine or endpoint compare changed'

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


cpu = ProbeCPU(MEMORY)
cpu.mem[1] = 0x37
cpu.SP = 0xFD
# Recreate the call frame for JSR $9F88; the routine sets its own input/output
# state apart from the source pointer at $DA/$DB.
cpu.push(0x9E)
cpu.push(0x3E)
cpu.mem[0xDA] = SOURCE & 0xFF
cpu.mem[0xDB] = SOURCE >> 8
cpu.PC = 0x9F88
for _ in range(200_000):
    try:
        cpu.step()
    except OutputBoundaryReached:
        break
else:
    raise AssertionError('6502 RLE did not reach the first padding byte')

address, value, pc_after, y, src_ptr, dst_ptr, run_count = cpu.extra_write
assert (address, value) == (END, 0xFF)
assert pc_after == 0x9FBF and y == 0x4B
assert src_ptr == 0xD7D9 and dst_ptr == 0x3EF5 and run_count == 0xFF
print('RLE boundary mismatch reproduced: final $19/$FF/$FF run starts at output '
      '7925, crosses $3F40 by 180 bytes; first extra store is '
      '$3F40=$FF (6502 PC $9FBD, Y=$4B).')

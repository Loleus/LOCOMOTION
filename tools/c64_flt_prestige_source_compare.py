#!/usr/bin/env python3
"""Trace when the FLT PRG loads the $D000 title-card stream.

Starts at the FLT wrapper's $080B entry, observes the first $0FE0 input wait,
then supplies the same single SPACE matrix value used by unpack_space.py and
captures the memory after its measured 8M-instruction continuation. This test
compares that state to the later unpacked_game.bin snapshot; it is not a full
C64 boot or a trace of PRG [I].
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU

ROOT = Path(__file__).resolve().parent.parent
PRG = ROOT / 'asm' / 'FLT-LOCOMOTION+2.PRG'
LATER = ROOT / 'tools' / 'unpacked_game.bin'
WAIT_PC = 0x0FE0
LEAVE_WAIT_PC = 0x0FF3
MAX_STEPS_TO_WAIT = 5_000_000
CONTINUATION_STEPS = 8_000_000

blob = PRG.read_bytes()
load = blob[0] | (blob[1] << 8)
memory = bytearray(0x10000)
memory[load:load + len(blob) - 2] = blob[2:]
cpu = CPU(memory)
cpu.PC = 0x080B
cpu.SP = 0xFF
cpu.mem[1] = 0x37

for steps in range(MAX_STEPS_TO_WAIT):
    if cpu.PC == WAIT_PC:
        break
    cpu.step()
else:
    raise AssertionError(f'FLT PRG did not reach first input wait; PC=${cpu.PC:04X}')

pre_input = bytes(cpu.mem[0xD000:0xD010])
assert pre_input == bytes.fromhex('a2 0e 50 a0 52 54 58 50 06 56 a0 50 58 58 50 0e')

# Mirror the seeded SPACE press/release used by tools/unpack_space.py.
cpu.keyval = 0xEF
for key_steps in range(MAX_STEPS_TO_WAIT):
    if cpu.PC == LEAVE_WAIT_PC:
        break
    cpu.step()
else:
    raise AssertionError(f'SPACE did not leave first wait; PC=${cpu.PC:04X}')
cpu.keyval = 0xFF
for _ in range(CONTINUATION_STEPS):
    cpu.step()

loaded = bytes(cpu.mem[0xD000:0xD800])
later = LATER.read_bytes()
assert len(later) == 0x10000
later_payload = later[0xD000:0xD800]
differences = [i for i, (actual, expected) in enumerate(zip(loaded, later_payload)) if actual != expected]
assert differences == [0x123, 0x124], f'unexpected post-input payload differences: {differences!r}'
assert loaded[:16] == bytes.fromhex('19 ff 55 19 ff 55 19 ff 55 19 ff 55 19 ff 55 19')
assert loaded[0x123:0x125] == bytes.fromhex('06 80')
assert later_payload[0x123:0x125] == bytes.fromhex('ff ff')

print(f'FLT PRG reached first $0FE0 wait after {steps:,} instructions.')
print(f'  before the seeded SPACE input, $D000 begins {pre_input.hex(" ")}')
print(f'  after leaving the wait and {CONTINUATION_STEPS:,} more instructions, $D000 begins {loaded[:16].hex(" ")}')
print(f'  $D000-$D7FF differs from unpacked_game.bin at two bytes: '
      f'$D123/$D124 are {loaded[0x123:0x125].hex(" ")} in the seeded loaded state, '
      f'{later_payload[0x123:0x125].hex(" ")} in the later snapshot.')
print('  The late snapshot changed the RLE run length/value and adds 249 bogus bytes; the source-loaded pair restores an exact 8,000-byte decode.')

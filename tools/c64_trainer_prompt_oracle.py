#!/usr/bin/env python3
"""Exercise the checked-in trainer's two Y/N prompts with scripted GETIN keys.

The image is entered at its source-referenced $0F00 prompt. The KERNAL GETIN
call is replaced only in this test harness by a key queue; this is not a C64
boot, keyboard-matrix emulation, or evidence about a trainer in every release.
"""
from collections import deque
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU

IMAGE = Path(__file__).resolve().with_name('unpacked_game.bin').read_bytes()


class ScriptedGetinCPU(CPU):
    def __init__(self, memory: bytes, keys: list[int]):
        super().__init__(memory)
        self.keys = deque(keys)
        self.keys_read: list[int] = []

    def step(self) -> None:
        if self.PC == 0xFFE4:  # KERNAL GETIN: return one scripted key, then RTS.
            if not self.keys:
                raise AssertionError(f'trainer requested an unscripted key at PC=${self.PC:04X}')
            key = self.keys.popleft()
            self.keys_read.append(key)
            low = self.pop()
            high = self.pop()
            self.PC = (((high << 8) | low) + 1) & 0xFFFF
            self.A = self.nz(key)
            return
        super().step()


def run(keys: list[int], yes_crashes: bool, yes_stop_time: bool) -> ScriptedGetinCPU:
    cpu = ScriptedGetinCPU(IMAGE, keys)
    cpu.PC = 0x0121  # source jump to $0F00, after the loader banks in KERNAL
    cpu.SP = 0xFF
    cpu.mem[1] = 0x37  # source's preceding $0121 path exposes KERNAL and I/O

    for _ in range(20_000):
        if cpu.PC == 0x7FE0:
            break
        cpu.step()
    else:
        raise AssertionError(f'trainer did not hand off to $7FE0; PC=${cpu.PC:04X}')

    assert not cpu.keys, f'unused scripted keys: {list(cpu.keys)}'
    assert cpu.mem[0x70C2] == (0x2C if yes_crashes else 0xCE)
    assert cpu.mem[0x6E1A] == (0x2C if yes_stop_time else 0x20)
    assert cpu.mem[0x70C3:0x70C5] == bytes((0x1A, 0x6C)), 'first self-modifying operand changed'
    assert cpu.mem[0x6E1B:0x6E1D] == bytes((0x02, 0x70)), 'second self-modifying operand changed'
    assert cpu.mem[0x0400:0x0428] == IMAGE[0x0F87:0x0FAF], 'second prompt row was not drawn'
    return cpu


# The source checks only PETSCII Y ($59) and N ($4E). Other keys, including
# SPACE, are consumed but ignored while waiting for one of those two answers.
yy = run([0x59, 0x59], True, True)
nn = run([0x4E, 0x4E], False, False)
y_n = run([0x59, 0x4E], True, False)
ignored = run([0x20, 0x59, 0x20, 0x4E], True, False)

assert yy.keys_read == [0x59, 0x59]
assert nn.keys_read == [0x4E, 0x4E]
assert y_n.keys_read == [0x59, 0x4E]
assert ignored.keys_read == [0x20, 0x59, 0x20, 0x4E]

assert IMAGE[0x0121:0x0124] == bytes((0x4C, 0x00, 0x0F)), 'image entry must jump to $0F00'
assert IMAGE[0x0F20:0x0F23] == bytes((0x20, 0xE4, 0xFF))
assert IMAGE[0x0F46:0x0F49] == bytes((0x20, 0xE4, 0xFF))
assert IMAGE[0x70C2:0x70C5] == bytes((0xCE, 0x1A, 0x6C)), 'expected DEC $6C1A patch site'
assert IMAGE[0x6E1A:0x6E1D] == bytes((0x20, 0x02, 0x70)), 'expected JSR $7002 patch site'
assert IMAGE[0x7002:0x7004] == bytes((0xA6, 0x1E)), 'expected clock routine at $7002'

print('trainer prompt oracle ok: Y enables crash-budget/time patches; N leaves them unchanged; other keys (SPACE tested) are ignored')

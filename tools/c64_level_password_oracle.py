#!/usr/bin/env python3
"""Probe the password state's character translator with scripted key bytes.

This runs the original routines $91C3/$91F7 from the memory image and injects
queued characters as the side effect of KERNAL SCNKEY at $EA87. It does not
emulate GETIN, a keyboard matrix, or an IRQ-driven session; it is a seeded
6502-subset test, not a C64 boot or proof of what a player sees.
"""
from collections import deque
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU

IMAGE = Path(__file__).resolve().with_name('unpacked_game.bin').read_bytes()
TABLE = 0x9177
COUNT = 12
RETURN = 0x0D


class ScriptedScnkeyCPU(CPU):
    def __init__(self, memory: bytes, keys: list[int]):
        super().__init__(memory)
        self.keys = deque(keys)

    def step(self) -> None:
        if self.PC == 0xEA87:  # Simulate SCNKEY's queued-character side effect.
            if self.keys:
                self.mem[0xC6] = 1
                self.mem[0x0277] = self.keys.popleft()
            else:
                self.mem[0xC6] = 0
        super().step()


def call(cpu: CPU, address: int, limit: int = 20_000) -> None:
    """Call a routine and return to a synthetic sentinel at $6000."""
    return_address = 0x6000
    stacked = return_address - 1
    cpu.push(stacked >> 8)
    cpu.push(stacked & 0xFF)
    cpu.PC = address
    for _ in range(limit):
        if cpu.PC == return_address:
            return
        cpu.step()
    raise AssertionError(f'timeout in ${address:04X}; PC=${cpu.PC:04X}')


for index in range(COUNT):
    offset = TABLE + 4 * index
    literal = IMAGE[offset:offset + 4]
    cpu = ScriptedScnkeyCPU(IMAGE, list(literal) + [RETURN])
    cpu.mem[0x01] = 0x37  # KERNAL visible; ROM is the emulator's RTS stub.
    cpu.mem[0x879B] = index

    # Password state parameters: cursor X/Y, four-character field.
    cpu.X, cpu.Y, cpu.A = 0x12, 0x0C, 4
    call(cpu, 0x91C3)
    for _ in range(5):
        call(cpu, 0x91F7)

    entered = bytes(cpu.mem[0x92B2:0x92B6])
    assert cpu.mem[0x92B0] == 1, f'index {index}: Return was not accepted'
    assert not cpu.keys, f'index {index}: scripted keys remain: {list(cpu.keys)}'
    assert entered != literal, (
        f'index {index}: literal unexpectedly survived translation: {literal!r}'
    )
    print(f'index {index:02}: table={literal!r} parser-buffer={entered.hex(" ")} no-match')

print('password parser probe ok: all 12 table literals differ from the buffer with synthetic SCNKEY input')

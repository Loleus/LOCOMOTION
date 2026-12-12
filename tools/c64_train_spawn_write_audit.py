#!/usr/bin/env python3
"""Trace writes made by the original $6AE5 train materializer on A1.

This is deliberately narrow: it identifies fields written at train birth and
is not a proof that no later C64 routine draws a separate EXTRA-cargo object.
"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from emu6502 import CPU

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
if MEMORY[0x6B4A:0x6B50] != bytes.fromhex('AD 93 6B 9D 35 78'):
    raise SystemExit('$6AE5 palette write no longer matches source')
if MEMORY[0x6B50:0x6B5C] != bytes.fromhex('AD 22 6C 9D 2D 6C 0A 0A 0A AA A0 00'):
    raise SystemExit('$6AE5 destination/glyph setup no longer matches source')

cpu = CPU(MEMORY)
cpu.mem[1] = 0x36
for address, value in {
    0x10: 0, 0x11: 2, 0x12: 0, 0x13: 2, 0x14: 5, 0x15: 10,
    0x16: 3, 0x17: 3, 0x18: 4, 0x19: 1,
    0x58: 0, 0x59: 0x68, 0x5A: 0, 0x5B: 27,
}.items():
    cpu.mem[address] = value


def call(address: int, x: int | None = None) -> None:
    cpu.SP = 0xFF
    cpu.push(1)
    cpu.push(0xFF)
    cpu.PC = address
    if x is not None:
        cpu.X = x
    for _ in range(400_000):
        if cpu.PC == 0x0200:
            return
        cpu.step()
    raise RuntimeError(f'${address:04X} did not return')


for entry in (0x6A29, 0x7856, 0x7321, 0x6A76):
    call(entry)

writes: list[tuple[int, int]] = []
original_write = cpu.wr


def trace_write(address: int, value: int) -> None:
    address &= 0xFFFF
    writes.append((address, value & 0xFF))
    original_write(address, value)


cpu.wr = trace_write  # type: ignore[method-assign]
cpu.mem[0x6C22] = 0  # source destination A
call(0x6AE5, x=1)     # materialize from A1 station B
slot_writes = [(address, value) for address, value in writes if 0x0E40 <= address < 0x1000]
expected_glyph_addresses = [0x0E45, 0x0E48, 0x0E4B, 0x0E4E, 0x0E51, 0x0E54]
if [address for address, _ in slot_writes] != expected_glyph_addresses:
    raise AssertionError(f'unexpected per-train sprite-memory writes: {slot_writes!r}')
if any(address in (0x0E40, 0x0E41, 0x0E42, 0x0E43, 0x0E44) for address, _ in slot_writes):
    raise AssertionError('unexpected write to sprite header/body during $6AE5')

print('$6AE5 source spawn writes: destination glyph only into sprite byte 3, rows 1–6;')
print('  it also writes slot state/position/color/route fields, with no separate cargo field in this birth routine.')
print('  Scope limit: later routines or another VIC/bitmap layer could still draw optional EXTRA cargo.')

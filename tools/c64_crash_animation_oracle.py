#!/usr/bin/env python3
"""Trace source collision directions and 32 animation ticks from $70CF/$7053."""
import json
from pathlib import Path
from emu6502 import CPU

MEMORY = (Path(__file__).parent / 'unpacked_game.bin').read_bytes()

def call(cpu, address):
    cpu.SP = 0xFF
    cpu.push(0x01)
    cpu.push(0xFF)
    cpu.PC = address
    for _ in range(200000):
        if cpu.PC == 0x0200:
            return
        cpu.step()
    raise RuntimeError(f'${address:04X} did not return')

cases = []
for random_low_bits in range(4):
    cpu = CPU(MEMORY)
    cpu.mem[1] = 0x36
    cpu.mem[0x6C25] = 2
    cpu.mem[0x6C1A] = 10
    cpu.mem[0x58:0x5C] = bytes([0x00, 0x60, random_low_bits, 0x00])
    cpu.mem[0x6000] = 0
    for slot in range(7):
        cpu.mem[0x6C26 + slot] = 2 if slot < 2 else 1
        cpu.mem[0x781D + 2 * slot] = 80 if slot < 2 else 0
        cpu.mem[0x781E + 2 * slot] = 80 if slot < 2 else 0
        cpu.mem[0x70 + slot] = 0x20
    call(cpu, 0x70CF)
    directions = list(cpu.mem[0x6C3B:0x6C3D])
    assert directions == [[0x09, 0x06], [0x03, 0x0C], [0x0C, 0x03], [0x06, 0x09]][random_low_bits]
    trace = []
    for tick in range(1, 33):
        call(cpu, 0x7053)
        trace.append({
            'tick': tick,
            'frame': list(cpu.mem[0x70:0x72]),
            'x': [cpu.mem[0x781D], cpu.mem[0x781F]],
            'y': [cpu.mem[0x781E], cpu.mem[0x7820]],
            'directions': list(cpu.mem[0x6C3B:0x6C3D]),
            'states': list(cpu.mem[0x6C26:0x6C28]),
        })
    cases.append({'randomLowBits': random_low_bits, 'directions': directions, 'trace': trace})
print(json.dumps(cases, separators=(',', ':')))

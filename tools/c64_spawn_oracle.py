#!/usr/bin/env python3
"""Trace actual 6502 C64 spawn routine, with injected random bytes.

Runs the unpacked game's $6AB3 against the project's 6502 emulator; it does
not use the web engine. Each sample captures one routine call. These vectors
isolate the spawner: they do not include the warning, delivery or full IRQ.
"""
import json
from pathlib import Path
from emu6502 import CPU

MEMORY = Path(__file__).resolve().parent / 'unpacked_game.bin'

def trace(seed, clocks, counters, cap, ticks=300):
    cpu = CPU(MEMORY.read_bytes())
    cpu.mem[1] = 0x36
    cpu.mem[0x3D] = clocks
    cpu.mem[0x3C] = clocks
    cpu.mem[0x6C18] = cap
    cpu.mem[0x6C23] = len(counters) - 1
    cpu.mem[0x6C22] = 0
    cpu.mem[0x6C24] = 0
    for i, value in enumerate(counters):
        cpu.mem[0x6C7E+i] = value
        cpu.mem[0x6C6A+i] = 0
    rng = seed
    calls = 0
    states = []
    for _ in range(ticks):
        cpu.SP = 0xFF
        # RTS from $6AB3 must land at sentinel $0200.
        cpu.push(0x01); cpu.push(0xFF); cpu.PC = 0x6AB3
        for instruction in range(2000):
            if cpu.PC == 0x0200:
                break
            if cpu.PC == 0x71F1:
                rng = (rng * 73 + 41) & 255
                calls += 1
                cpu.A = rng
                lo = cpu.pop(); hi = cpu.pop()
                cpu.PC = (((hi << 8) | lo) + 1) & 0xFFFF
                continue
            cpu.step()
        else:
            raise RuntimeError('Spawner did not return')
        states.append({
            'timer': cpu.mem[0x3C],
            'destination': cpu.mem[0x6C22],
            'reserved': cpu.mem[0x6C24],
            'counters': list(cpu.mem[0x6C7E:0x6C7E+len(counters)]),
            'warnings': list(cpu.mem[0x6C6A:0x6C6A+len(counters)]),
            'calls': calls,
        })
    return {'seed': seed, 'clocks': clocks, 'counters': counters, 'cap': cap, 'states': states}

if __name__ == '__main__':
    cases=[]
    for seed in range(1, 41):
        counters = [1+(seed*3)%10, 1+(seed*7)%12, 1+(seed*11)%15]
        cases.append(trace(seed, [0,2,4,6,8,10][seed%6], counters, 1+seed%7))
    # Exercise zero-byte wrap and the descending station order.
    cases.append(trace(3, 4, [0,1,1], 5))
    print(json.dumps(cases, separators=(',', ':')))

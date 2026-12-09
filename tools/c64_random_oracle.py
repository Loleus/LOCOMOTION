#!/usr/bin/env python3
"""Trace original $71F1 with deterministic RAM and varied starting state."""
import json
from pathlib import Path
from emu6502 import CPU

reference = (Path(__file__).resolve().parent / 'unpacked_game.bin').read_bytes()
cases = []
for seed in range(1, 13):
    cpu = CPU(reference); cpu.mem[1] = 0x36
    for i in range(0x4000, 0x6000):
        cpu.mem[i] = (i * 97 + seed * 53 + (i >> 4)) & 0xff
    pointer = 0x40f0 + seed
    a, b = (seed * 31) & 255, (seed * 47) & 255
    cpu.mem[0x58] = pointer & 255; cpu.mem[0x59] = pointer >> 8
    cpu.mem[0x5a] = a; cpu.mem[0x5b] = b
    trace = []
    for _ in range(1024):
        cpu.SP = 0xff; cpu.push(1); cpu.push(0xff); cpu.PC = 0x71f1
        for i in range(100):
            if cpu.PC == 0x0200: break
            cpu.step()
        else: raise RuntimeError('RNG did not return')
        trace.append({'value': cpu.A, 'pointer': cpu.mem[0x58] | cpu.mem[0x59] << 8, 'a': cpu.mem[0x5a], 'b': cpu.mem[0x5b]})
    cases.append({'seed': seed, 'pointer': pointer, 'a': a, 'b': b, 'trace': trace})
print(json.dumps(cases, separators=(',', ':')))

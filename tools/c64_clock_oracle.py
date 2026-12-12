#!/usr/bin/env python3
"""Run original $7002 on a sequence of active-train counts."""
import json
from pathlib import Path
from emu6502 import CPU
cpu = CPU((Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes())
cpu.mem[1]=0x36;cpu.mem[0x1e]=0;cpu.mem[0x53]=0;cpu.mem[0x37]=0
cpu.mem[0x56]=49;cpu.mem[0x6c1f]=9;cpu.mem[0x6c20]=9;cpu.mem[0x6c21]=9
trace=[]
# Deterministic but non-constant occupancy, including simultaneous changes.
for tick in range(1800):
    count=(tick//37 + tick//113)%8
    cpu.mem[0x6c25]=count
    cpu.SP=0xff;cpu.push(0x01);cpu.push(0xff);cpu.PC=0x7002
    for _ in range(300):
        if cpu.PC==0x0200:break
        cpu.step()
    else:raise RuntimeError('clock did not return')
    trace.append({'active':count,'counter':cpu.mem[0x56], 'time':100*cpu.mem[0x6c1f]+10*cpu.mem[0x6c20]+cpu.mem[0x6c21]})
print(json.dumps(trace,separators=(',',':')))

#!/usr/bin/env python3
"""Original $7002 countdown across zero with one active train."""
import json
from pathlib import Path
from emu6502 import CPU
cpu=CPU((Path(__file__).parent/'unpacked_game.bin').read_bytes())
cpu.mem[1]=0x36;cpu.mem[0x1e]=0;cpu.mem[0x53]=0;cpu.mem[0x37]=0
cpu.mem[0x56]=49;cpu.mem[0x6c1f]=0;cpu.mem[0x6c20]=0;cpu.mem[0x6c21]=1;cpu.mem[0x6c25]=1
trace=[]
for tick in range(100):
    cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=0x7002
    for _ in range(300):
        if cpu.PC==0x200:break
        cpu.step()
    else:raise RuntimeError('clock did not return')
    trace.append({'counter':cpu.mem[0x56], 'time':100*cpu.mem[0x6c1f]+10*cpu.mem[0x6c20]+cpu.mem[0x6c21], 'result':cpu.mem[0x1e]})
print(json.dumps(trace,separators=(',',':')))

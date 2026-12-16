#!/usr/bin/env python3
"""Execute original $7053 for synthetic crash cleanup scenarios."""
import json
from pathlib import Path
from emu6502 import CPU
reference=(Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes()
cases=[]
for seed in range(1,61):
    cpu=CPU(reference);cpu.mem[1]=0x36
    cpu.mem[0x6c24]=7;cpu.mem[0x6c1a]=seed%7;cpu.mem[0x1e]=0
    for i in range(7):
        cpu.mem[0x6c26+i]=3 if (i+seed)%3!=0 else 2
        cpu.mem[0x781d+2*i]=[0,1,80,254,255][(seed+i)%5]
        cpu.mem[0x781e+2*i]=[0,1,90,254,255][(seed+2*i)%5]
        cpu.mem[0x70+i]=(0x20+seed+i)%256
        cpu.mem[0x6c34+i]=1+(seed*7+i*5)%40
        cpu.mem[0x6c3b+i]=[3,6,9,12][(seed+i)%4]
    def state():return {'reserved':cpu.mem[0x6c24],'crashesLeft':cpu.mem[0x6c1a],'result':cpu.mem[0x1e],
       'slots':[{'state':cpu.mem[0x6c26+i],'x':cpu.mem[0x781d+2*i],'y':cpu.mem[0x781e+2*i],
        'animation':cpu.mem[0x70+i],'explosionRemaining':cpu.mem[0x6c34+i],
        'explosionDirection':cpu.mem[0x6c3b+i]} for i in range(7)]}
    initial=state();trace=[]
    for _ in range(50):
        cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=0x7053
        for _ in range(3000):
            if cpu.PC==0x200:break
            cpu.step()
        else:raise RuntimeError('explosion routine did not return')
        trace.append(state())
    cases.append({'seed':seed,'initial':initial,'trace':trace})
print(json.dumps(cases,separators=(',',':')))

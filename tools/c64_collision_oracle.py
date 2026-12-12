#!/usr/bin/env python3
"""Execute C64 $70CF with controlled 7-slot configurations.

Injects random bytes only at $71F1 to make explosion directions repeatable.
This tests collision recognition/order, not the later $7053 cleanup.
"""
import json
from pathlib import Path
from emu6502 import CPU
reference=(Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes()
cases=[]
for seed in range(1,251):
    cpu=CPU(reference);cpu.mem[1]=0x36
    value=seed&255
    def next_value():
        global value
        value=(value*73+41)&255;return value
    def snapshot():
        return {'active':cpu.mem[0x6c25], 'slots':[{'state':cpu.mem[0x6c26+i],
          'x':cpu.mem[0x781d+2*i],'y':cpu.mem[0x781e+2*i],
          'explosionRemaining':cpu.mem[0x6c34+i], 'explosionDirection':cpu.mem[0x6c3b+i]} for i in range(7)]}
    for i in range(7):
        cpu.mem[0x6c26+i]=2 if next_value()%4 else 1
        cpu.mem[0x781d+2*i]=next_value();cpu.mem[0x781e+2*i]=next_value()
        cpu.mem[0x6c34+i]=next_value();cpu.mem[0x6c3b+i]=next_value()
    # Exercise both edges, asymmetric -11/+10 thresholds and collisions that
    # compete for the same slot; other cases use arbitrary positions/statuses.
    if seed%2==0:
        for i in range(3):cpu.mem[0x6c26+i]=2
        x=next_value();y=next_value()
        for i,dx in enumerate([0, seed%25-12, (seed*7)%25-12]):
            cpu.mem[0x781d+2*i]=(x+dx)&255
            cpu.mem[0x781e+2*i]=(y+((seed+i*7)%25-12))&255
    cpu.mem[0x6c25]=sum(cpu.mem[0x6c26+i]==2 for i in range(7))
    initial=snapshot();rng=seed&255;calls=0
    cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=0x70cf
    for _ in range(5000):
        if cpu.PC==0x200:break
        if cpu.PC==0x71f1:
            rng=(rng*73+41)&255;calls+=1;cpu.A=rng
            lo=cpu.pop();hi=cpu.pop();cpu.PC=(((hi<<8)|lo)+1)&0xffff
        else:cpu.step()
    else:raise RuntimeError('collision routine did not return')
    cases.append({'seed':seed,'initial':initial,'expected':snapshot(),'calls':calls})
print(json.dumps(cases,separators=(',',':')))

#!/usr/bin/env python3
"""Run real $6AE5 train creation after real A1 initialization.

Periodic slot releases are synthetic so the same finite pool can be reused;
other fields are captured from 6502 RAM. Sound and graphics bytes excluded.
"""
import base64,json
from pathlib import Path
from emu6502 import CPU
cpu=CPU((Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes());cpu.mem[1]=0x36
cpu.mem[0x10]=0;cpu.mem[0x11]=2;cpu.mem[0x12]=0
for a,v in {0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1}.items():cpu.mem[a]=v
cpu.mem[0x58]=0;cpu.mem[0x59]=0x68;cpu.mem[0x5a]=0;cpu.mem[0x5b]=27

def call(address,x=None):
    cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=address
    if x is not None:cpu.X=x
    for _ in range(400000):
        if cpu.PC==0x200:return
        cpu.step()
    raise RuntimeError(f'${address:04x} did not return')
for a in [0x6a29,0x7856,0x7321,0x6a76]:call(a)

def state():
    slots=[]
    for i in range(7):
        slots.append({'state':cpu.mem[0x6c26+i],'pointer':cpu.mem[0xa0+4*i]|cpu.mem[0xa1+4*i]<<8,
           'tileIndex':cpu.mem[0xa2+4*i],'entry':cpu.mem[0xa3+4*i],
           'x':cpu.mem[0x781d+2*i],'y':cpu.mem[0x781e+2*i],
           'destination':cpu.mem[0x6c2d+i],'animation':cpu.mem[0x70+i],
           'delay':cpu.mem[0x77+i],'palette':cpu.mem[0x7835+i]})
    return {'slots':slots,'active':cpu.mem[0x6c25],'palettes':list(cpu.mem[0x6b93:0x6ba0])}
memory=base64.b64encode(cpu.mem).decode('ascii');initial=state();trace=[]
for i in range(70):
    release=None
    if i%4==3:
        active=[n for n in range(7) if cpu.mem[0x6c26+n]==2]
        if active:
            release=active[(i//4)%len(active)]
            cpu.mem[0x6c26+release]=1;cpu.mem[0x6c25]-=1
    station=(i*7+1)%3;destination=(i*5+2)%3
    cpu.mem[0x6c22]=destination
    before=[cpu.mem[0x6c26+n] for n in range(7)]
    call(0x6ae5,x=station)
    allocated=next((n for n in range(7) if before[n]==1 and cpu.mem[0x6c26+n]==2),None)
    trace.append({'station':station,'destination':destination,'release':release,'allocated':allocated,**state()})
print(json.dumps({'memory':memory,'initial':initial,'trace':trace},separators=(',',':')))

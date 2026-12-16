#!/usr/bin/env python3
"""6502 oracle for initialization + RNG + warnings + spawner ordering.

Runs original $6A76, $71F1, $6BAF, $6AB3 and $6BA0 together. Train
materialisation and deliveries are intentionally stubbed: a callback counts
a created train and periodic artificial releases keep the pipeline exercising
its capacity. Does not emulate the full game or the 6502 video IRQ.
"""
import json
from pathlib import Path
from emu6502 import CPU
reference=(Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes()

def call(cpu, address, created):
    cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=address
    for _ in range(4000):
        if cpu.PC==0x0200:return
        if cpu.PC==0x6ae5:
            created.append(cpu.X)
            cpu.mem[0x6c25]=(cpu.mem[0x6c25]+1)&255
            lo=cpu.pop();hi=cpu.pop();cpu.PC=(((hi<<8)|lo)+1)&0xffff
        else:cpu.step()
    raise RuntimeError(f'subroutine {address:04x} did not return')

cases=[]
for seed in range(1,13):
    cpu=CPU(reference);cpu.mem[1]=0x36;size=3+seed%4
    raster=seed*11;control=0x1b;interval=[2,4,6,8][seed%4];cap=2+seed%4
    cpu.mem[0x58]=raster;cpu.mem[0x59]=0x68;cpu.mem[0x5a]=raster;cpu.mem[0x5b]=control
    cpu.mem[0x3d]=interval;cpu.mem[0x6c17]=2;cpu.mem[0x6c18]=cap;cpu.mem[0x6c23]=size-1
    cpu.mem[0x6c22]=0;cpu.mem[0x6c0f]=2
    for i in range(size):
        cpu.mem[0x6c6a+i]=0;cpu.mem[0x6c42+i]=i;cpu.mem[0x6c56+i]=0xc1
    call(cpu,0x6a76,[])
    init=[cpu.mem[0x6c7e+i] for i in range(size)]
    trace=[]
    for frame in range(1400):
        released=frame%211==seed and cpu.mem[0x6c25]>0
        if released:
            cpu.mem[0x6c25]-=1;cpu.mem[0x6c24]-=1
        before=list(cpu.mem[0x6c6a:0x6c6a+size]);created=[]
        call(cpu,0x6baf,created)
        colors=[cpu.mem[0xc100+i] if before[i] else None for i in range(size)]
        logic=frame%2==1
        if logic:
            call(cpu,0x6ab3,created)
            call(cpu,0x6ba0,created)
        trace.append({'released':released,'logic':logic,'colors':colors,'created':created,
          'timer':cpu.mem[0x3c],'destination':cpu.mem[0x6c22],'reserved':cpu.mem[0x6c24],
          'active':cpu.mem[0x6c25],'counters':list(cpu.mem[0x6c7e:0x6c7e+size]),
          'warnings':list(cpu.mem[0x6c6a:0x6c6a+size]),'phase':cpu.mem[0x6c0f],
          'pointer':cpu.mem[0x58]|cpu.mem[0x59]<<8,'a':cpu.mem[0x5a],'b':cpu.mem[0x5b]})
    assert all(0x6800<=item['pointer']<0x6900 for item in trace)
    cases.append({'size':size,'raster':raster,'control':control,'interval':interval,'cap':cap,'init':init,'trace':trace})
print(json.dumps({'memory':list(reference[0x6800:0x6900]),'cases':cases},separators=(',',':')))

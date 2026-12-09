#!/usr/bin/env python3
"""Run original station warning routines with train creation intercepted.

$6BAF runs each frame; $6BA0 runs on selected logic ticks. $6AE5 is
intercepted solely to record which station would materialise a train; its
other effects are outside this isolated test.
"""
import json
from pathlib import Path
from emu6502 import CPU
reference=(Path(__file__).resolve().parent / 'unpacked_game.bin').read_bytes()

def run(cpu, address, ready):
    cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=address
    for _ in range(3000):
        if cpu.PC==0x0200:return
        if cpu.PC==0x6ae5:
            ready.append(cpu.X)
            lo=cpu.pop();hi=cpu.pop();cpu.PC=(((hi<<8)|lo)+1)&0xffff
        else:cpu.step()
    raise RuntimeError('warning routine did not return')

cases=[]
for seed in range(1,13):
    cpu=CPU(reference);cpu.mem[1]=0x36;size=3+seed%5
    cpu.mem[0x6c23]=size-1;cpu.mem[0x6c0f]=2
    for i in range(size):
        cpu.mem[0x6c6a+i]=0;cpu.mem[0x6c42+i]=i;cpu.mem[0x6c56+i]=0xc1
    trace=[]
    for frame in range(800):
        starts=[]
        if frame%73==seed%17: starts.append((frame//73+seed)%size)
        if frame%227==seed: starts.append((frame//227+seed+1)%size)
        for station in starts:cpu.mem[0x6c6a+station]=100
        before=list(cpu.mem[0x6c6a:0x6c6a+size]);ready=[]
        run(cpu,0x6baf,ready)
        colors=[cpu.mem[0xc100+i] if before[i] else None for i in range(size)]
        tick=frame%(2+seed%4)==0
        if tick:run(cpu,0x6ba0,ready)
        trace.append({'starts':starts,'tick':tick,'colors':colors,'ready':ready,
                      'timers':list(cpu.mem[0x6c6a:0x6c6a+size]),'phase':cpu.mem[0x6c0f]})
    cases.append({'size':size,'trace':trace})
print(json.dumps(cases,separators=(',',':')))

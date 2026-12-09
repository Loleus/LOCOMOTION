#!/usr/bin/env python3
"""Duration from a $6AB3 announcement to $6BAF creation in real 6502.

A newly set $6C6A=100 is decremented by $6BA0 on the same IRQ logic tick.
Subsequent video frames run $6BAF before any next logic tick, as in the IRQ.
The train creator is intercepted, so allocation and later motion are excluded.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()

def call(cpu,address,ready):
    cpu.SP=0xff; cpu.push(1); cpu.push(0xff); cpu.PC=address
    for _ in range(10000):
        if cpu.PC==0x200:return
        if cpu.PC==0x6ae5:
            ready.append(cpu.X)
            lo=cpu.pop();hi=cpu.pop();cpu.PC=(((hi<<8)|lo)+1)&0xffff
        else:cpu.step()
    raise RuntimeError(f'call ${address:04x} failed')

results=[]
for divider in (1,2,3,4,5,6):
    cpu=CPU(memory);cpu.mem[1]=0x36
    cpu.mem[0x6c23]=0;cpu.mem[0x6c42]=0;cpu.mem[0x6c56]=0xc1;cpu.mem[0x6c0f]=2
    cpu.mem[0x6c6a]=100
    ready=[]
    call(cpu,0x6ba0,ready)  # end of IRQ tick on which announcement was scheduled
    for frame in range(1,1000):
        call(cpu,0x6baf,ready)
        if ready:break
        if frame%divider==0:call(cpu,0x6ba0,ready)
    else:raise RuntimeError('warning never materialized')
    results.append({'divider':divider,'frames':frame,'station':ready[0]})
print(json.dumps(results))

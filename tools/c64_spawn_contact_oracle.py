#!/usr/bin/env python3
"""Create two original A1 trains at a station and run original collision scan.

The second train is deliberately placed near the first to test overlap at
materialization. Both were created by $6AE5 with their original 80-tick
station delay, rather than assigning synthetic active/protected states.
"""
import json
from pathlib import Path
from emu6502 import CPU
reference=(Path(__file__).parent/'unpacked_game.bin').read_bytes()

def call(cpu,address,x=None):
    cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=address
    if x is not None:cpu.X=x
    for _ in range(400000):
        if cpu.PC==0x200:return
        cpu.step()
    raise RuntimeError(f'${address:04x} did not return')
results=[]
for dx in (0,9,10,-11,-12):
    cpu=CPU(reference);cpu.mem[1]=0x36
    call(cpu,0x69d8)
    for a,v in {0x10:1,0x11:4,0x12:5,0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1,0x58:8,0x5a:8,0x5b:27}.items():cpu.mem[a]=v
    for addr in (0x6a29,0x7856,0x7321,0x6a76):call(cpu,addr)
    cpu.mem[0x6c22]=0
    call(cpu,0x6ae5,x=1);call(cpu,0x6ae5,x=1)
    # dx denotes the signed 6502 difference x0-x1.
    cpu.mem[0x781f]=(cpu.mem[0x781d]-dx)&255
    before={'states':list(cpu.mem[0x6c26:0x6c28]),'delays':list(cpu.mem[0x77:0x79]),'active':cpu.mem[0x6c25]}
    call(cpu,0x70cf)
    results.append({'dx':dx,'before':before,'states':list(cpu.mem[0x6c26:0x6c28]),'active':cpu.mem[0x6c25]})
print(json.dumps(results,separators=(',',':')))

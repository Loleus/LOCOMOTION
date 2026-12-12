#!/usr/bin/env python3
"""Actual $75C6 motion routine with synthetic literal and $FD scripts.

Uses 6502 execution, not the TypeScript movement. Scripts deliberately omit
$FE and $FF: stations, switches and track transitions need separate tests.
"""
import json
from pathlib import Path
from emu6502 import CPU
reference=(Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes()
cases=[]
for seed in range(1,13):
    cpu=CPU(reference);cpu.mem[1]=0x36;cpu.mem[0x3e]=1;cpu.mem[0x65]=0
    script=[]
    for i in range(180):
        if i%19==0: script.append(0xfd)
        script.extend([[1,2,4,8,3,6,12,9][(i+seed)%8],(i*7+seed)&255])
    start=0xc380+seed
    cpu.mem[start:start+len(script)]=bytes(script)
    cpu.mem[0xa0]=start&255;cpu.mem[0xa1]=start>>8
    cpu.mem[0x781d]=100;cpu.mem[0x781e]=100;cpu.mem[0x77]=80;cpu.mem[0x70]=52
    states=[]
    for tick in range(400):
        cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=0x75c6;cpu.X=0;cpu.Y=0
        for _ in range(1000):
            if cpu.PC==0x0200: break
            cpu.step()
        else:raise RuntimeError('motion did not return')
        states.append({'pointer':cpu.mem[0xa0]|cpu.mem[0xa1]<<8,'x':cpu.mem[0x781d],
                       'y':cpu.mem[0x781e],'delay':cpu.mem[0x77],'animation':cpu.mem[0x70]})
    cases.append({'start':start,'script':script,'states':states})
print(json.dumps(cases,separators=(',',':')))

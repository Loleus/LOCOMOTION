#!/usr/bin/env python3
"""Execute $75C6/$7559 arrival paths for controlled station scripts.

Tests wrong stations, correct stations, last order and BCD counter carry;
uses the repository's original 6502 binary, no TypeScript-derived expected
values. Sprite rendering/sound are outside the captured state.
"""
import json
from pathlib import Path
from emu6502 import CPU
reference=(Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes()
cases=[]
for case in range(24):
    cpu=CPU(reference);cpu.mem[1]=0x36;cpu.mem[0x3e]=1;cpu.mem[0x65]=0
    pointer=0xc350+case;script=[0xfe,0x02,0x31,0xfd,0x04,0x32,0xfe,0x08,0x33]*4
    cpu.mem[pointer:pointer+len(script)]=bytes(script)
    tile=4+case%3;dest=case%3;station=dest if case%2==0 else (dest+1)%3
    cpu.mem[0xa0]=pointer&255;cpu.mem[0xa1]=pointer>>8;cpu.mem[0xa2]=tile;cpu.mem[0xa3]=0
    cpu.mem[0x6ca6+tile]=station;cpu.mem[0x6c2d]=dest;cpu.mem[0x6c26]=2
    cpu.mem[0x781d]=100;cpu.mem[0x781e]=100;cpu.mem[0x77]=80;cpu.mem[0x70]=52
    cpu.mem[0x6c24]=2;cpu.mem[0x6c25]=2;cpu.mem[0x6c19]=[0,1,5][case%3]
    cpu.mem[0x1a]=2;cpu.mem[0x1b]=[0,8,9][case%3];cpu.mem[0x1e]=0
    def state():return {'pointer':cpu.mem[0xa0]|cpu.mem[0xa1]<<8,'x':cpu.mem[0x781d],
        'y':cpu.mem[0x781e],'delay':cpu.mem[0x77],'animation':cpu.mem[0x70],
        'slot':cpu.mem[0x6c26],'remaining':cpu.mem[0x6c19],'reserved':cpu.mem[0x6c24],
        'active':cpu.mem[0x6c25],'tens':cpu.mem[0x1a],'ones':cpu.mem[0x1b],'result':cpu.mem[0x1e]}
    initial=state();states=[]
    for tick in range(120):
        cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=0x75c6;cpu.X=0;cpu.Y=0
        for _ in range(1000):
            if cpu.PC==0x0200:break
            cpu.step()
        else:raise RuntimeError('arrival routine did not return')
        states.append(state())
        if cpu.mem[0x6c26]!=2:break
    cases.append({'pointer':pointer,'script':script,'tile':tile,'station':station,'destination':dest,'initial':initial,'states':states})
print(json.dumps(cases,separators=(',',':')))

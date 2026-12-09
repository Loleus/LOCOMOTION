#!/usr/bin/env python3
"""Count actual 6502 movement ticks across each open C64 track tile.

Enters each $C979 route-table script directly and runs $750E until its $FF
exit marker, without executing that marker. No graphics or hardware timing.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
results=[]
for tile in range(1,25):
    base=0xc979+(memory[0x6d3a+tile*2]|memory[0x6d3b+tile*2]<<8)
    for entry in range(0,8,2):
        pointer=memory[base+entry]|memory[base+entry+1]<<8
        if not pointer:continue
        cpu=CPU(memory);cpu.mem[1]=0x36
        for i in range(7):cpu.mem[0x6c26+i]=0
        cpu.mem[0x6c26]=2;cpu.mem[0xa0]=pointer&255;cpu.mem[0xa1]=pointer>>8
        cpu.mem[0x781d]=80;cpu.mem[0x781e]=80
        steps=0
        while True:
            ptr=cpu.mem[0xa0]|cpu.mem[0xa1]<<8
            op=cpu.mem[ptr]
            if op==0xff:break
            if op>=0xfd:raise AssertionError(f'unexpected opcode {op:02x}')
            cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=0x750e
            for _ in range(1000):
                if cpu.PC==0x200:break
                cpu.step()
            else:raise RuntimeError('movement did not return')
            steps+=1
            if steps>30:raise RuntimeError('tile exit not found')
        results.append({'tile':tile,'entry':entry,'ticks':steps})
print(json.dumps(results,separators=(',',':')))

#!/usr/bin/env python3
"""Controlled $6AB3/$7559 order with $71F1 reading live counters."""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(c,pc,x=None,y=None):
 c.SP=255;c.push(1);c.push(255);c.PC=pc
 if x is not None:c.X=x
 if y is not None:c.Y=y
 for _ in range(10000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(pc))
rows=[]
for address in (0x6c19,0x6c24,0x6c25,0x6c1b,0x6c1c,0x6c1d,0x6c1e):
 c=CPU(memory);c.mem[1]=0x36;c.mem[0x3c]=0;c.mem[0x3d]=4
 c.mem[0x6c18]=3;c.mem[0x6c19]=5;c.mem[0x6c1a]=10;c.mem[0x6c23]=2;c.mem[0x6c24]=1;c.mem[0x6c25]=1
 call(c,0x6d96)
 c.mem[0x6c7e:0x6c81]=bytes([1,100,100]);c.mem[0x58]=address&255;c.mem[0x59]=address>>8;c.mem[0x5a]=c.mem[0x5b]=0
 c.mem[0x65]=0;c.mem[0xa2]=4;c.mem[0x6ca6+4]=1;c.mem[0x6c2d]=1
 call(c,0x6ab3); scheduler_rng=c.mem[0x6c7e]&0x7f
 call(c,0x7559,x=0,y=0)
 after=c.mem[address]
 call(c,0x6d96)
 rows.append({'address':address,'scheduler':scheduler_rng,'after':after,'nextFrame':c.mem[address]})
print(json.dumps(rows,separators=(',',':')))

#!/usr/bin/env python3
"""Run real scheduler/RNG with pointers aimed at mutable scheduler fields.
Controlled pointers isolate ordering; not claims about normal arrival timing.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(c,a):
 c.SP=255;c.push(1);c.push(255);c.PC=a
 for _ in range(10000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(a))
rows=[]
for address in [0x6c17,0x6c18,0x6c22,0x6c23,0x6c24,*range(0x6c6a,0x6c6d),*range(0x6c7e,0x6c81)]:
 c=CPU(memory);c.mem[1]=0x36;c.mem[0x6c17]=2;c.mem[0x6c18]=4;c.mem[0x6c23]=2;c.mem[0x6c24]=1;c.mem[0x6c22]=1
 c.mem[0x3d]=4;c.mem[0x3c]=0
 for i,v in enumerate([4,1,8]):c.mem[0x6c7e+i]=v
 for i,v in enumerate([7,0,9]):c.mem[0x6c6a+i]=v
 c.mem[0x58]=address&255;c.mem[0x59]=address>>8;c.mem[0x5a]=5;c.mem[0x5b]=7
 call(c,0x6ab3)
 rows.append({'address':address,'destination':c.mem[0x6c22],'reserved':c.mem[0x6c24],
  'counters':list(c.mem[0x6c7e:0x6c81]),'warnings':list(c.mem[0x6c6a:0x6c6d])})
print(json.dumps(rows,separators=(',',':')))

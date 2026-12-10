#!/usr/bin/env python3
"""Original $6AB3 then $750E: delivery and full capacity on the same tick."""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(c,addr,x=None):
 c.SP=255;c.push(1);c.push(255);c.PC=addr
 if x is not None:c.X=x
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(addr))
c=CPU(memory);c.mem[1]=0x35;call(c,0x69d8)
for a,v in {0x10:1,0x11:4,0x12:5,0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1,0x58:8,0x5a:8,0x5b:27}.items():c.mem[a]=v
for a in (0x6a29,0x7856,0x7321,0x6a76):call(c,a)
c.mem[0x6c22]=0;c.mem[0x6c24]=3
for i in range(3):call(c,0x6ae5,x=i)
c.mem[0xa2]=c.mem[0x6c92];c.mem[0xa0]=0x50;c.mem[0xa1]=0xc3;c.mem[0xc350]=0xfe
c.mem[0x3c]=0
for i in range(3):c.mem[0x6c7e+i]=1
trace=[]
for _ in range(6):
 call(c,0x6ab3);call(c,0x750e);call(c,0x6ba0)
 trace.append({'timer':c.mem[0x3c],'destination':c.mem[0x6c22], 'active':c.mem[0x6c25],
               'warnings':list(c.mem[0x6c6a:0x6c6d]),'delivered':c.mem[0x1b]})
print(json.dumps(trace,separators=(',',':')))

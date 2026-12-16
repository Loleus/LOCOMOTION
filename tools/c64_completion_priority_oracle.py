#!/usr/bin/env python3
"""Original last delivery, crash cleanup and clock on one logic tick.
Controlled A1 train and crash/clock state; no real IRQ/main-loop execution.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(c,a,x=None):
 c.SP=255;c.push(1);c.push(255);c.PC=a
 if x is not None:c.X=x
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(a))
rows=[]
for crash in (False,True):
 for timeout in (False,True):
  c=CPU(memory);c.mem[1]=0x36;call(c,0x69d8)
  for a,v in {0x10:1,0x11:4,0x12:5,0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1,0x58:8,0x5a:8,0x5b:27}.items():c.mem[a]=v
  for a in (0x6a29,0x7856,0x7321,0x6a76):call(c,a)
  c.mem[0x6c22]=0;c.mem[0x6c24]=1;call(c,0x6ae5,1)
  c.mem[0x6c19]=1;c.mem[0x1e]=0;c.mem[0xa2]=c.mem[0x6c92];c.mem[0xa0]=0x50;c.mem[0xa1]=0xc3;c.mem[0xc350]=0xfe
  # A second active train for the clock; leave its slot unused by $750E.
  c.mem[0x6c25]=2;call(c,0x750e);delivery=c.mem[0x1e]
  c.mem[0x6c1a]=1 if crash else 2
  if crash:
   c.mem[0x6c26+1]=3;c.mem[0x6c34+1]=1;c.mem[0x6c24]+=1
  call(c,0x7053);cleanup=c.mem[0x1e]
  c.mem[0x56]=0;c.mem[0x6c1f]=0;c.mem[0x6c20]=0;c.mem[0x6c21]=0 if timeout else 1
  call(c,0x7002)
  rows.append(dict(crash=crash,timeout=timeout,delivery=delivery,cleanup=cleanup,result=c.mem[0x1e],time=c.mem[0x6c21]))
print(json.dumps(rows))

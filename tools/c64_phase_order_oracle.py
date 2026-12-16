#!/usr/bin/env python3
"""Actual 6502 creation, delivery and $7002 in both temporal orders.

Controlled A1 input. Calls isolate the relative logic ordering around a tick;
this does not simulate raster/IRQ execution cycles or HD graph movement.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(c,address,x=None):
 c.SP=255;c.push(1);c.push(255);c.PC=address
 if x is not None:c.X=x
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(f'${address:04x} stuck at ${c.PC:04x}')
rows=[]
for kind in ('spawn','delivery'):
 for before in (False,True):
  c=CPU(memory);c.mem[1]=0x35;call(c,0x69d8)
  for a,v in {0x10:1,0x11:4,0x12:5,0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1,0x58:8,0x5a:8,0x5b:27}.items():c.mem[a]=v
  for a in (0x6a29,0x7856,0x7321,0x6a76):call(c,a)
  c.mem[0x6c22]=0;c.mem[0x6c24]=1
  if kind=='delivery':
   call(c,0x6ae5,x=1)
   # Select the genuine destination station tile and a controlled $FE marker;
   # $750E/$7559 implement the actual delivery and slot accounting.
   c.mem[0xa2]=c.mem[0x6c92];c.mem[0xa0]=0x50;c.mem[0xa1]=0xc3;c.mem[0xc350]=0xfe
  def event():call(c,0x6ae5,x=1) if kind=='spawn' else call(c,0x750e)
  c.mem[0x56]=0
  if before:event()
  call(c,0x7002)
  if not before:event()
  rows.append({'kind':kind,'before':before,'counter':c.mem[0x56],
      'time':100*c.mem[0x6c1f]+10*c.mem[0x6c20]+c.mem[0x6c21],
      'active':c.mem[0x6c25],'delivered':c.mem[0x1b]})
print(json.dumps(rows,separators=(',',':')))

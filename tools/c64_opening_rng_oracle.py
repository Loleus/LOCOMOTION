#!/usr/bin/env python3
"""Controlled original A1/A2 opening warnings over explicit raster values.
Actual initialization/$6AB3/$6BA0 instructions. No train movement, hardware
IRQ phase, VIC timing or real raster-seed frequency is modeled. Reserved slots
are not released, and capture stops when two station warnings have begun.
"""
import json
from pathlib import Path
from depack4 import run
from emu6502 import CPU
root=Path(__file__).resolve().parent.parent
memory=(root/'tools/unpacked_game.bin').read_bytes()
data,_,_,_,_,_,ok,note=run(str(root/'asm/LOCOMOTION DATAA.PRG'),False)
if not ok: raise RuntimeError(note)
def call(c,a):
 c.SP=255;c.push(1);c.push(255);c.PC=a
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(a))
rows=[]
for lv in range(2):
 for seed in range(256):
  c=CPU(memory);c.mem[1]=0x36;c.mem[0x7b00:0x7cc8]=data.mem[0x7b00:0x7cc8];call(c,0x69d8)
  record=0x7bf0+24*lv;w=[c.mem[record+2*i+1] for i in range(8)]
  for a,v in zip([0x13,0x14,0x15,0x16,0x17,0x18,0x19],[w[0],w[1],w[3],w[4],w[5],w[6],w[7]]):c.mem[a]=v
  c.mem[0x58]=seed;c.mem[0x5a]=seed;c.mem[0x5b]=0x1b
  for addr in (0x6a29,0x7856,0x7321,0x6a76):call(c,addr)
  stations=c.mem[0x6c23]+1;initial=list(c.mem[0x6c7e:0x6c7e+stations]);events=[]
  for tick in range(1,2501):
   before=list(c.mem[0x6c6a:0x6c6a+stations])
   call(c,0x6ab3)
   after=list(c.mem[0x6c6a:0x6c6a+stations])
   for station in range(stations):
    if before[station]==0 and after[station]==100:
     events.append({'tick':tick,'station':station,'destinationAtWarning':c.mem[0x6c22], 'resetCounter':c.mem[0x6c7e+station]})
   call(c,0x6ba0)
   if len(events)==2:break
  rows.append({'level':lv+1,'seed':seed,'initial':initial,'divider':c.mem[0x6c17],'interval':c.mem[0x3d],'events':events})
print(json.dumps(rows,separators=(',',':')))

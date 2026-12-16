#!/usr/bin/env python3
"""Capture original initialized station-address tables for all 108 levels.
Runs real DATA depacking and $69D8/$6A29/$7856/$7321; no IRQ or movement.
"""
import json
from pathlib import Path
from depack4 import run
from emu6502 import CPU
root=Path(__file__).resolve().parent.parent
memory=(root/'tools/unpacked_game.bin').read_bytes()
def call(c,pc):
 c.SP=255;c.push(1);c.push(255);c.PC=pc
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(pc))
rows=[]
for group,letter in enumerate('ABCDEFGHIJKL'):
 data,_,_,_,_,_,ok,note=run(str(root/f'asm/LOCOMOTION DATA{letter}.PRG'),False)
 if not ok:raise RuntimeError(note)
 for level in range(9):
  c=CPU(memory);c.mem[1]=0x36;c.mem[0x7b00:0x7cc8]=data.mem[0x7b00:0x7cc8];call(c,0x69d8)
  record=0x7bf0+24*level;w=[c.mem[record+2*i+1] for i in range(8)]
  for a,v in zip((0x13,0x14,0x15,0x16,0x17,0x18,0x19),(w[0],w[1],w[3],w[4],w[5],w[6],w[7])):c.mem[a]=v
  for a in (0x6a29,0x7856,0x7321):call(c,a)
  n=c.mem[0x6c23]+1
  rows.append({'level':group*9+level+1,'count':n,'stationTiles':list(c.mem[0x6c92:0x6ca6]),
               'tileStations':list(c.mem[0x6ca6:0x6d0e])})
print(json.dumps(rows,separators=(',',':')))

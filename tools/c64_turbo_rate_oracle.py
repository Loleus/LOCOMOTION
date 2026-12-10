#!/usr/bin/env python3
"""Read real DATA level divider via $6A29 and run $6DF5 decisions.
No IRQ timing, display, movement or user input emulation is implied.
"""
import json
from pathlib import Path
from depack4 import run
from emu6502 import CPU
root=Path(__file__).resolve().parent.parent
memory=(root/'tools/unpacked_game.bin').read_bytes()
def call(c, addr):
 c.SP=255;c.push(1);c.push(255);c.PC=addr
 for _ in range(10000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError('call failed')
def decisions(c,divider,active):
 c.mem[0x3f]=divider;c.mem[0x53]=255 if active else 0;c.mem[0x37]=255
 count=0
 for _ in range(300):
  c.PC=0x6df5
  for _ in range(30):
   if c.PC in (0x6e0e,0x6e20):
    count+=c.PC==0x6e0e;break
   c.step()
  else:raise RuntimeError('decision failed')
 return count
rows=[]
for letter in 'ABCDEFGHIJKL':
 unpacked,_,_,_,_,_,ok,note=run(str(root/f'asm/LOCOMOTION DATA{letter}.PRG'),False)
 if not ok:raise RuntimeError(note)
 for level in range(9):
  c=CPU(memory);c.mem[1]=0x36;c.mem[0x7b00:0x7cc8]=unpacked.mem[0x7b00:0x7cc8]
  record=0x7bf0+24*level
  w=[c.mem[record+2*i+1] for i in range(8)]
  for a,v in zip([0x13,0x14,0x15,0x16,0x17,0x18,0x19],[w[0],w[1],w[3],w[4],w[5],w[6],w[7]]): c.mem[a]=v
  call(c,0x6a29);divider=c.mem[0x6c17]
  rows.append(dict(name=letter+str(level+1),divider=divider,normal=decisions(c,divider,False),turbo=decisions(c,divider,True)))
print(json.dumps(rows))

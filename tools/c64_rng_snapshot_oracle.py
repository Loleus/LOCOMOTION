#!/usr/bin/env python3
"""$71F1 instruction traces with controlled original-memory snapshot.
No VIC, mutable game state, motion, IRQ timing or live RAM is simulated.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(c,pc):
 c.SP=255;c.push(1);c.push(255);c.PC=pc
 for _ in range(10000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(pc))
rows=[]
for seed in range(256):
 for n in (3,4,12):
  c=CPU(memory);c.mem[1]=0x36;c.mem[0x58]=(seed+n)&255;c.mem[0x59]=0x68+((seed+n)>>8);c.mem[0x5a]=(seed+n)&255;c.mem[0x5b]=(0x1b+n)&255
  values=[]
  for _ in range(24):
   call(c,0x71f1);values.append(c.A)
  rows.append({'seed':seed,'stations':n,'values':values})
print(json.dumps(rows,separators=(',',':')))

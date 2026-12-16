#!/usr/bin/env python3
"""Execute original $6D96 digit conversion and $71F1 for controlled counters."""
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
for orders in (0,1,9,10,11,29,30):
 for crashes in (0,1,9,10):
  c=CPU(memory);c.mem[1]=0x36;c.mem[0x6c19]=orders;c.mem[0x6c1a]=crashes
  call(c,0x6d96);digits=list(c.mem[0x6c1b:0x6c1f]);values=[]
  for address in range(0x6c1b,0x6c1f):
   c.mem[0x58:0x5c]=bytes([address&255,address>>8,0x53,0xa7]);call(c,0x71f1);values.append(c.A)
  rows.append({'orders':orders,'crashes':crashes,'digits':digits,'values':values})
print(json.dumps(rows,separators=(',',':')))

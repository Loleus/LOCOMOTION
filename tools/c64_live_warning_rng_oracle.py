#!/usr/bin/env python3
"""Original $6BAF animation-phase updates and $71F1 reads; no births or IRQ."""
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
for initial in (0,1,2,15,29):
 c=CPU(memory);c.mem[1]=0x36;c.mem[0x6c23]=5;c.mem[0x6c0f]=initial
 c.mem[0x6c6a:0x6c70]=bytes(6)
 for frame in range(1,96):
  call(c,0x6baf)
  c.mem[0x58:0x5c]=bytes([0x0f,0x6c,0x53,0xa7]);call(c,0x71f1)
  rows.append({'initial':initial,'frame':frame,'phase':c.mem[0x6c0f],'output':c.A})
print(json.dumps(rows,separators=(',',':')))

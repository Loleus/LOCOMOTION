#!/usr/bin/env python3
"""Real $70CF collisions: inspect $6C25 at each original $71F1 draw.
Positions and pointer are controlled; no full routing or real raster timing.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
class TraceCPU(CPU):
 def __init__(self,mem):super().__init__(mem);self.reads=[]
 def step(self):
  if self.PC==0x71f7:
   self.reads.append({'address':self.mem[0x58]|self.mem[0x59]<<8,'value':self.A,'active':self.mem[0x6c25]})
  super().step()
def call(c,pc):
 c.SP=255;c.push(1);c.push(255);c.PC=pc
 for _ in range(100000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(pc))
rows=[]
for count in (2,4,6):
 c=TraceCPU(memory);c.mem[1]=0x36;c.mem[0x6c25]=count
 for slot in range(7):
  c.mem[0x6c26+slot]=2 if slot<count else 1
  c.mem[0x781d+2*slot]=40+(slot//2)*60
  c.mem[0x781e+2*slot]=40+(slot//2)*60
 c.mem[0x58:0x5c]=bytes([0x25,0x6c,0,0])
 call(c,0x70cf)
 assert len(c.reads)==count//2,(count,c.reads)
 assert c.reads[0]['address']==0x6c25 and c.reads[0]['value']==count
 rows.append({'initial':count,'reads':c.reads,'after':c.mem[0x6c25]})
print(json.dumps(rows,separators=(',',':')))

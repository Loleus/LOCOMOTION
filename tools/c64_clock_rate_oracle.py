#!/usr/bin/env python3
"""Original $7002 timing for fixed active counts 0..7, 6502 instructions.
Inputs are controlled; no movement, full IRQ or real-time hardware phase.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
rows=[]
for active in range(8):
 c=CPU(memory);c.mem[1]=0x36;c.mem[0x1e]=0;c.mem[0x53]=0;c.mem[0x37]=0;c.mem[0x56]=49
 c.mem[0x6c1f]=9;c.mem[0x6c20]=9;c.mem[0x6c21]=9;c.mem[0x6c25]=active
 ticks=[];last=999
 for tick in range(1,301):
  c.SP=255;c.push(1);c.push(255);c.PC=0x7002
  for _ in range(300):
   if c.PC==0x200:break
   c.step()
  else:raise RuntimeError('clock did not return')
  now=100*c.mem[0x6c1f]+10*c.mem[0x6c20]+c.mem[0x6c21]
  if now!=last:ticks.append(tick);last=now
  if len(ticks)==3:break
 rows.append({'active':active,'decrements':ticks,'counter':c.mem[0x56],'time':last})
print(json.dumps(rows,separators=(',',':')))

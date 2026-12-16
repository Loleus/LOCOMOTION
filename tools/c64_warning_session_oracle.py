#!/usr/bin/env python3
"""Source $6BAF last station and $6909 preservation of warning state.
Controlled warning counters; no IRQ/raster simulation or real train movement.
"""
import json
from pathlib import Path
from emu6502 import CPU
from depack4 import run
root=Path(__file__).resolve().parent.parent
memory=(root/'tools/unpacked_game.bin').read_bytes()
data,_,_,_,_,_,ok,note=run(str(root/'asm/LOCOMOTION DATAA.PRG'),False)
if not ok:raise RuntimeError(note)
def call(c,pc):
 c.SP=255;c.push(1);c.push(255);c.PC=pc
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(pc))
rows=[]
for ready in ([],[0],[2],[5],[0,3,5]):
 c=CPU(memory);c.mem[1]=0x36;c.mem[0x7b00:0x7cc8]=data.mem[0x7b00:0x7cc8]
 c.mem[0x6c23]=5;c.mem[0x6c0f]=7;c.mem[0x6c10]=9
 for i in range(7):c.mem[0x6c26+i]=2 # $6AE5 sees a full pool
 for i in range(6):
  c.mem[0x6c6a+i]=1 if i in ready else 0
  c.mem[0x6c42+i]=i;c.mem[0x6c56+i]=4
 call(c,0x6baf)
 before=[c.mem[0x6c0f],c.mem[0x6c10]]
 # The full gameplay initialization resets station structures but not these
 # two bytes. The VIC seed is a controlled input, not simulated hardware.
 for a,v in {0x10:1,0x11:4,0x12:5,0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1,0x20:0,0x58:9,0x5a:9,0x5b:0}.items():c.mem[a]=v
 call(c,0x6909)
 after=[c.mem[0x6c0f],c.mem[0x6c10]]
 c.mem[0x58:0x5c]=bytes([0x10,0x6c,0x53,0xa7]);call(c,0x71f1)
 rows.append({'ready':ready,'before':before,'after':after,'rng':c.A})
print(json.dumps(rows,separators=(',',':')))

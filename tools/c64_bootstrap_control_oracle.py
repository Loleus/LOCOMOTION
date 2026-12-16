#!/usr/bin/env python3
"""Original $6A76 snapshots for independent controlled VIC byte pairs."""
import json
from pathlib import Path
from depack4 import run
from emu6502 import CPU
root=Path(__file__).resolve().parent.parent
memory=(root/'tools/unpacked_game.bin').read_bytes()
data,_,_,_,_,_,ok,note=run(str(root/'asm/LOCOMOTION DATAD.PRG'),False)
if not ok: raise RuntimeError(note)
def call(c,a):
 c.SP=255;c.push(1);c.push(255);c.PC=a
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(a))
c=CPU(memory);c.mem[1]=0x36;c.mem[0x7b00:0x7cc8]=data.mem[0x7b00:0x7cc8];call(c,0x69d8)
record=0x7bf0+24*2;w=[c.mem[record+2*i+1] for i in range(8)]
for a,v in zip([0x13,0x14,0x15,0x16,0x17,0x18,0x19],[w[0],w[1],w[3],w[4],w[5],w[6],w[7]]):c.mem[a]=v
for a in (0x6a29,0x7856,0x7321):call(c,a)
assert c.mem[0x6c23]==11
pre=bytes(c.mem);rows=[]
for control in (0,0x80,0x1b,0xff):
 for seed in range(256):
  c=CPU(pre);c.mem[0x58]=seed;c.mem[0x5a]=seed;c.mem[0x5b]=control;call(c,0x6a76)
  rows.append([seed,control,list(c.mem[0x6c7e:0x6c8a])])
print(json.dumps(rows,separators=(',',':')))

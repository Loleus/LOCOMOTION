#!/usr/bin/env python3
"""Original creation, 80-period station hold and first step for all stations.
Actual code and DATA, no switch input, collisions, or full game execution.
"""
import json
from pathlib import Path
from depack4 import run
from emu6502 import CPU
root=Path(__file__).resolve().parent.parent
memory=(root/'tools/unpacked_game.bin').read_bytes()
def call(c,a,x=None):
 c.SP=255;c.push(1);c.push(255);c.PC=a
 if x is not None:c.X=x
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(a))
rows=[]
for letter in 'ABCDEFGHIJKL':
 data,_,_,_,_,_,ok,note=run(str(root/f'asm/LOCOMOTION DATA{letter}.PRG'),False)
 if not ok:raise RuntimeError(note)
 for lv in range(9):
  c=CPU(memory);c.mem[1]=0x36;c.mem[0x7b00:0x7cc8]=data.mem[0x7b00:0x7cc8];call(c,0x69d8)
  record=0x7bf0+24*lv;w=[c.mem[record+2*i+1] for i in range(8)]
  for a,v in zip([0x13,0x14,0x15,0x16,0x17,0x18,0x19],[w[0],w[1],w[3],w[4],w[5],w[6],w[7]]):c.mem[a]=v
  c.mem[0x58]=8;c.mem[0x5a]=8;c.mem[0x5b]=27
  for addr in (0x6a29,0x7856,0x7321,0x6a76):call(c,addr)
  snapshot=bytes(c.mem);stations=[]
  for i in range(c.mem[0x6c23]+1):
   q=CPU(snapshot);q.mem[0x6c22]=(i+1)%(c.mem[0x6c23]+1);q.mem[0x6c24]=1;call(q,0x6ae5,i)
   tile=q.mem[0x6c92+i];typ=q.mem[0x78e5+tile];before=(q.mem[0x781d],q.mem[0x781e])
   first=None
   for tick in range(1,83):
    call(q,0x750e);after=(q.mem[0x781d],q.mem[0x781e])
    if after!=before:
     first=tick;break
   if first is None:raise RuntimeError((letter,lv,i,typ))
   dx=after[0]-before[0];dy=after[1]-before[1]
   stations.append({'station':i,'tile':typ,'tick':first,'dx':dx,'dy':dy})
  rows.append({'name':f'{letter}{lv+1}','stations':stations})
print(json.dumps(rows,separators=(',',':')))

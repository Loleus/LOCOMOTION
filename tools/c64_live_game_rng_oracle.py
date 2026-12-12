#!/usr/bin/env python3
"""Read source game counters through actual $71F1 after $7002 and $7559.
Controlled values and forced arrivals isolate rules, not full gameplay timing.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(c,pc,x=None,y=None):
 c.SP=255;c.push(1);c.push(255);c.PC=pc
 if x is not None:c.X=x
 if y is not None:c.Y=y
 for _ in range(10000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(pc))
addresses=[0x6c19,0x6c1a,0x6c1f,0x6c20,0x6c21]
def capture(c,phase):
 time=c.mem[0x6c1f]*100+c.mem[0x6c20]*10+c.mem[0x6c21]
 values=[]
 for address in addresses:
  c.mem[0x58]=address&255;c.mem[0x59]=address>>8;c.mem[0x5a]=0x53;c.mem[0x5b]=0xa7
  call(c,0x71f1);values.append(c.A)
 return {'phase':phase,'time':time,'remaining':c.mem[0x6c19], 'crashes':c.mem[0x6c1a],'values':values}
rows=[]
for initial in (0,1,10,100,145,545):
 for active in (0,1,3,7):
  c=CPU(memory);c.mem[1]=0x36;c.mem[0x1e]=0;c.mem[0x56]=1;c.mem[0x6c25]=active
  c.mem[0x6c19]=5;c.mem[0x6c1a]=6
  c.mem[0x6c1f:0x6c22]=bytes([initial//100,(initial//10)%10,initial%10])
  rows.append(capture(c,'before-clock'))
  call(c,0x7002);rows.append(capture(c,'after-clock'))
# Source $7559 compares station mapping and decrements orders upon delivery.
for remaining in (1,2,5):
 c=CPU(memory);c.mem[1]=0x36;c.mem[0x6c19]=remaining;c.mem[0x6c1a]=6
 c.mem[0x6c1f:0x6c22]=bytes([1,4,5]);c.mem[0x65]=0;c.mem[0xa2]=4
 c.mem[0x6ca6+4]=1;c.mem[0x6c2d]=1;c.mem[0x6c24]=1;c.mem[0x6c25]=1
 rows.append(capture(c,'before-delivery'));call(c,0x7559,x=0,y=0);rows.append(capture(c,'after-delivery'))
# $7053 releases a crashing slot and charges one crash at timer expiry.
for budget in (0,1,2,6,10):
 c=CPU(memory);c.mem[1]=0x36;c.mem[0x6c19]=5;c.mem[0x6c1a]=budget
 c.mem[0x6c1f:0x6c22]=bytes([1,4,5]);c.mem[0x6c26]=3;c.mem[0x6c34]=1
 c.mem[0x6c24]=1;c.mem[0x781d]=0;c.mem[0x781e]=0
 rows.append(capture(c,'before-crash-cleanup'));call(c,0x7053);rows.append(capture(c,'after-crash-cleanup'))
print(json.dumps(rows,separators=(',',':')))

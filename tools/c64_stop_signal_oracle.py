#!/usr/bin/env python3
"""Exercise $75CA and $7183 for both directions and stop-signal pairs.

Uses original pointers, scripts and switch handler. The initial tile/index and
sprite position are controlled to isolate entry, retries and path commitment.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(c,addr):
 c.SP=255;c.push(1);c.push(255);c.PC=addr
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(f'${addr:04x}: ${c.PC:04x}')
def state(c):return {'tile':c.mem[0x78e5+55], 'pointer':c.mem[0xa0]|c.mem[0xa1]<<8,'x':c.mem[0x781d],'y':c.mem[0x781e]}
rows=[]
for closed,open_,entries in ((25,26,(2,6)),(27,28,(0,4))):
 for entry in entries:
  c=CPU(memory);c.mem[1]=0x35;c.mem[0x6c26]=2;c.mem[0xa2]=55;c.mem[0xa3]=entry;c.mem[0x781d]=100;c.mem[0x781e]=100
  c.mem[0x78e5+55]=closed;c.mem[0x52]=55
  call(c,0x750e);blocked=state(c)
  call(c,0x750e);retry=state(c)
  call(c,0x7183);assert c.mem[0x78e5+55]==open_
  call(c,0x750e);opened=state(c)
  call(c,0x7183);assert c.mem[0x78e5+55]==closed
  call(c,0x750e);closed_after_entry=state(c)
  rows.append({'closed':closed,'open':open_,'entry':entry,'blocked':blocked,'retry':retry,'opened':opened,'closedAfterEntry':closed_after_entry})
print(json.dumps(rows,separators=(',',':')))

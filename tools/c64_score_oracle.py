#!/usr/bin/env python3
"""Execute original result preparation $84C9 and score calculation $9B14.

Inputs represent already-captured decimal digits, including turbo count and
remaining crash count. No IRQ, movement, UI, or HD turbo semantics are modeled.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def run(c,start,end):
 c.PC=start
 for _ in range(50000):
  if c.PC==end:return
  c.step()
 raise RuntimeError(hex(c.PC))
def digits(n,width):return [int(x) for x in f'{n:0{width}d}']
def num(ds):return int(''.join(str(x) for x in ds))
rows=[]
for success in (False,True):
 for time in (0,1,145,999):
  for crashes in (0,1,8,99):
   for delivered in (0,5,17,99):
    for turbo in (0,3,999):
     prior=(time*391+crashes*1057+delivered*73+turbo*17)%1000000
     c=CPU(memory);c.mem[1]=0x36
     c.mem[0x1e]=0x28 if success else 0x11;c.mem[0x1f]=3
     c.mem[0x10:0x13]=bytes(digits(time,3));c.mem[0x1c:0x1e]=bytes(digits(crashes,2))
     c.mem[0x1a:0x1c]=bytes(digits(delivered,2));c.mem[0x21:0x24]=bytes(digits(turbo,3))
     c.mem[0x9c69:0x9c6f]=bytes(digits(prior,6))
     run(c,0x84c9,0x84eb)
     c.SP=255;c.push(1);c.push(255);run(c,0x9b14,0x200)
     groups=[]
     for k in range(6):
      glyphs=c.mem[0x9c45+6*k:0x9c4b+6*k]
      groups.append(num([0 if x==0x2c else x-0x1a for x in glyphs]))
     cumulative=num(c.mem[0x9c69:0x9c6f])
     rows.append({'success':success,'time':time,'crashes':crashes,'delivered':delivered,'turbo':turbo,'prior':prior,'groups':groups,'cumulative':cumulative})
print(json.dumps(rows,separators=(',',':')))

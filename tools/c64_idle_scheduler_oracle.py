#!/usr/bin/env python3
"""Controlled idle original $6AB3, with different scheduler phases.
No gameplay movement, warnings, input, raster phase or real seed distribution.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(c,a):
 c.SP=255;c.push(1);c.push(255);c.PC=a
 for _ in range(10000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(a))
rows=[]
for n,interval in ((3,4),(4,6)):
 for timer in (0,1,interval):
  for destination in range(n):
   for counters in ([0,180,220,240][:n],[145,100,201,230][:n],[1,9,20,50][:n]):
    c=CPU(memory);c.mem[1]=0x36;c.mem[0x6c23]=n-1;c.mem[0x3d]=interval;c.mem[0x3c]=timer
    c.mem[0x6c18]=4;c.mem[0x6c24]=0;c.mem[0x6c22]=destination
    for i,v in enumerate(counters):c.mem[0x6c7e+i]=v;c.mem[0x6c6a+i]=0
    c.mem[0x58]=37;c.mem[0x59]=0x68;c.mem[0x5a]=37;c.mem[0x5b]=27
    divider=2;first=min(v or 256 for v in counters)
    allowed=max(1,100//((interval+1)*divider));skipped=max(0,first-allowed)
    for _ in range(skipped*(interval+1)):call(c,0x6ab3)
    rows.append({'n':n,'interval':interval,'divider':divider,'timer':timer,'destination':destination,'counters':counters,'skipped':skipped,
     'expected':{'timer':c.mem[0x3c],'destination':c.mem[0x6c22],'counters':list(c.mem[0x6c7e:0x6c7e+n]),'reserved':c.mem[0x6c24],
                 'warnings':list(c.mem[0x6c6a:0x6c6a+n]),'rng':[c.mem[0x58],c.mem[0x59],c.mem[0x5a],c.mem[0x5b]]}})
print(json.dumps(rows,separators=(',',':')))

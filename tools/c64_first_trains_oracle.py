#!/usr/bin/env python3
"""Controlled C64 startup through the first three materializations.
Real initialization, $6BAF, $6AB3, $6BA0, $6AE5, $71F1. No movement,
collisions, slot releases or hardware raster/IRQ phase are modeled.
Defaults to A1/A2; --level accepts a campaign number from 1 to 108.
"""
import argparse
import json
from pathlib import Path
from depack4 import run
from emu6502 import CPU
root=Path(__file__).resolve().parent.parent
memory=(root/'tools/unpacked_game.bin').read_bytes()
def call(c,a):
 c.SP=255;c.push(1);c.push(255);c.PC=a
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(a))
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--seeds',type=int,default=64,choices=range(1,257),metavar='1..256')
parser.add_argument('--control',type=lambda s:int(s,0),default=0x1b,choices=range(256),metavar='BYTE')
parser.add_argument('--trace-rng',action='store_true',help='include original RNG source addresses and live bytes')
parser.add_argument('--level',type=int,choices=range(1,109),metavar='1..108',help='limit to one campaign level')
parser.add_argument('--births',type=int,choices=(1,2,3),default=3,help='stop after this many births')
parser.add_argument('--full-init',action='store_true',help='execute full $6909 game initialization instead of abbreviated setup')
args=parser.parse_args()
class TracedCPU(CPU):
 def __init__(self,mem):
  super().__init__(mem);self.draws=[]
 def step(self):
  if args.trace_rng and self.PC==0x71f5:
   address=self.mem[0x58] | self.mem[0x59]<<8
   self.draws.append([address,self.rd(address),memory[address]])
  super().step()
rows=[]
for lv in ([args.level - 1] if args.level else range(2)):
 group, level_in_group = divmod(lv,9)
 data,_,_,_,_,_,ok,note=run(str(root/f'asm/LOCOMOTION DATA{chr(65+group)}.PRG'),False)
 if not ok:raise RuntimeError(note)
 for seed in range(args.seeds):
  c=TracedCPU(memory);c.mem[1]=0x36;c.mem[0x7b00:0x7cc8]=data.mem[0x7b00:0x7cc8]
  if not args.full_init:call(c,0x69d8)
  record=0x7bf0+24*level_in_group;w=[c.mem[record+2*i+1] for i in range(8)]
  for a,v in zip([0x13,0x14,0x15,0x16,0x17,0x18,0x19],[w[0],w[1],w[3],w[4],w[5],w[6],w[7]]):c.mem[a]=v
  c.mem[0x58]=seed;c.mem[0x5a]=seed;c.mem[0x5b]=args.control
  if args.full_init:
   c.mem[0x20]=0;call(c,0x6909)
  else:
   for a in (0x6a29,0x7856,0x7321,0x6a76):call(c,a)
  size=c.mem[0x6c23]+1;initial=list(c.mem[0x6c7e:0x6c7e+size]);divider=c.mem[0x6c17]
  c.mem[0x6c0f]=2;births=[];randoms=[];timer=divider
  for frame in range(1,12000):
   if any(c.mem[0x6c6a+i]==1 for i in range(size)):
    old=list(c.mem[0x6c26:0x6c2d]);call(c,0x6baf)
    for slot in range(7):
     if old[slot]==1 and c.mem[0x6c26+slot]==2:
      home=c.mem[0x6ca6+c.mem[0xa2+4*slot]]
      births.append({'frame':frame,'home':home,'dest':c.mem[0x6c2d+slot]})
   timer-=1
   if timer==0:
    timer=divider;before=list(c.mem[0x6c6a:0x6c6a+size]);call(c,0x6ab3)
    for station in range(size):
     if not before[station] and c.mem[0x6c6a+station]==100:
      randoms.append(c.mem[0x6c7e+station])
    call(c,0x6ba0)
   if len(births)>=args.births:break
  if len(births)<args.births:raise RuntimeError(f'level {lv+1} seed {seed}: only {len(births)} births')
  stations=[{'x':c.mem[0x6c92+i]%13,'y':c.mem[0x6c92+i]//13} for i in range(size)]
  row={'level':lv+1,'seed':seed,'initial':initial,'interval':c.mem[0x3d],'divider':divider,'births':births,'randoms':randoms,'stations':stations}
  if args.trace_rng:row['draws']=c.draws
  rows.append(row)
print(json.dumps(rows,separators=(',',':')))

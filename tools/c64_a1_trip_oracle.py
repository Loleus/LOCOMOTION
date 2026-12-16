#!/usr/bin/env python3
"""Original 6502 A1 B→A route, with a specific pre-set switch path.

Runs real initialization, switch handler, train creation and $750E until a
successful delivery. The route is set before spawn, so there are no waits at
switches. No other trains, spawner, collision or full IRQ emulation.
"""
import json
from pathlib import Path
from emu6502 import CPU

ROUTE=[(2,4),(2,3),(1,3),(1,4),(0,4),(0,5),(1,5),(2,5),(3,5),(4,5),(5,5),(6,5),(7,5),(8,5),(9,5),(9,4),(9,3),(9,2),(9,1),(9,0)]
PAIRS={1:'EW',2:'NS',3:'NS',4:'ES',5:'NS',6:'SW',7:'NS',8:'NE',9:'NS',10:'NW',11:'EW',12:'SW',13:'EW',14:'NW',15:'EW',16:'ES',17:'EW',18:'NE'}
cpu=CPU((Path(__file__).parent/'unpacked_game.bin').read_bytes());cpu.mem[1]=0x36

def call(address,x=None):
 cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=address
 if x is not None:cpu.X=x
 for _ in range(400000):
  if cpu.PC==0x200:return
  cpu.step()
 raise RuntimeError(f'${address:04x} did not return')

call(0x69d8)
for a,v in {0x10:1,0x11:4,0x12:5,0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1,0x58:8,0x5a:8,0x5b:27}.items():cpu.mem[a]=v
for addr in [0x6a29,0x7856,0x7321,0x6a76]:call(addr)
switches=[]
for previous,point,nxt in zip(ROUTE,ROUTE[1:],ROUTE[2:]):
 x,y=point;tile=y*13+x;typ=cpu.mem[0x78e5+tile]
 if typ not in PAIRS:continue
 def direction(p):return 'E' if p[0]>x else 'W' if p[0]<x else 'S' if p[1]>y else 'N'
 required=set((direction(previous),direction(nxt)))
 before=typ
 if set(PAIRS[typ])!=required:
  cpu.mem[0x52]=tile;call(0x7183);typ=cpu.mem[0x78e5+tile]
 if set(PAIRS[typ])!=required:raise AssertionError((point,before,typ,required))
 switches.append({'x':x,'y':y,'tile':typ})
cpu.mem[0x6c22]=0;call(0x6ae5,x=1)
initial={'tile':cpu.mem[0xa2], 'x':cpu.mem[0x781d], 'y':cpu.mem[0x781e]}
previous=cpu.mem[0xa2];transitions=[];first_move=None
for tick in range(1,2500):
 old=(cpu.mem[0x781d],cpu.mem[0x781e])
 call(0x750e)
 if first_move is None and (cpu.mem[0x781d],cpu.mem[0x781e])!=old:first_move=tick
 if cpu.mem[0x6c26]!=2:
  delivery_tick=tick;break
 tile=cpu.mem[0xa2]
 if tile!=previous:
  transitions.append({'tick':tick,'tile':tile});previous=tile
else:raise RuntimeError('train did not deliver')
print(json.dumps({'route':ROUTE,'switches':switches,'initial':initial,'firstMoveTick':first_move,'deliveryTick':delivery_tick,'transitions':transitions},separators=(',',':')))

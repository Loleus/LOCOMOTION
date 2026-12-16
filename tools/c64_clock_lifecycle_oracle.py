#!/usr/bin/env python3
"""Source-driven active-train clock through the full train lifecycle.
Actual A1 initialization and 6502 creation, motion/hold, closed signal,
collision, crash cleanup, delivery and $7002. Inputs and positions are
controlled; there is no full IRQ, normal routing, real RNG or playtest.
"""
import json
from pathlib import Path
from emu6502 import CPU
mem=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
c=CPU(mem);c.mem[1]=0x36
def call(a,x=None):
 c.SP=255;c.push(1);c.push(255);c.PC=a
 if x is not None:c.X=x
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(f'${a:04x} at ${c.PC:04x}')
call(0x69d8)
for a,v in {0x10:1,0x11:4,0x12:5,0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1,0x58:8,0x5a:8,0x5b:27}.items():c.mem[a]=v
for a in (0x6a29,0x7856,0x7321,0x6a76):call(a)
c.mem[0x6c0f]=2
trace=[]
def rec(phase):
 trace.append({'phase':phase,'active':c.mem[0x6c25],'reserved':c.mem[0x6c24],
  'counter':c.mem[0x56],'time':100*c.mem[0x6c1f]+10*c.mem[0x6c20]+c.mem[0x6c21],
  'delivered':10*c.mem[0x1a]+c.mem[0x1b]})
def tick(phase,motion=False,warning=False,cleanup=False):
 if motion:call(0x750e)
 if cleanup:call(0x7053)
 call(0x7002)
 if warning:call(0x6ba0)
 rec(phase)
def spawn(origin,dest):
 c.mem[0x6c22]=dest;c.mem[0x6c24]+=1;call(0x6ae5,origin)
for _ in range(10):tick('empty')
c.mem[0x6c6a]=100;c.mem[0x6c24]=1
for _ in range(15):tick('warning',warning=True)
c.mem[0x6c6a]=0;c.mem[0x6c24]=0
spawn(1,0);rec('birth')
initial=(c.mem[0x781d],c.mem[0x781e]);first=None
for i in range(1,82):
 tick('held' if i<=80 else 'moving',motion=True)
 if first is None and (c.mem[0x781d],c.mem[0x781e])!=initial:first=i
assert first==81
# Controlled closed horizontal signal; real $75CA retries a null pointer.
c.mem[0xa0]=0;c.mem[0xa1]=0;c.mem[0xa2]=55;c.mem[0xa3]=2;c.mem[0x78e5+55]=25
for _ in range(12):
 tick('blocked',motion=True)
 assert c.mem[0xa0]==0 and c.mem[0xa1]==0
spawn(2,0);rec('birth2')
for _ in range(30):tick('two',motion=True)
spawn(0,1);rec('birth3')
for _ in range(30):tick('three',motion=True)
# Force contact for slots 0 and 1; slot 2 remains far away.
for slot,x,y in ((0,100,100),(1,100,100),(2,190,170)):
 c.mem[0x781d+slot*2]=x;c.mem[0x781e+slot*2]=y
call(0x70cf);assert c.mem[0x6c25]==1
call(0x7053);call(0x7002);rec('collision')
for _ in range(39):tick('one_after_collision',cleanup=True)
# Controlled subsequent arrival of slot 2 at its actual destination marker.
slot=2;c.mem[0xa2+slot*4]=c.mem[0x6c92+c.mem[0x6c2d+slot]]
c.mem[0xa0+slot*4]=0x50;c.mem[0xa1+slot*4]=0xc3;c.mem[0xc350]=0xfe
call(0x750e);call(0x7053);call(0x7002);rec('delivery')
for _ in range(60):tick('empty_again',cleanup=True)
spawn(1,0);rec('rebirth')
for _ in range(10):tick('resume',motion=True)
print(json.dumps({'initialCounter':49,'firstMoveTick':first,'trace':trace},separators=(',',':')))

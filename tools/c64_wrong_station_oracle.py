#!/usr/bin/env python3
"""Execute original $75C6/$7559 on each of the four station scripts.

Both destination-matching and wrong-station paths are exercised. This uses
route scripts from the original 6502 data, not a hand-made movement script.
"""
import json
from pathlib import Path
from emu6502 import CPU
reference=(Path(__file__).parent/'unpacked_game.bin').read_bytes()

def tick(cpu):
 cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=0x75c6;cpu.X=0;cpu.Y=0
 for _ in range(1000):
  if cpu.PC==0x200:return
  cpu.step()
 raise RuntimeError('motion did not return')

results=[]
for typ,entry in [(30,6),(31,4),(32,2),(33,0)]:
 for correct in (False,True):
  cpu=CPU(reference);cpu.mem[1]=0x36;cpu.mem[0x65]=0;cpu.mem[0x3e]=1
  base=0xc979+(cpu.mem[0x6d3a+typ*2]|cpu.mem[0x6d3b+typ*2]<<8)
  ptr=cpu.mem[base+entry]|cpu.mem[base+entry+1]<<8
  cpu.mem[0xa0]=ptr&255;cpu.mem[0xa1]=ptr>>8;cpu.mem[0xa2]=50
  cpu.mem[0x6ca6+50]=0;cpu.mem[0x6c2d]=0 if correct else 1
  cpu.mem[0x6c26]=2;cpu.mem[0x6c24]=1;cpu.mem[0x6c25]=1;cpu.mem[0x6c19]=2
  cpu.mem[0x781d]=100;cpu.mem[0x781e]=100;cpu.mem[0x77]=80
  steps=0
  while cpu.mem[cpu.mem[0xa0]|cpu.mem[0xa1]<<8]!=0xfe:
   tick(cpu);steps+=1
   if steps>30:raise RuntimeError('station marker not reached')
  before={'x':cpu.mem[0x781d],'y':cpu.mem[0x781e], 'delay':cpu.mem[0x77], 'pointer':cpu.mem[0xa0]|cpu.mem[0xa1]<<8}
  tick(cpu)
  after={'x':cpu.mem[0x781d],'y':cpu.mem[0x781e], 'delay':cpu.mem[0x77], 'pointer':cpu.mem[0xa0]|cpu.mem[0xa1]<<8,'state':cpu.mem[0x6c26], 'remaining':cpu.mem[0x6c19]}
  results.append({'tile':typ,'correct':correct,'stepsToMarker':steps,'before':before,'after':after})
print(json.dumps(results,separators=(',',':')))

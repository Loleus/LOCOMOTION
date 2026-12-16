#!/usr/bin/env python3
"""Run original collision cleanup for the two victims of one collision."""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
cases=[]
for budget in (0,1,2,3,10):
 cpu=CPU(memory);cpu.mem[1]=0x36;cpu.mem[0x1e]=0
 cpu.mem[0x6c24]=2;cpu.mem[0x6c1a]=budget
 for i in range(7):cpu.mem[0x6c26+i]=0
 for i in range(2):
  cpu.mem[0x6c26+i]=3;cpu.mem[0x6c34+i]=32;cpu.mem[0x6c3b+i]=0
  cpu.mem[0x781d+2*i]=100;cpu.mem[0x781e+2*i]=100
 trace=[]
 for tick in range(32):
  cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=0x7053
  for _ in range(3000):
   if cpu.PC==0x200:break
   cpu.step()
  else:raise RuntimeError('cleanup did not return')
  trace.append({'reserved':cpu.mem[0x6c24],'crashesLeft':cpu.mem[0x6c1a],'result':cpu.mem[0x1e]})
 cases.append({'budget':budget,'trace':trace})
print(json.dumps(cases,separators=(',',':')))

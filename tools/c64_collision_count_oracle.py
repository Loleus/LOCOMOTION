#!/usr/bin/env python3
"""Actual 6502 collision from real A1 train creation through cleanup.

Both trains are created through $6AE5 and placed in contact; collision $70CF
and 32 subsequent $7053 ticks execute normally. Changing the crash budget is
intentional to inspect the zero/one/two edge cases. No VIC/IRQ emulation.
"""
import json
from pathlib import Path
from emu6502 import CPU
reference=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(cpu,address,x=None):
 cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=address
 if x is not None:cpu.X=x
 for _ in range(400000):
  if cpu.PC==0x200:return
  cpu.step()
 raise RuntimeError(f'${address:04x} failed')
cases=[]
for budget in (0,1,2,3,4,6,8,10):
 cpu=CPU(reference);cpu.mem[1]=0x36;call(cpu,0x69d8)
 for a,v in {0x10:1,0x11:4,0x12:5,0x13:2,0x14:5,0x15:budget,0x16:3,0x17:3,0x18:4,0x19:1,0x58:8,0x5a:8,0x5b:27}.items():cpu.mem[a]=v
 for addr in (0x6a29,0x7856,0x7321,0x6a76):call(cpu,addr)
 cpu.mem[0x6c22]=0;call(cpu,0x6ae5,x=1);call(cpu,0x6ae5,x=1);cpu.mem[0x6c24]=2
 call(cpu,0x70cf)
 assert cpu.mem[0x6c26:0x6c28]==bytes([3,3])
 before=cpu.mem[0x6c1a];changes=[]
 for tick in range(1,33):
  old=cpu.mem[0x6c1a];call(cpu,0x7053)
  if cpu.mem[0x6c1a]!=old:changes.append({'tick':tick,'before':old,'after':cpu.mem[0x6c1a]})
 cases.append({'before':before,'after':cpu.mem[0x6c1a],'changes':changes,'result':cpu.mem[0x1e]})
print(json.dumps(cases,separators=(',',':')))

#!/usr/bin/env python3
"""Original 6502 switch route resolution after A1 B spawn.

Use the real station creator, real switch input handler and $750E movement.
Configure the first switch westbound and leave the second switch closed;
confirm it waits at the route boundary and advances when opened.
"""
import json
from pathlib import Path
from emu6502 import CPU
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
for addr in (0x6a29,0x7856,0x7321,0x6a76):call(addr)
cpu.mem[0x52]=41;call(0x7183)
cpu.mem[0x6c22]=0;call(0x6ae5,x=1)
for tick in range(1,300):
 call(0x750e)
 if (cpu.mem[0xa0]|cpu.mem[0xa1]<<8)==0:break
else:raise RuntimeError('train never blocked')
blocked={'tick':tick,'tile':cpu.mem[0xa2],'x':cpu.mem[0x781d],'y':cpu.mem[0x781e]}
wait=[]
for _ in range(4):
 call(0x750e);wait.append([cpu.mem[0x781d],cpu.mem[0x781e],cpu.mem[0xa0]|cpu.mem[0xa1]<<8])
cpu.mem[0x52]=52;call(0x7183);call(0x750e)
opened={'x':cpu.mem[0x781d],'y':cpu.mem[0x781e],'pointer':cpu.mem[0xa0]|cpu.mem[0xa1]<<8}
# Once the path pointer is chosen, a subsequent switch toggle cannot rewrite it.
cpu.mem[0x52]=52;call(0x7183);call(0x750e)
closed_after_entry={'x':cpu.mem[0x781d],'y':cpu.mem[0x781e],'pointer':cpu.mem[0xa0]|cpu.mem[0xa1]<<8}
print(json.dumps({'blocked':blocked,'wait':wait,'opened':opened,'closedAfterEntry':closed_after_entry},separators=(',',':')))

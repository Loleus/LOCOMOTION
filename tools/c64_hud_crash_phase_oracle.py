#!/usr/bin/env python3
"""Source HUD snapshot before crash cleanup and refresh on the next frame."""
import json
from pathlib import Path
from emu6502 import CPU
c=CPU((Path(__file__).parent/'unpacked_game.bin').read_bytes());c.mem[1]=0x36
c.mem[0x6c19]=15;c.mem[0x6c1a]=8;c.mem[0x6c24]=2
for slot in range(2):
 c.mem[0x6c26+slot]=3;c.mem[0x6c34+slot]=1
 c.mem[0x781d+2*slot]=0;c.mem[0x781e+2*slot]=0
def call(pc):
 c.SP=255;c.push(1);c.push(255);c.PC=pc
 for _ in range(10000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(pc))
def state():return {'remaining':c.mem[0x6c1a],'digits':list(c.mem[0x6c1d:0x6c1f])}
call(0x6d96);before=state();call(0x7053);after=state();call(0x6d96);next_frame=state()
print(json.dumps({'before':before,'after':after,'nextFrame':next_frame}))

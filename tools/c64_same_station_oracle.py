#!/usr/bin/env python3
"""Actual A1 same-origin destination creation and later return to station.
Controlled $6AE5 destination and $FE marker, not a full route or playthrough.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
def call(c,a,x=None):
 c.SP=255;c.push(1);c.push(255);c.PC=a
 if x is not None:c.X=x
 for _ in range(400000):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError(hex(a))
rows=[]
for origin in range(3):
 c=CPU(memory);c.mem[1]=0x36;call(c,0x69d8)
 for a,v in {0x10:1,0x11:4,0x12:5,0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1,0x58:8,0x5a:8,0x5b:27}.items():c.mem[a]=v
 for a in (0x6a29,0x7856,0x7321,0x6a76):call(c,a)
 c.mem[0x6c22]=origin;c.mem[0x6c24]=1;call(c,0x6ae5,origin)
 tile=c.mem[0x6c92+origin];station_id=c.mem[0x6ca6+tile];dest=c.mem[0x6c2d];position=list(c.mem[0x781d:0x781f])
 ptr=c.mem[0x5c]|c.mem[0x5d]<<8
 glyph=[c.mem[ptr+3*i] for i in range(6)]
 expected=[c.mem[0xc678+origin*8+i]^255 for i in range(6)]
 assert glyph==expected
 for _ in range(81):call(c,0x750e)
 moved=list(c.mem[0x781d:0x781f]);assert moved!=position and c.mem[0x6c26]==2
 # Emulate a later route returning to this station marker, not an actual path.
 c.mem[0xa2]=tile;c.mem[0xa0]=0x50;c.mem[0xa1]=0xc3;c.mem[0xc350]=0xfe
 before=c.mem[0x6c19];call(c,0x750e)
 rows.append(dict(origin=origin,stationId=station_id,destination=dest,glyphMatches=True,moved=True,ordersBefore=before,ordersAfter=c.mem[0x6c19],state=c.mem[0x6c26]))
print(json.dumps(rows))

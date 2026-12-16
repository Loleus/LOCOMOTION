#!/usr/bin/env python3
"""Execute actual $6802 raster seeding, $69D8 screen resets and $71F1.

Controlled VIC register values are inputs, not a model of raster timing.
RNG reads use the original emulator's live/banked memory; no game or IRQ runs.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
class ControlledRaster(CPU):
    def rd(self,a):
        if a==0xd012:return self.raster_low
        if a==0xd011:return self.raster_control
        return super().rd(a)
def call(c,pc):
    c.SP=255;c.push(1);c.push(255);c.PC=pc
    for _ in range(10000):
        if c.PC==0x200:return
        c.step()
    raise RuntimeError(hex(pc))

def state(c):return [c.mem[0x58]|c.mem[0x59]<<8,c.mem[0x5a],c.mem[0x5b]]
cases=[]
for raster in range(256):
 for control in (0x1b,0x9b):
    c=ControlledRaster(memory);c.mem[1]=0x36;c.raster_low=raster;c.raster_control=control
    c.PC=0x6802
    while c.PC!=0x680e:c.step()
    stages=[]
    for stage in range(4):
        call(c,0x69d8); initial=state(c);calls=[]
        for _ in range(12+stage):
            address=state(c)[0];source=c.rd(address)
            call(c,0x71f1)
            calls.append([source,c.A,*state(c)])
        stages.append({'initial':initial,'calls':calls})
    cases.append({'raster':raster,'control':control,'stages':stages})
print(json.dumps(cases,separators=(',',':')))

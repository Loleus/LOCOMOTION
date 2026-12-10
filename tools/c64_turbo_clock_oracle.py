#!/usr/bin/env python3
"""Exercise $7002: score turbo units on clock underflow with all flag states.
No IRQ/raster/input emulation. Each case supplies actual initial machine bytes.
"""
import json
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
rows=[]
for active in range(8):
 for button in (0,255):
  for enabled in (0,255):
   for counter in (0,1,6,49):
    for turbo in (0,9,99,998,999):
     for time in (0,1,145):
      c=CPU(memory);c.mem[1]=0x35;c.mem[0x1e]=0;c.mem[0x53]=button;c.mem[0x37]=enabled
      c.mem[0x56]=counter;c.mem[0x6c25]=active
      c.mem[0x21:0x24]=bytes([turbo//100,(turbo//10)%10,turbo%10])
      c.mem[0x6c1f:0x6c22]=bytes([time//100,(time//10)%10,time%10])
      c.SP=255;c.push(1);c.push(255);c.PC=0x7002
      for _ in range(400):
       if c.PC==0x200:break
       c.step()
      else:raise RuntimeError('clock did not return')
      result={'counter':c.mem[0x56], 'time':100*c.mem[0x6c1f]+10*c.mem[0x6c20]+c.mem[0x6c21],
              'turbo':100*c.mem[0x21]+10*c.mem[0x22]+c.mem[0x23], 'timeout':c.mem[0x1e]==0x11}
      rows.append({'active':active,'button':bool(button),'enabled':bool(enabled),'counter':counter,'turbo':turbo,'time':time,'expected':result})
print(json.dumps(rows,separators=(',',':')))

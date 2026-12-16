#!/usr/bin/env python3
"""Trace every $7002 branch and reject reads of unrelated gameplay data.

Instruction/stack and bank-port reads are excluded from the data-read report.
Also perturb orders, station count, board, and route pointer while holding
actual clock inputs fixed: their values must not affect the routine's outputs.
"""
from pathlib import Path
from emu6502 import CPU
memory=(Path(__file__).parent/'unpacked_game.bin').read_bytes()
class TraceCPU(CPU):
 def __init__(self,mem):super().__init__(mem);self.reads=set()
 def rd(self,address):
  self.reads.add(address&65535)
  return super().rd(address)
def call(c):
 c.SP=255;c.push(1);c.push(255);c.PC=0x7002;c.reads.clear()
 for _ in range(500):
  if c.PC==0x200:return
  c.step()
 raise RuntimeError('no return')
allreads=set()
for result in (0,0x11):
 for n in range(8):
  for flags in ((0,0),(255,0),(0,255),(255,255)):
   for counter in (0,1,49):
    for time in (0,1,145):
     for turbo in (0,9,99,999):
      outcomes=[]
      for unrelated in (0,255):
       c=TraceCPU(memory);c.mem[1]=0x35
       c.mem[0x1e]=result;c.mem[0x6c25]=n;c.mem[0x53],c.mem[0x37]=flags;c.mem[0x56]=counter
       c.mem[0x6c19]=unrelated;c.mem[0x6c23]=unrelated
       c.mem[0xa0:0xa4]=bytes([unrelated]*4);c.mem[0x78e5:0x794d]=bytes([unrelated]*104)
       c.mem[0x6c1f:0x6c22]=bytes([time//100,time//10%10,time%10])
       c.mem[0x21:0x24]=bytes([turbo//100,turbo//10%10,turbo%10])
       call(c)
       allreads.update(a for a in c.reads if not (0x7002<=a<=0x7052 or 0x100<=a<=0x1ff))
       outcomes.append((c.mem[0x56],c.mem[0x1e],*c.mem[0x21:0x24],*c.mem[0x6c1f:0x6c22]))
      assert outcomes[0]==outcomes[1]
expected={0x1e,0x56,0x6c25,0x53,0x37,0x21,0x22,0x23,0x6c1f,0x6c20,0x6c21}
assert allreads==expected, 'unexpected reads: '+repr(sorted(allreads^expected))
print('Original $7002 data reads:', ', '.join(f'${a:04X}' for a in sorted(allreads)))
print('All branches checked; perturbing orders, station count, board and route pointer never changes clock outputs.')

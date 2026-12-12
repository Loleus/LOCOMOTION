#!/usr/bin/env python3
"""Execute original DATA A-L level initialization and station pipeline.

One reproducible artificial raster seed per level; no inference about the
real-world distribution of raster seeds. Warnings and $6AE5 really execute;
movement/collisions and hardware IRQs are intentionally excluded. Output is
for comparison with the independent TypeScript scheduler, not a playthrough.
"""
import argparse
import json
from pathlib import Path
from depack4 import run
from emu6502 import CPU

ROOT = Path(__file__).resolve().parent.parent
reference = (ROOT / 'tools/unpacked_game.bin').read_bytes()

def call(cpu, address):
    cpu.SP=255; cpu.push(1); cpu.push(255); cpu.PC=address
    for _ in range(400000):
        if cpu.PC==0x200: return
        cpu.step()
    raise RuntimeError(f'${address:04x} at ${cpu.PC:04x}')

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--level',type=int,choices=range(1,109),metavar='1..108')
parser.add_argument('--frames',type=int,default=2500)
parser.add_argument('--seed',type=int,choices=range(256))
parser.add_argument('--control',type=lambda s:int(s,0),default=27,choices=range(256))
parser.add_argument('--release-period',type=int,default=173)
parser.add_argument('--release-after-full',action='store_true')
parser.add_argument('--include-home',action='store_true')
args=parser.parse_args()
if args.frames<1 or args.release_period<1:parser.error('frames and release period must be positive')
cases=[]
for group, letter in enumerate('ABCDEFGHIJKL'):
    if args.level and (args.level-1)//9!=group:continue
    unpacked, _, _, _, _, _, ok, note = run(str(ROOT / f'asm/LOCOMOTION DATA{letter}.PRG'), False)
    if not ok: raise RuntimeError(note)
    for level in range(9):
        if args.level and group*9+level+1!=args.level:continue
        cpu=CPU(reference); cpu.mem[1]=0x36
        cpu.mem[0x7b00:0x7cc8]=unpacked.mem[0x7b00:0x7cc8]
        call(cpu,0x69d8)
        record=0x7bf0+24*level
        w=[cpu.mem[record+2*i+1] for i in range(8)]
        for a,v in zip([0x13,0x14,0x15,0x16,0x17,0x18,0x19], [w[0],w[1],w[3],w[4],w[5],w[6],w[7]]): cpu.mem[a]=v
        seed=args.seed if args.seed is not None else (group*37+level*19+8)&255
        cpu.mem[0x58]=seed;cpu.mem[0x5a]=seed;cpu.mem[0x5b]=args.control
        for a in (0x6a29,0x7856,0x7321,0x6a76):call(cpu,a)
        size=cpu.mem[0x6c23]+1
        init={'interval':cpu.mem[0x3d], 'cap':cpu.mem[0x6c18], 'divider':cpu.mem[0x6c17],
              'counters':list(cpu.mem[0x6c7e:0x6c7e+size]),'seed':seed,
              'pointer':cpu.mem[0x58]|cpu.mem[0x59]<<8,'a':cpu.mem[0x5a],'b':cpu.mem[0x5b]}
        trace=[]; cpu.mem[0x6c0f]=2; ever_full=False
        for frame in range(args.frames):
            if cpu.mem[0x6c25]>=cpu.mem[0x6c18]:ever_full=True
            # Synthetic releases let the scheduler keep running after reaching
            # capacity. These are not original movement or delivery traces.
            released=-1
            if frame and frame%args.release_period==0 and (not args.release_after_full or ever_full):
                for i in range(7):
                    if cpu.mem[0x6c26+i]==2:
                        cpu.mem[0x6c26+i]=1
                        cpu.mem[0x6c24]-=1;cpu.mem[0x6c25]-=1
                        released=i;break
            oldstates=list(cpu.mem[0x6c26:0x6c2d])
            call(cpu,0x6baf)
            created=[[i,cpu.mem[0x6c2d+i]] + ([cpu.mem[0x6ca6+cpu.mem[0xa2+4*i]]] if args.include_home else [])
                     for i in range(7) if oldstates[i]==1 and cpu.mem[0x6c26+i]==2]
            rngbyte=cpu.rd(cpu.mem[0x58]|cpu.mem[0x59]<<8)
            cpu.mem[0x3f]=(cpu.mem[0x3f]-1)&255
            if cpu.mem[0x3f]==0:
                cpu.mem[0x3f]=cpu.mem[0x6c17]
                call(cpu,0x6ab3);call(cpu,0x6ba0)
            trace.append([created,cpu.mem[0x3c],cpu.mem[0x6c22],cpu.mem[0x6c24],cpu.mem[0x6c25],
                          list(cpu.mem[0x6c7e:0x6c7e+size]),list(cpu.mem[0x6c6a:0x6c6a+size]),
                          cpu.mem[0x58]|cpu.mem[0x59]<<8,cpu.mem[0x5a],cpu.mem[0x5b],rngbyte,released])
        cases.append({'name':letter+str(level+1),'init':init,'trace':trace})
print(json.dumps(cases,separators=(',',':')))

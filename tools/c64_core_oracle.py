#!/usr/bin/env python3
"""Actual 6502 A1 gameplay-component trace with seeded raster and clicks.

Runs original initialization and, per frame, $6BAF, then on game ticks the
six routines called by the C64 IRQ. Accepted switch clicks enter at $7183;
hardware input scanning, sound, display updates and IRQ edge timing are
outside this oracle. End when the original result flag is set.
"""
import base64,json
from pathlib import Path
from emu6502 import CPU
reference=(Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes()

def call(cpu,address):
    cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=address
    for _ in range(400000):
        if cpu.PC==0x200:return
        cpu.step()
    raise RuntimeError(f'${address:04x} did not return: pc ${cpu.PC:04x}')

def snapshot(cpu):
    slots=[]
    for i in range(7):
        slots.append({'state':cpu.mem[0x6c26+i],'pointer':cpu.mem[0xa0+4*i]|cpu.mem[0xa1+4*i]<<8,
            'tileIndex':cpu.mem[0xa2+4*i],'entry':cpu.mem[0xa3+4*i],
            'x':cpu.mem[0x781d+2*i],'y':cpu.mem[0x781e+2*i],
            'destination':cpu.mem[0x6c2d+i],'animation':cpu.mem[0x70+i],
            'delay':cpu.mem[0x77+i],'palette':cpu.mem[0x7835+i],
            'explosionRemaining':cpu.mem[0x6c34+i],'explosionDirection':cpu.mem[0x6c3b+i]})
    size=cpu.mem[0x6c23]+1
    return {'slots':slots,'palettes':list(cpu.mem[0x6b93:0x6ba0]),
      'counters':list(cpu.mem[0x6c7e:0x6c7e+size]),'warnings':list(cpu.mem[0x6c6a:0x6c6a+size]),
      'rasterPointer':cpu.mem[0x58]|cpu.mem[0x59]<<8,'rngA':cpu.mem[0x5a],'rngB':cpu.mem[0x5b],
      'spawnInterval':cpu.mem[0x3d],'spawnTimer':cpu.mem[0x3c],
      'spawnDestination':cpu.mem[0x6c22],'reserved':cpu.mem[0x6c24],'active':cpu.mem[0x6c25],
      'warningPhase':cpu.mem[0x6c0f],'logicDivider':cpu.mem[0x6c17],'logicTimer':cpu.mem[0x3f],
      'time':100*cpu.mem[0x6c1f]+10*cpu.mem[0x6c20]+cpu.mem[0x6c21],'clockCounter':cpu.mem[0x56],
      'remaining':cpu.mem[0x6c19],'tens':cpu.mem[0x1a],'ones':cpu.mem[0x1b],
      'crashesLeft':cpu.mem[0x6c1a],'result':cpu.mem[0x1e]}

if __name__ == '__main__':
    cases=[]
    for seed,delivery_case in [(8,False),(23,False),(27,False),(8,True)]:
        cpu=CPU(reference);cpu.mem[1]=0x36
        call(cpu,0x69d8)
        cpu.mem[0x10]=1;cpu.mem[0x11]=4;cpu.mem[0x12]=5
        for a,v in {0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1}.items():cpu.mem[a]=v
        cpu.mem[0x58]=seed;cpu.mem[0x5a]=seed;cpu.mem[0x5b]=27
        for address in [0x6a29,0x7856,0x7321,0x6a76]:call(cpu,address)
        cpu.mem[0x6c0f]=2
        initial=snapshot(cpu);memory=base64.b64encode(cpu.mem).decode('ascii');trace=[]
        choices=[1,32,34,35,41,52,57,58,68,70,71,73]
        n=1
        for frame in range(8000 if delivery_case else 2600):
            click=None
            tile=None
            if delivery_case and frame>=600 and frame%120==0:
                n=(n*1664525+1013904223)&0xffffffff
                tile=choices[n%len(choices)]
            elif not delivery_case and frame in (400,800,1400,2000):
                tile=[1,58,73,71][(400,800,1400,2000).index(frame)]
            if tile is not None:
                before=cpu.mem[0x78e5+tile];cpu.mem[0x52]=tile;call(cpu,0x7183)
                click={'tile':tile,'before':before,'after':cpu.mem[0x78e5+tile]}
            call(cpu,0x6baf)
            cpu.mem[0x3f]=(cpu.mem[0x3f]-1)&255
            if cpu.mem[0x3f]==0:
                cpu.mem[0x3f]=cpu.mem[0x6c17]
                for address in [0x6ab3,0x750e,0x70cf,0x7053,0x7002,0x6ba0]:call(cpu,address)
            trace.append({'click':click,**snapshot(cpu)})
            if cpu.mem[0x1e] or (delivery_case and cpu.mem[0x6c19]<5):break
        if delivery_case and cpu.mem[0x6c19]>=5: raise AssertionError('delivery trace did not deliver')
        cases.append({'seed':seed,'initial':initial,'memory':memory,'trace':trace})
    print(json.dumps(cases,separators=(',',':')))

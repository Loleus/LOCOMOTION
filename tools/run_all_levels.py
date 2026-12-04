import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
import json, os

base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
files=sorted(f for f in os.listdir('/home/user/LOCOMOTION/asm') if f.startswith('LOCOMOTION DATA'))
results={}
for idx,fn in enumerate(files):
    mem=bytearray(base)
    blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
    mem[0x7B00:0x7B00+len(blob)]=blob
    mem[0x7D00]=0x60
    cpu=CPU(mem)
    cpu.PC=0x6909
    cpu.SP=0x80
    cpu.mem[1]=0x37
    executed=0
    LIMIT=15_000_000
    try:
        while executed<LIMIT:
            cpu.step()
            executed+=1
            if cpu.PC==0x7D00:
                cpu.PC=0x7D01
    except Exception as e:
        print(fn, "EXC", e, flush=True)
        continue
    st=bytes(cpu.mem)
    hdr=st[0x78E5:0x78E5+80]
    screen=st[0x0400:0x07E8]
    t6c92=st[0x6C92:0x6C92+64]
    t6ca6=st[0x6CA6:0x6CA6+64]
    results[fn]=dict(hdr=hdr.hex(), screen=screen.hex())
    print(fn, "done exec", executed, "hdr:", hdr[:26].hex(' '), flush=True)
json.dump(results, open('/home/user/LOCOMOTION/tools/levels.json','w'))
print("saved levels.json", flush=True)

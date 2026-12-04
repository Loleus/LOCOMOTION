import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
import json, os
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
files=sorted(f for f in os.listdir('/home/user/LOCOMOTION/asm') if f.startswith('LOCOMOTION DATA'))
results=json.load(open('/home/user/LOCOMOTION/tools/levels.json'))
for fn in files:
    if fn in results and results[fn].get('screen'): continue
    mem=bytearray(base)
    blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
    mem[0x7B00:0x7B00+len(blob)]=blob
    mem[0x7D00]=0x60
    cpu=CPU(mem)
    cpu.PC=0x6909
    cpu.SP=0x80
    cpu.mem[1]=0x37
    executed=0
    try:
        while executed<15_000_000:
            cpu.step()
            executed+=1
            if cpu.PC==0x7D00: cpu.PC=0x7D01
    except Exception as e:
        print(fn,"EXC",e, flush=True); continue
    st=bytes(cpu.mem)
    results[fn]=dict(hdr=st[0x78E5:0x78E5+80].hex(), screen=st[0x0400:0x07E8].hex())
    print(fn, "ok", flush=True)
json.dump(results, open('/home/user/LOCOMOTION/tools/levels.json','w'))
print("saved", len(results), flush=True)

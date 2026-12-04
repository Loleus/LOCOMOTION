import sys, os, json
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
out=json.load(open('/home/user/LOCOMOTION/tools/boards.json'))
for fn in ('LOCOMOTION DATAK.PRG','LOCOMOTION DATAL.PRG'):
    mem=bytearray(base)
    blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
    mem[0x7B00:0x7B00+len(blob)]=blob
    cpu=CPU(mem)
    cpu.PC=0x6909
    cpu.SP=0x80
    cpu.mem[1]=0x37
    executed=0
    try:
        while executed<5_000_000:
            cpu.step()
            executed+=1
    except Exception as e:
        print(fn,"EXC at PC=%04X exec %d"%(cpu.PC,executed), flush=True)
    st=bytes(cpu.mem)
    out[fn]={
        'screen': st[0x0400:0x07E8].hex(),
        'hdr': st[0x78E5:0x78E5+104].hex(),
        'map': st[0x6C26:0x6C26+232].hex(),
        'trains': st[0x781D:0x7830].hex(),
    }
    open('/home/user/LOCOMOTION/tools/boards.json','w').write(json.dumps(out))
    print(fn, "saved", flush=True)
print("done", flush=True)

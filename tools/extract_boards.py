import sys, os, json
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
files=sorted(f for f in os.listdir('/home/user/LOCOMOTION/asm') if f.startswith('LOCOMOTION DATA'))
out={}
if os.path.exists('/home/user/LOCOMOTION/tools/boards.json'):
    out=json.load(open('/home/user/LOCOMOTION/tools/boards.json'))
for fn in files:
    if fn in out: continue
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
        print(fn,"EXC",e, flush=True); out[fn]={'err':str(e)}; continue
    st=bytes(cpu.mem)
    out[fn]={
        'screen': st[0x0400:0x07E8].hex(),
        'colram': st[0xD800:0xD7E8+0].hex()[:2000],
        'hdr': st[0x78E5:0x78E5+104].hex(),
        'map': st[0x6C26:0x6C26+232].hex(),
        'cells6338': st[0x6338:0x6338+40].hex(),
        'trains': st[0x781D:0x7830].hex(),
        'sprites_x': st[0x781D:0x781D+8].hex(),
    }
    open('/home/user/LOCOMOTION/tools/boards.json','w').write(json.dumps(out))
    print(fn, "ok", flush=True)
print("ALL DONE", len(out), flush=True)

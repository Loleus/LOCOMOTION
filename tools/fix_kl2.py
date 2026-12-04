import sys, json, time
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
    err=None
    t0=time.time()
    while executed < 8_000_000:
        try:
            cpu.step()
        except Exception as e:
            err=f"{e} A={cpu.A:02X} X={cpu.X:02X} Y={cpu.Y:02X} SP={cpu.SP:02X}"
            break
        executed+=1
    dt=time.time()-t0
    if err:
        print(fn, f"EXC {err} at exec {executed} ({dt:.1f}s)", flush=True)
        # dump context around PC
        pc=cpu.PC
        lo=max(0,pc-0x20)
        ctx=bytes(cpu.mem[lo:pc+0x30])
        print(fn, "ctx:", ' '.join(f"{b:02X}" for b in ctx), flush=True)
    else:
        st=bytes(cpu.mem)
        out[fn]={
            'screen': st[0x0400:0x07E8].hex(),
            'colram': st[0xD800:0xD800+1000].hex()[:2000],
            'hdr': st[0x78E5:0x78E5+104].hex(),
            'map': st[0x6C26:0x6C26+232].hex(),
            'cells6338': st[0x6338:0x6338+40].hex(),
            'trains': st[0x781D:0x7830].hex(),
            'sprites_x': st[0x781D:0x781D+8].hex(),
        }
        open('/home/user/LOCOMOTION/tools/boards.json','w').write(json.dumps(out))
        print(fn, f"OK exec={executed} ({dt:.1f}s) saved", flush=True)
print("done", flush=True)

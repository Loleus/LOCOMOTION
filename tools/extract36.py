import sys, json, os, time
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
d='/home/user/LOCOMOTION/asm'
files=sorted(f for f in os.listdir(d) if f.startswith('LOCOMOTION DATA'))
out={}
t0=time.time()
for f in files:
    blob=open(os.path.join(d,f),'rb').read()[2:]
    letter=f[15]
    for lv in range(3):
        off=lv*80
        chunk=blob[off:off+80]
        rest=blob[:off]+blob[off+80:]
        mem=bytearray(base)
        nb = chunk + rest
        mem[0x7B00:0x7B00+len(nb)]=nb
        cpu=CPU(mem)
        cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
        executed=0
        err=None
        try:
            while executed < 150_000:
                cpu.step(); executed+=1
        except Exception as e:
            err=str(e)
        st=bytes(cpu.mem)
        key=letter+str(lv+1)
        scr=st[0x0400:0x07E8]
        stations=[(i%40,i//40,v) for i,v in enumerate(scr) if 1<=v<=26]
        out[key]={
            'board': letter, 'level': lv+1, 'err': err,
            'screen': scr.hex(),
            'colram': st[0xD800:0xDBE8].hex(),
            'hdr': st[0x78E5:0x794D].hex(),
            'map': st[0x6C26:0x6D0E].hex(),
            'station_cells': stations,
        }
        nz=sum(1 for v in scr if v)
        print(key, "nz=%d"%nz, "stations=%d"%(len(stations)//2), ("ERR "+err) if err else "ok", flush=True)
json.dump(out, open('/home/user/LOCOMOTION/tools/levels36.json','w'))
print("saved in %.1fs" % (time.time()-t0))

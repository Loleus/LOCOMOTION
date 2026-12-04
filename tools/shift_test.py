import sys, json
from collections import Counter
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATAA.PRG','rb').read()[2:]
def run(shift):
    mem=bytearray(base)
    nb = blob[shift:] + blob[:shift]
    mem[0x7B00:0x7B00+len(nb)]=nb
    cpu=CPU(mem)
    cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
    executed=0
    try:
        while executed < 150_000:
            cpu.step(); executed+=1
    except Exception as e:
        return None, str(e)
    return bytes(cpu.mem[0x0400:0x07E8]), None
res={}
for shift in (0,80,160,240):
    scr,err=run(shift)
    if scr is None:
        print("shift",shift,"EXC",err)
        continue
    nz=sum(1 for v in scr if v)
    res[shift]=scr
    print("shift",shift,"nonzero",nz,"top",Counter(scr).most_common(4))
# pairwise diff
for a in res:
    for b in res:
        if a<b:
            d=sum(1 for x,y in zip(res[a],res[b]) if x!=y)
            print(f"diff shift{a} vs shift{b}: {d} cells")
json.dump({str(k):v.hex() for k,v in res.items()}, open('/home/user/LOCOMOTION/tools/shift_test.json','w'))

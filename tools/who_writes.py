import sys, json
from collections import Counter
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
fn='LOCOMOTION DATAA.PRG'
mem=bytearray(base)
blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
state={'sampling':None}
_orig=cpu.wr
def wr(addr,val):
    if 0x0400 <= addr < 0x07E8 and state['sampling'] is not None and len(state['sampling'])<400:
        state['sampling'].append((executed, addr, val, cpu.PC))
    return _orig(addr,val)
cpu.wr=wr
executed=0
samples={150000:None, 2000000:None, 6000000:None}
done=set()
try:
    while executed < 8_000_000:
        if executed in samples and samples[executed] is None:
            state['sampling']=[]
            samples[executed]=state['sampling']
        if executed in samples and samples[executed] is not None and len(samples[executed])>=400:
            state['sampling']=None
        cpu.step()
        executed+=1
except Exception as e:
    print("EXC", e, "exec", executed)
for t, rows in samples.items():
    if not rows: continue
    pcs=Counter(r[3] for r in rows)
    print(f"sample@{t}: {len(rows)} screen writes, top PCs:")
    for pc,n in pcs.most_common(8):
        print(f"   PC=${pc:04X} x{n}")
    print("   sample rows:", [(f"${r[1]:04X}",f"${r[2]:02X}") for r in rows[:6]])

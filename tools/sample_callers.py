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
_orig_step=cpu.step
def step():
    if cpu.PC==0x6C60 and state['sampling'] is not None and len(state['sampling'])<200:
        ra=cpu.mem[0x100+((cpu.SP+1)&0xFF)] | cpu.mem[0x100+((cpu.SP+2)&0xFF)]<<8
        state['sampling'].append((executed, cpu.A, cpu.X, cpu.Y, ra))
    return _orig_step()
cpu.step=step
executed=0
samples={100000:None, 1000000:None, 3000000:None, 6000000:None}
try:
    while executed < 8_000_000:
        if executed in samples and samples[executed] is None:
            state['sampling']=[]
            samples[executed]=state['sampling']
        if executed in samples and samples[executed] is not None and len(samples[executed])>=200:
            state['sampling']=None
        cpu.step()
        executed+=1
except Exception as e:
    print("EXC", e, "exec", executed)
for t, rows in samples.items():
    if not rows: continue
    callers=Counter(r[4]+1 for r in rows)
    print(f"sample@{t}: {len(rows)} calls, callers: {callers.most_common(5)}")
    print("   first3:", [(r[0], "A=%02X"%r[1], "X=%02X"%r[2], "Y=%02X"%r[3], "$%04X"%(r[4]+1)) for r in rows[:3]])

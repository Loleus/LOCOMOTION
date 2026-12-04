import sys
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
print("start", flush=True)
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
samples={100000:None, 500000:None}
count=0
try:
    while executed < 2_000_000:
        if executed in samples and samples[executed] is None:
            state['sampling']=[]
            samples[executed]=state['sampling']
            print("activated at", executed, flush=True)
        if executed in samples and samples[executed] is not None and len(samples[executed])>=400:
            state['sampling']=None
            print("deactivated at", executed, "len", len(samples[executed]), flush=True)
        cpu.step()
        executed+=1
        if executed % 500000 == 0:
            print("exec", executed, "sampling", state['sampling'] is not None, flush=True)
except Exception as e:
    import traceback; traceback.print_exc()
for t, rows in samples.items():
    print(t, "rows:", len(rows) if rows else 0, flush=True)

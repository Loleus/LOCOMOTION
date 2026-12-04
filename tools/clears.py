import sys, json
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
fn='LOCOMOTION DATAA.PRG'
mem=bytearray(base)
blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37

# clear detector: count writes of value 0x20 (space) or 0x00 to screen in sliding window
W=2500
wr_counts=[]
snaps=[]
clear_events=[]
cur={'n':0}
pending=None
_orig=cpu.wr
def wr(addr,val):
    if 0x0400 <= addr < 0x07E8:
        if val in (0x20,0x00,0x60,0xA0):
            cur['n']+=1
    _orig(addr,val)
cpu.wr=wr
executed=0
import itertools
win=itertools.count()
lastcheck=0
try:
    while executed < 12_000_000:
        cpu.step()
        executed+=1
        if executed-lastcheck>=W:
            lastcheck=executed
            if cur['n']>400:
                # massive clear in this window -> snapshot BEFORE continuing
                snap=bytes(cpu.mem[0x0400:0x07E8])
                clear_events.append(executed)
                snaps.append(snap.hex())
            cur['n']=0
except Exception as e:
    print("EXC", e, "exec", executed)
print("clear events:", len(clear_events))
for i,(e,s) in enumerate(zip(clear_events,snaps)):
    from collections import Counter
    scr=bytes.fromhex(s)
    nz=sum(1 for v in scr if v)
    print(i, "clear@exec", e, "pre-clear nonzero cells", nz)
json.dump({'events':clear_events,'snaps':snaps}, open('/home/user/LOCOMOTION/tools/clears_dataa.json','w'))

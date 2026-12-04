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

ev={'last6C60':-1,'builds':0,'snapshots':[],'lastsw':-1,'swburst':0}
# count tile-writer calls
state={'in6C60':False}
_orig_step=cpu.step
def step():
    pc=cpu.PC
    if pc==0x6C60 and not state['in6C60']:
        state['in6C60']=True
        if ev['last6C60']>=0 and executed-ev['last6C60']>1500:
            # new build burst -> snapshot completed previous board
            ev['builds']+=1
            ev['snapshots'].append({'at':ev['last6C60'], 'screen':bytes(cpu.mem[0x0400:0x07E8]).hex()})
        ev['last6C60']=executed
    _orig_step()
    state['in6C60']=False
cpu.step=step
executed=0
try:
    while executed < 12_000_000:
        cpu.step()
        executed+=1
except Exception as e:
    print("EXC", e, "exec", executed)
# final snapshot
ev['snapshots'].append({'at':ev['last6C60'], 'screen':bytes(cpu.mem[0x0400:0x07E8]).hex()})
print("builds detected:", len(ev['snapshots']))
json.dump(ev['snapshots'], open('/home/user/LOCOMOTION/tools/snaps_dataa.json','w'))
# quick stats per snapshot
from collections import Counter
for i,s in enumerate(ev['snapshots']):
    scr=bytes.fromhex(s['screen'])
    c=Counter(scr)
    print(i, "at_exec", s['at'], "nonzero", sum(1 for v in scr if v), "top3", c.most_common(3))

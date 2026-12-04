import sys, json
from collections import Counter
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATAA.PRG','rb').read()[2:]
mem=bytearray(base)
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
ev=[]
_orig=cpu.wr
def wr(a,v):
    if 0x78E5<=a<0x7950: ev.append((executed,'W',a,v,cpu.PC))
    return _orig(a,v)
cpu.wr=wr
_ord=cpu.rd
def rd(a):
    if 0x78E5<=a<0x7950: ev.append((executed,'R',a,0,cpu.PC))
    return _ord(a)
cpu.rd=rd
executed=0
try:
    while executed < 150_000:
        cpu.step(); executed+=1
except Exception as e:
    print("EXC",e)
print("events:", len(ev))
wpc=Counter(e[4] for e in ev if e[1]=='W')
rpc=Counter(e[4] for e in ev if e[1]=='R')
print("writer PCs:", [(f"${pc:04X}",n) for pc,n in wpc.most_common(12)])
print("reader PCs:", [(f"${pc:04X}",n) for pc,n in rpc.most_common(12)])
# timeline compressed
print("first writes:")
for e,t,a,v,pc in [x for x in ev if x[1]=='W'][:20]:
    print(f"  exec {e} wr ${a:04X}=${v:02X} from $%04X" % pc)
print("first reads:")
for e,t,a,v,pc in [x for x in ev if x[1]=='R'][:20]:
    print(f"  exec {e} rd ${a:04X} from $%04X" % pc)
print("last writes:")
for e,t,a,v,pc in [x for x in ev if x[1]=='W'][-10:]:
    print(f"  exec {e} wr ${a:04X}=${v:02X} from $%04X" % pc)

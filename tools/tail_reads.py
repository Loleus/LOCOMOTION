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
reads=[]
_orig=cpu.rd
def rd(a):
    if 0x7BE0 <= a <= 0x7C40:
        reads.append((executed, a, cpu.PC))
    return _orig(a)
cpu.rd=rd
executed=0
try:
    while executed < 400_000:
        cpu.step()
        executed+=1
except Exception as e:
    print("EXC", e, "exec", executed)
print("blob-tail reads:", len(reads))
pcs=Counter(r[2] for r in reads)
print("reader PCs:", pcs.most_common(10))
for e,a,pc in reads[:60]:
    print("   exec %d rd $%04X from PC $%04X" % (e,a,pc))

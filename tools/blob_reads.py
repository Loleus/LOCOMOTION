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
    if 0x7B00 <= a < 0x7B00+len(blob):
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
print("blob reads:", len(reads))
pcs=Counter(r[2] for r in reads)
print("reader PCs:", pcs.most_common(10))
addrs=sorted(set(r[1] for r in reads))
print("distinct addrs read: %d, range $%04X-$%04X" % (len(addrs), addrs[0], addrs[-1]))
hi=max(addrs)
print("max addr read:", f"${hi:04X}", "offset", hi-0x7B00, "blob len", len(blob))
# timeline: read-address vs exec — print at 12 sample points
for i in range(12):
    t=20000+i*30000
    window=[r for r in reads if abs(r[0]-t)<5000]
    if window:
        print("t≈%d: addrs %s" % (window[0][0], ' '.join("$%04X"%r[1] for r in window[:12])))

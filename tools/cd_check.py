import sys, json
from collections import Counter
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
seg=base[0xCD00:0xD000]
nz=sum(1 for b in seg if b)
print("static $CD00-$D000 nonzero bytes:", nz)
for i in range(0,0x100,16):
    print(f"  ${0xCD00+i:04X}: " + ' '.join(f"{b:02X}" for b in seg[i:i+16]))
blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATAA.PRG','rb').read()[2:]
mem=bytearray(base)
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
ev=[]
_orig=cpu.rd
def rd(a):
    if 0xCC00<=a<0xD000: ev.append((executed,'R',a,cpu.PC))
    return _orig(a)
cpu.rd=rd
_ow=cpu.wr
def wr(a,v):
    if 0xCC00<=a<0xD000: ev.append((executed,'W',a,v))
    return _ow(a,v)
cpu.wr=wr
executed=0
try:
    while executed < 200_000:
        cpu.step(); executed+=1
except Exception as e:
    print("EXC",e)
print("events in $CC00-$CFFF:", len(ev))
if ev:
    print("first 30:")
    for e,t,a,x in ev[:30]: print(f"  exec {e} {t} ${a:04X}" + (f"=${x:02X}" if t=='W' else f" from PC $%04X"%x))
    print("reader PCs:", Counter(x for e,t,a,x in ev if t=='R').most_common(8))
    addrs=[a for e,t,a,x in ev if t=='R']
    if addrs: print("read range: $%04X-$%04X" % (min(addrs),max(addrs)))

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
ev=[]
_orig=cpu.rd
def rd(a):
    if 0x7B00 <= a < 0x7C40: ev.append((executed,'R',a,cpu.PC))
    return _orig(a)
cpu.rd=rd
_ow=cpu.wr
def wr(a,v):
    if 0x0400<=a<0x07E8 or 0xD800<=a<0xDBE8 or 0x2800<=a<0x2A00 or 0x6C00<=a<0x6D00:
        ev.append((executed,'W',a,v))
    return _ow(a,v)
cpu.wr=wr
executed=0
try:
    while executed < 200_000:
        cpu.step(); executed+=1
except Exception as e:
    print("EXC", e)
# bins of 10k
import collections
B=10000
bins=collections.defaultdict(lambda: {'R':0,'WS':0,'WC':0,'WB':0,'W2':0,'W6':0,'Rmin':1<<30,'Rmax':0})
for e,t,a,x in ev:
    b=(e//B)*B
    d=bins[b]
    if t=='R': d['R']+=1; d['Rmin']=min(d['Rmin'],a); d['Rmax']=max(d['Rmax'],a)
    elif t=='W':
        if 0x0400<=a<0x07E8: d['WS']+=1
        elif 0xD800<=a<0xDBE8: d['WC']+=1
        elif 0x2800<=a<0x2A00: d['WB']+=1
        elif 0x6C00<=a<0x6D00: d['W6']+=1
for b in sorted(bins):
    d=bins[b]
    print(f"{b//1000:5d}k: scrW={d['WS']:4d} colW={d['WC']:4d} buf28W={d['WB']:4d} wr6C={d['W6']:3d} blobR={d['R']:3d} blob $%04X-$%04X" % (d['Rmin'] if d['R'] else 0, d['Rmax'] if d['R'] else 0))

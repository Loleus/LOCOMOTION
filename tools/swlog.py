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
log=[]
_orig=cpu.wr
def wr(addr,val):
    if 0x0400 <= addr < 0x07E8 or 0xD800 <= addr < 0xDBE8:
        log.append((executed, addr, val, cpu.PC))
    return _orig(addr,val)
cpu.wr=wr
executed=0
try:
    while executed < 400_000:
        cpu.step()
        executed+=1
except Exception as e:
    print("EXC", e, "exec", executed)
print("total screen/colram writes:", len(log))
json.dump(log, open('/home/user/LOCOMOTION/tools/swlog_dataa.json','w'))
# gap analysis
last=None
gaps=[]
for e,a,v,pc in log:
    if last is not None and e-last>400:
        gaps.append((last,e,e-last))
    last=e
print("gaps >400 instr between consecutive writes:")
for g in gaps[:40]:
    print("   after %d -> %d (gap %d)" % g)
print("num gaps:", len(gaps))

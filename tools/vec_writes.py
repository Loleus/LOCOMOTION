import sys, json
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
    if 0x1FE0<=a<=0x1FFF or 0x00F0<=a<=0x00FF:
        ev.append((executed,'W',a,v,cpu.PC))
    return _orig(a,v)
cpu.wr=wr
executed=0
try:
    while executed < 200_000:
        cpu.step(); executed+=1
except Exception as e:
    print("EXC",e)
print("vector/zp writes:", len(ev))
for e,t,a,v,pc in ev[:50]:
    print(f"  exec {e:6d} ${a:04X}=${v:02X} from $%04X" % pc)

import sys, json
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATAA.PRG','rb').read()[2:]
mem=bytearray(base)
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
spr=[]
_orig=cpu.wr
def wr(a,v):
    if 0xD000<=a<=0xD010 or 0x07F8<=a<=0x07FF:
        spr.append((executed,a,v,cpu.PC))
    return _orig(a,v)
cpu.wr=wr
executed=0
try:
    while executed < 200_000:
        cpu.step(); executed+=1
except Exception as e:
    print("EXC",e)
print("sprite-reg writes:", len(spr))
for e,a,v,pc in spr[:80]:
    print(f"  exec {e:6d} ${a:04X}=${v:02X} from $%04X" % pc)

import sys
from collections import deque
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
fn='LOCOMOTION DATAJ.PRG'
mem=bytearray(base)
blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
pcs=deque(maxlen=200)
marks=[]
executed=0
found_end=False
while executed < 8_000_000:
    pcs.append(cpu.PC)
    if cpu.PC==0x6AB2 and not found_end:
        found_end=True
        print("hit $6AB2 at exec", executed)
    cpu.step(); executed+=1
    if found_end:
        break
lst=list(pcs)
print("context (last 40 PCs before+after hit):")
print(' '.join("%04X" % p for p in lst[-40:]))
sp=cpu.SP
stack=[cpu.mem[0x100+((sp+i)&0xFF)] for i in range(1,14)]
print("stack at hit:", ' '.join("%02X" % v for v in stack))
print("SP:", "%02X" % sp)

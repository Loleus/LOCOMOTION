import sys
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATAA.PRG','rb').read()[2:]
mem=bytearray(base)
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
path=[]
executed=0
try:
    while executed < 3500:
        path.append(cpu.PC)
        cpu.step(); executed+=1
except Exception as e:
    print("EXC",e)
# compress: unique sequence with counts
seq=[]
for p in path:
    if seq and seq[-1][0]==p: seq[-1][1]+=1
    else: seq.append([p,1])
print("PC path (addr x count):")
line=[]
for p,c in seq[:600]:
    line.append("$%04X"%p + ("" if c==1 else "x%d"%c))
print(' '.join(line))

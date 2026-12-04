import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
from collections import Counter
d=open('/home/user/LOCOMOTION/prg/LOCOMOTION   [I].PRG','rb').read()
mem=bytearray(0x10000)
mem[0x0801:0x0801+len(d)-2]=d[2:]
cpu=CPU(mem)
cpu.PC=0x080B
cpu.SP=0xFF
cpu.wr(0x01,0x37)
pc_hist=Counter()
N=3_000_000
for i in range(N):
    pc_hist[cpu.PC>>8]+=1
    cpu.step()
print("top page-hot spots:")
for pg,c in pc_hist.most_common(12):
    print(f"  page ${pg:02X}xx: {c}")
print("PC now:", cpu.PC)
# disasm around current PC
from dis6502 import disasm
print('\n'.join(disasm(cpu.mem, cpu.PC-16, cpu.PC+16, 0)))

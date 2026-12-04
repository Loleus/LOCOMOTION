import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
from collections import Counter
d=open('/home/user/LOCOMOTION/asm/FLT-LOCOMOTION+2.PRG','rb').read()
mem=bytearray(0x10000)
mem[0x0801:0x0801+len(d)-2]=d[2:]
cpu=CPU(mem)
cpu.PC=0x080B
cpu.SP=0xFF
cpu.wr(0x01,0x37)
# run stage 1 (2.1849M instrs)
for i in range(2_184_899):
    cpu.step()
print("after stage1: PC=%04X head=%s" % (cpu.PC, bytes(cpu.mem[0x0801:0x0805]).hex(' ')))
pc_hist=Counter()
import time
t0=time.time()
for i in range(1_500_000):
    pc_hist[cpu.PC]+=1
    cpu.step()
print("1.5M instr in %.1fs" % (time.time()-t0))
print("hot PCs:")
for a,c in pc_hist.most_common(14):
    print(f"  ${a:04X}: {c}")
print("PC now:", cpu.PC)
print("bank $01:", cpu.mem[1])
from dis6502 import disasm
print('\n'.join(disasm(cpu.mem, max(0x100,(cpu.PC&0xFFF0)-20), (cpu.PC&0xFFF0)+24, 0)))

import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
d=open('/home/user/LOCOMOTION/asm/FLT-LOCOMOTION+2.PRG','rb').read()
mem=bytearray(0x10000)
mem[0x0801:0x0801+len(d)-2]=d[2:]
cpu=CPU(mem)
cpu.PC=0x080B
cpu.SP=0xFF
cpu.mem[1]=0x37
executed=0
LIMIT=70_000_000
while executed < LIMIT:
    cpu.step()
    executed+=1
print("done at", executed, "PC=%04X" % cpu.PC, flush=True)
open('/home/user/LOCOMOTION/tools/unpacked_intro.bin','wb').write(bytes(cpu.mem))
print("dumped", flush=True)

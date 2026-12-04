import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
d=open('/home/user/LOCOMOTION/asm/FLT-LOCOMOTION+2.PRG','rb').read()
mem=bytearray(0x10000)
mem[0x0801:0x0801+len(d)-2]=d[2:]
cpu=CPU(mem)
cpu.PC=0x080B
cpu.SP=0xFF
cpu.wr(0x01,0x37)
for i in range(2_184_899):
    cpu.step()
print("stage2 begin: PC=%04X 01=%02X" % (cpu.PC, cpu.mem[1]))
derailed=False
for i in range(4_000_000):
    cpu.step()
    if cpu.PC >= 0xE000 and cpu.PC < 0xFF00 and not derailed:
        derailed=True
        print("entered ROM area at PC=$%04X exec-off %d, 01=%02X" % (cpu.PC, i, cpu.mem[1]))
        print("mem E540-E560:", bytes(cpu.mem[0xE540:0xE560]).hex(' '))
        print("mem 0EC0-0EF5:", bytes(cpu.mem[0x0EC0:0x0EF5]).hex(' '))
        break
if not derailed:
    print("no ROM entry; PC=%04X 01=%02X" % (cpu.PC, cpu.mem[1]))

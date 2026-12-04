import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
from collections import deque
d=open('/home/user/LOCOMOTION/asm/FLT-LOCOMOTION+2.PRG','rb').read()
mem=bytearray(0x10000)
mem[0x0801:0x0801+len(d)-2]=d[2:]
cpu=CPU(mem)
cpu.PC=0x080B
cpu.SP=0xFF
cpu.wr(0x01,0x37)
for i in range(2_184_899):
    cpu.step()
hist=deque(maxlen=40)
derailed=False
for i in range(4_000_000):
    hist.append((cpu.PC, cpu.A, cpu.X, cpu.Y, cpu.SP, cpu.C, cpu.Z))
    cpu.step()
    if cpu.PC < 0x00F0 and not derailed:
        derailed=True
        print("derail to $%04X at exec-off %d" % (cpu.PC, i))
        for h in list(hist)[-25:]:
            print("  PC=%04X A=%02X X=%02X Y=%02X SP=%02X C=%d Z=%d" % h)
        from dis6502 import disasm
        print('\n'.join(disasm(cpu.mem, 0x00E0, 0x0150, 0)))
        break
if not derailed:
    print("no derail; PC=%04X" % cpu.PC)

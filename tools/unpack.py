import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
d=open('/home/user/LOCOMOTION/asm/FLT-LOCOMOTION+2.PRG','rb').read()
mem=bytearray(0x10000)
mem[0x0801:0x0801+len(d)-2]=d[2:]
cpu=CPU(mem)
cpu.PC=0x080B
cpu.SP=0xFF
cpu.wr(0x01,0x37)
executed=0
try:
    while executed < 20_000_000:
        pc=cpu.PC
        # stop when the "restore and jump to game" JMP $0801 executes
        if pc==0x08C3 and cpu.mem[0x01]==0x37 and executed>1000:
            pass
        if pc==0x0801 and executed>5000:
            print("reached final JMP $0801 target at exec", executed)
            break
        cpu.step()
        executed+=1
        if executed % 2_000_000 == 0:
            print("...", executed, "PC=%04X" % cpu.PC)
except Exception as e:
    print("stopped:", e, "PC=%04X" % cpu.PC, "exec=", executed)
print("executed:", executed)
open('/home/user/LOCOMOTION/tools/unpacked.bin','wb').write(bytes(cpu.mem))
print("dumped 64K")

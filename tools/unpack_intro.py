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
LIMIT=250_000_000
last_report=0
while executed < LIMIT:
    pc=cpu.PC
    if pc in (0xDC00,):
        pass
    cpu.step()
    executed+=1
    if executed % 25_000_000 == 0:
        print("...", executed, "PC=%04X 01=%02X D011=%02X" % (cpu.PC, cpu.mem[1], cpu.mem[0xD011]), flush=True)
    # detect keyboard wait: many reads of DC00 -> we watch for a tight loop with LDA $DC00
    if executed > 40_000_000 and executed % 1_000_000 == 0:
        print("  probe PC=%04X 01=%02X" % (cpu.PC, cpu.mem[1]), flush=True)
print("done at", executed, "PC=%04X" % cpu.PC, flush=True)
open('/home/user/LOCOMOTION/tools/unpacked_intro.bin','wb').write(bytes(cpu.mem))
print("dumped", flush=True)

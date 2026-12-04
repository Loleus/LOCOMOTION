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
LIMIT=120_000_000
stable=0
while executed < LIMIT:
    pc=cpu.PC
    # heuristics: real game begins once PC runs code in $0801-$7FFF for a long stretch
    # without a packer reset; detect entry to $0801 with non-packer header
    if pc==0x0801 and bytes(cpu.mem[0x0801:0x0801+5])!=bytes.fromhex('a20078e601') and executed>1000:
        print("REAL GAME CODE at $0801 after", executed, flush=True)
        break
    cpu.step()
    executed+=1
    if executed % 20_000_000 == 0:
        print("...", executed, "PC=%04X 01=%02X" % (cpu.PC, cpu.mem[1]), flush=True)
else:
    print("LIMIT reached; PC=%04X" % cpu.PC, flush=True)
print("executed:", executed, flush=True)
open('/home/user/LOCOMOTION/tools/unpacked_full.bin','wb').write(bytes(cpu.mem))
print("dumped unpacked_full.bin", flush=True)

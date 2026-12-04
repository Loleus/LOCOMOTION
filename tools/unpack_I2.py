import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
d=open('/home/user/LOCOMOTION/prg/LOCOMOTION   [I].PRG','rb').read()
mem=bytearray(0x10000)
mem[0x0801:0x0801+len(d)-2]=d[2:]
cpu=CPU(mem)
cpu.PC=0x080B
cpu.SP=0xFF
cpu.wr(0x01,0x37)
executed=0
seen_0c00=0
LIMIT=90_000_000
while executed < LIMIT:
    if cpu.PC==0x0C00:
        seen_0c00+=1
        print("hit $0C00 #%d at exec %d; mem $0C00: %s" % (seen_0c00, executed, bytes(cpu.mem[0x0C00:0x0C10]).hex(' ')), flush=True)
        if seen_0c00>=1:
            break
    cpu.step()
    executed+=1
    if executed % 10_000_000 == 0:
        print("...", executed, "PC=%04X" % cpu.PC, flush=True)
print("executed:", executed, "PC=%04X" % cpu.PC, flush=True)
open('/home/user/LOCOMOTION/tools/unpacked_I.bin','wb').write(bytes(cpu.mem))
print("dumped", flush=True)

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
PACKER = bytes.fromhex('a20078e601')
stage=0
while executed < 200_000_000:
    if cpu.PC==0x0801:
        head=bytes(cpu.mem[0x0801:0x0801+5])
        if head==PACKER:
            stage+=1
            print("packer stage", stage, "at exec", executed)
        else:
            print("REAL CODE at $0801 after", executed, "instructions")
            print("head:", head.hex(' '))
            break
    cpu.step()
    executed+=1
else:
    print("gave up at", executed)
print("executed:", executed)
open('/home/user/LOCOMOTION/tools/unpacked2.bin','wb').write(bytes(cpu.mem))

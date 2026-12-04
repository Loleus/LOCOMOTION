import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU

path = sys.argv[1] if len(sys.argv)>1 else '/home/user/LOCOMOTION/prg/LOCOMOTION   [I].PRG'
out  = sys.argv[2] if len(sys.argv)>2 else '/home/user/LOCOMOTION/tools/unpacked_I.bin'
entry= int(sys.argv[3],16) if len(sys.argv)>3 else 0x0807

d=open(path,'rb').read()
mem=bytearray(0x10000)
mem[0x0801:0x0801+len(d)-2]=d[2:]
cpu=CPU(mem)
cpu.PC=entry
cpu.SP=0xFF
cpu.wr(0x01,0x37)
executed=0
stage=0
while executed < 60_000_000:
    if cpu.PC==0x0801:
        head=bytes(cpu.mem[0x0801:0x0801+5])
        if head==bytes.fromhex('a20078e601'):
            stage+=1
            print("packer stage", stage, "at exec", executed, flush=True)
        else:
            print("REAL CODE at $0801 after", executed, "instructions", flush=True)
            print("head:", head.hex(' '), flush=True)
            break
    cpu.step()
    executed+=1
else:
    print("gave up at", executed, flush=True)
print("executed:", executed, flush=True)
open(out,'wb').write(bytes(cpu.mem))
print("dumped", out, flush=True)

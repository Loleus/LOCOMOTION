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
LIMIT=90_000_000
pressed=False
while executed < LIMIT:
    pc=cpu.PC
    if pc==0x0FE0 and not pressed:
        cpu.keyval=0xEF   # SPACE pressed
        pressed=True
        print("SPACE at exec", executed, flush=True)
    if pc==0x0FF3 and pressed:
        cpu.keyval=0xFF   # release
        print("game start sequence at exec", executed, flush=True)
        # run a bit more to let init complete (menu draw etc), stop after 3M more
        start=executed
        while executed-start < 8_000_000:
            cpu.step()
            executed+=1
            if cpu.PC==0x0FF3 and executed-start>100:
                print("looped back to 0FF3? stop", flush=True)
                break
        break
    cpu.step()
    executed+=1
print("executed:", executed, "PC=%04X" % cpu.PC, flush=True)
open('/home/user/LOCOMOTION/tools/unpacked_game.bin','wb').write(bytes(cpu.mem))
print("dumped unpacked_game.bin", flush=True)

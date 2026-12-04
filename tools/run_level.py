import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
from dis6502 import disasm

mem=bytearray(open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read())
# load DATAA blob at $7B00
blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATAA.PRG','rb').read()[2:]
mem[0x7B00:0x7B00+len(blob)]=blob
# neutralize disk loader if present
mem[0x7D00]=0x60  # RTS — skip $7D00 call
cpu=CPU(mem)
cpu.PC=0x6909
cpu.SP=0x80
cpu.mem[1]=0x37
executed=0
LIMIT=15_000_000
while executed<LIMIT:
    cpu.step()
    executed+=1
    if cpu.PC==0x7D00:
        cpu.PC=0x7D01  # skip
print("ran", executed, "PC=%04X" % cpu.PC, flush=True)
out=bytes(cpu.mem)
open('/home/user/LOCOMOTION/tools/level_state.bin','wb').write(out)
# screen dump
screen=out[0x0400:0x07E8]
print("=== SCREEN (screen codes hex) ===")
for r in range(25):
    row=screen[r*40:(r+1)*40]
    print(f"{r:02d}: "+" ".join(f"{x:02X}" for x in row))

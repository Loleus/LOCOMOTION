import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from dis6502 import disasm
d=open('/home/user/LOCOMOTION/asm/FLT-LOCOMOTION+2.PRG','rb').read()
mem=d[2:]; base=0x0801
# BASIC stub
basic = d[0:16]
print("BASIC bytes:", basic.hex(' '))
print("SYS addr:", 0x080B)
print("\n--- disassembly from $080B ---")
print('\n'.join(disasm(mem, 0x080B, 0x08FF, base)))

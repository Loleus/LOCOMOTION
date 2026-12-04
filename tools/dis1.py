import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from dis6502 import disasm
mem=open('/home/user/LOCOMOTION/tools/unpacked.bin','rb').read()
def show(start,end):
    print('\n'.join(disasm(mem, start, end, 0)))
    print('='*60)
show(0x6900, 0x6A60)   # around refs to $7B00 (level data usage)
show(0x5F90, 0x5FD0)
show(0x7080, 0x7100)

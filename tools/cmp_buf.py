import sys
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
snaps={}
for fn in ('LOCOMOTION DATAJ.PRG','LOCOMOTION DATAL.PRG'):
    mem=bytearray(base)
    blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
    mem[0x7B00:0x7B00+len(blob)]=blob
    cpu=CPU(mem)
    cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
    executed=0
    try:
        while executed < 300_000:
            if cpu.PC==0x2901:
                snaps[fn]=bytes(cpu.mem[0x28C0:0x2960])
                break
            cpu.step(); executed+=1
    except Exception as e:
        snaps[fn]=bytes(cpu.mem[0x28C0:0x2960])
        print(fn,"EXC",e)
J=snaps['LOCOMOTION DATAJ.PRG']; L=snaps['LOCOMOTION DATAL.PRG']
print("J $28C0:", ' '.join("%02X" % b for b in J[:0x50]))
print("L $28C0:", ' '.join("%02X" % b for b in L[:0x50]))
print("J $2910:", ' '.join("%02X" % b for b in J[0x50:]))
print("L $2910:", ' '.join("%02X" % b for b in L[0x50:]))
# search JSR opcodes in J buffer
for i,b in enumerate(J):
    if b==0x20:
        print("J: JSR at $%04X -> $%04X" % (0x28C0+i, J[i+1]|J[i+2]<<8))

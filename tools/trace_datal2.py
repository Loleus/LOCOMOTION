import sys
from collections import deque
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
for fn in ('LOCOMOTION DATAL.PRG',):
    mem=bytearray(base)
    blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
    mem[0x7B00:0x7B00+len(blob)]=blob
    cpu=CPU(mem)
    cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
    pcs=deque(maxlen=400)
    executed=0
    try:
        while executed < 2_000_000:
            pcs.append(cpu.PC)
            cpu.step(); executed+=1
    except Exception as e:
        print(fn, "EXC", e, "exec", executed)
    lst=list(pcs)
    print("last 120 PCs:")
    print(' '.join("%04X" % p for p in lst[-120:]))
    sp=cpu.SP
    stack=[cpu.mem[0x100+((sp+i)&0xFF)] for i in range(1,14)]
    print("stack:", ' '.join("%02X" % v for v in stack))

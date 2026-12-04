import sys
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
print("STATIC $2901-$2920:", ' '.join("%02X" % b for b in base[0x2901:0x2921]))
for fn in ('LOCOMOTION DATAJ.PRG','LOCOMOTION DATAL.PRG'):
    mem=bytearray(base)
    blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
    mem[0x7B00:0x7B00+len(blob)]=blob
    cpu=CPU(mem)
    cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
    executed=0
    hit=False
    try:
        while executed < 300_000:
            if cpu.PC==0x2901 and not hit:
                hit=True
                print(fn, "-> first PC=$2901 at exec", executed)
                print("  RUNTIME $2901-$2920:", ' '.join("%02X" % b for b in cpu.mem[0x2901:0x2921]))
                if fn.endswith('DATAL.PRG'):
                    pass
            cpu.step(); executed+=1
    except Exception as e:
        print(fn, "EXC", e, "exec", executed)
        print("  RUNTIME $2901-$2920:", ' '.join("%02X" % b for b in cpu.mem[0x2901:0x2921]))
        continue
    if not hit: print(fn, "never executed $2901 in 300K")

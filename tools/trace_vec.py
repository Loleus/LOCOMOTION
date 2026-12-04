import sys
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
for fn in ('LOCOMOTION DATAL.PRG','LOCOMOTION DATAK.PRG'):
    mem=bytearray(base)
    blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
    mem[0x7B00:0x7B00+len(blob)]=blob
    cpu=CPU(mem)
    cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
    wlog=[]
    _orig=cpu.wr
    def wr(addr,val):
        if 0x1FE0 <= addr <= 0x1FFF:
            wlog.append((addr,val,cpu.PC))
        _orig(addr,val)
    cpu.wr=wr
    executed=0
    try:
        while executed < 300_000:
            cpu.step(); executed+=1
    except Exception as e:
        print(fn, "EXC", e, "exec", executed)
        continue
    print(fn, f"exec={executed} writes to $1FEx-$1FFx: {len(wlog)}")
    for a,v,pc in wlog[:30]:
        print(f"   wr ${a:04X}=${v:02X} from PC=${pc:04X}")
    print("   vec $1FF0:", f"${cpu.mem[0x1FF0]:02X}${cpu.mem[0x1FF1]:02X}")

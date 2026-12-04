import sys
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
fn='LOCOMOTION DATAA.PRG'
mem=bytearray(base)
blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
_step=cpu.step
def step():
    op=cpu.mem[cpu.PC]
    if op==0x02:
        print("0x02 fetched at PC=$%04X, A=%02X X=%02X Y=%02X" % (cpu.PC,cpu.A,cpu.X,cpu.Y))
        print("bytes: ", ' '.join("%02X" % cpu.mem[cpu.PC+i] for i in range(-6,10)))
    return _step()
cpu.step=step
executed=0
try:
    while executed < 1_000_000:
        cpu.step(); executed+=1
except Exception as e:
    print("EXC:", e, "exec", executed)
print("done 1M without raise" if executed>=1_000_000 else "stopped")

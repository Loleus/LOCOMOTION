import sys, json
from collections import deque
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
mem=bytearray(base)
blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATAL.PRG','rb').read()[2:]
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37

writes=[]
_orig=cpu.wr
def wr(addr,val):
    if 0x2800 <= addr <= 0x2FFF:
        writes.append((addr,val,cpu.PC))
    _orig(addr,val)
cpu.wr=wr

pcs=deque(maxlen=120)
executed=0
try:
    while executed < 2_000_000:
        pcs.append(cpu.PC)
        cpu.step()
        executed+=1
except Exception as e:
    print("EXC:", e, "exec", executed)
print("last PCs:", ' '.join(f"{p:04X}" for p in list(pcs)[-60:]))
print(f"writes to $28xx-2Fxx: {len(writes)}")
for addr,val,pc in writes[:40]:
    print(f"  wr ${addr:04X}=${val:02X} from PC=${pc:04X}")
# memory at 0x2900-0x2960 now
seg=bytes(cpu.mem[0x2900:0x2960])
print("mem $2900:", ' '.join(f"{b:02X}" for b in seg))

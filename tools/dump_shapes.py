import sys, json
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATAA.PRG','rb').read()[2:]
mem=bytearray(base)
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
executed=0
try:
    while executed < 150_000:
        cpu.step(); executed+=1
except Exception as e:
    print("EXC",e)
st=bytes(cpu.mem)
json.dump({'C000': st[0xC000:0xD000].hex(), 'tab73BD': st[0x73BD:0x73BD+512].hex(), 'B500': st[0xB500:0xB600].hex()},
          open('/home/user/LOCOMOTION/tools/memdump_a1.json','w'))
print("dumped $C000-$CFFF (charset/SHAPES region), $73BD table, $B500")
# quick charset check: count rows that are 0xFF or 0x00 in first 2048 bytes at C000
seg=st[0xC000:0xC800]
ff=sum(1 for b in seg if b==0xFF); z=sum(1 for b in seg if b==0)
print("C000-C7FF: FF rows=%d, 00 rows=%d of 2048" % (ff,z))
for base in (0xC000,0xC400,0xC800):
    seg2=st[base:base+64]
    print("$%04X:" % base, ' '.join("%02X"%b for b in seg2[:32]))
tab=st[0x73BD:0x73BD+64]
print("tab $73BD first 32 words:", ' '.join("%02X%02X"%(tab[i*2+1],tab[i*2]) for i in range(16)))

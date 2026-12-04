import sys
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
for fn in ('LOCOMOTION DATAA.PRG','LOCOMOTION DATAJ.PRG','LOCOMOTION DATAK.PRG'):
    mem=bytearray(base)
    blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
    mem[0x7B00:0x7B00+len(blob)]=blob
    cpu=CPU(mem)
    cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
    hits={'0x9E':0,'0x9F':0,'0x9C':0,'0x02':0}
    # wrap step to peek opcode
    _step=cpu.step
    def step():
        op=cpu.mem[cpu.PC]
        if op==0x9E: hits['0x9E']+=1
        elif op==0x9F: hits['0x9F']+=1
        elif op==0x9C: hits['0x9C']+=1
        elif op==0x02: hits['0x02']+=1
        return _step()
    cpu.step=step
    executed=0
    try:
        while executed < 1_000_000:
            cpu.step(); executed+=1
    except Exception as e:
        print(fn, "EXC", e, "exec", executed, "hits:", hits)
        continue
    print(fn, "exec", executed, "hits:", hits)

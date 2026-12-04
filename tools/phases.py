import sys, json
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU
base=open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
fn='LOCOMOTION DATAA.PRG'
mem=bytearray(base)
blob=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()[2:]
mem[0x7B00:0x7B00+len(blob)]=blob
cpu=CPU(mem)
cpu.PC=0x6909; cpu.SP=0x80; cpu.mem[1]=0x37
state={'last':-1,'gapstart':-1,'phases':[], 'snapcount':0}
def wr(addr,val):
    if 0x0400 <= addr < 0x07E8:
        if state['last']>=0 and executed-state['last']>3000:
            # phase boundary: snapshot current screen
            snap=bytes(cpu.mem[0x0400:0x07E8])
            state['phases'].append({'end_exec':state['last'], 'start_next':executed,
                                    'screen':snap.hex()})
        state['last']=executed
    cpu.mem[addr]=val & 0xFF
cpu.wr=wr
executed=0
import builtins
try:
    while executed < 12_000_000:
        cpu.step()
        executed+=1
except Exception as e:
    print("EXC", e, "exec", executed)
print("phases found:", len(state['phases']))
out=[{'end_exec':p['end_exec'], 'start_next':p['start_next']} for p in state['phases']]
json.dump({'phases':state['phases']}, open('/home/user/LOCOMOTION/tools/phases_dataa.json','w'))
print("saved tools/phases_dataa.json")
for i,p in enumerate(out):
    print(i, "writes_end@", p['end_exec'], "next_start@", p['start_next'], "gap", p['start_next']-p['end_exec'])

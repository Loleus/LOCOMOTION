import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from dis6502 import OPS
mem=open('/home/user/LOCOMOTION/tools/unpacked.bin','rb').read()

def follow(start, seen=None):
    """recursive descent from start; returns set of instruction addresses and labels"""
    if seen is None: seen={}
    stack=[start]
    while stack:
        pc=stack.pop()
        while True:
            if pc in seen: break
            if not (0x0200<=pc<0x10000): break
            op=mem[pc]
            if op not in OPS: 
                seen[pc]=('UNK',op,1); break
            m,l=OPS[op]
            seen[pc]=(m,op,l)
            if m in ('JMP',):
                a=mem[pc+1]|(mem[pc+2]<<8)
                # indirect jmp: stop
                if op==0x6C: seen[pc]=('JMP*',op,3); break
                stack.append(a); break
            if m=='JSR':
                a=mem[pc+1]|(mem[pc+2]<<8)
                stack.append(a); pc=pc+3; continue
            if m=='RTS' or m=='RTI' or m=='BRK': break
            if m.startswith('B'):
                off=mem[pc+1]
                if off>127: off-=256
                stack.append((pc+2+off)&0xFFFF)
                pc=pc+2; continue
            pc=pc+l
    return seen

def render(seen, start=0x0801, end=0x8000):
    lines=[]
    addrs=sorted(a for a in seen if start<=a<=end)
    i=0
    prev_end=None
    while i < len(addrs):
        a=addrs[i]
        if prev_end is not None and a>prev_end:
            lines.append(f"      --- gap ${prev_end:04X}-${a:04X} ({' '.join(f'{b:02X}' for b in mem[prev_end:a][:24])}...) ---")
        m,op,l=seen[a]
        b=mem[a:a+l]
        if m in ('JSR','JMP') and l==3:
            tgt=mem[a+1]|(mem[a+2]<<8)
            s=f"{m} ${tgt:04X}"
        elif l==2:
            if m.startswith('B'):
                off=mem[a+1]
                if off>127: off-=256
                s=f"{m} ${(a+2+off)&0xFFFF:04X}"
            else:
                s=f"{m} ${b[1]:02X}"
        elif l==3:
            s=f"{m} ${(b[1]|(b[2]<<8)):04X}"
        else:
            s=m
        if m=='UNK': s=f".BYTE ${op:02X}"
        lines.append(f"{a:04X}  {b.hex(' '):8s} {s}")
        prev_end=a+l
        i+=1
    return lines

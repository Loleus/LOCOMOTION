import re
mem=open('/home/user/LOCOMOTION/tools/unpacked.bin','rb').read()
# PETSCII: A-Z 0x41-0x5A & 0xC1-0xDA, digits 0x30-0x39, punctuation
def petscii(b):
    if 0x20<=b<=0x5F: return chr(b)
    if 0x41<=b<=0x5A: return chr(b)
    if 0xC1<=b<=0xDA: return chr(b-0x80)
    return '.'
# find runs of printable chars >=6
out=[]
i=0
while i < len(mem):
    s=''
    start=i
    while i<len(mem):
        b=mem[i]
        c=petscii(b)
        if (b>=0x20 and b<=0x5f) or (b>=0xc1 and b<=0xda) or b in (0x0d,0x20):
            s+=c; i+=1
        else:
            break
    if len(s)>=6 and any(ch.isalnum() for ch in s):
        out.append((start,s))
    i+=1
for a,s in out:
    print(f"${a:04X} (file off {a-0x0801:05X}): {s}")

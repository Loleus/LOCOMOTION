import sys
mem=open(sys.argv[1],'rb').read()
def petscii(b):
    if 0x20<=b<=0x5F: return chr(b)
    if 0xC1<=b<=0xDA: return chr(b-0x80)
    return '.'
out=[]
i=0
while i < len(mem):
    s=''; start=i
    while i<len(mem):
        b=mem[i]; c=petscii(b)
        if (0x20<=b<=0x5F) or (0xC1<=b<=0xDA) or b==0x0d:
            s+=c; i+=1
        else: break
    if len(s)>=6 and any(ch.isalnum() for ch in s):
        out.append((start,s))
    i+=1
for a,s in out:
    print(f"${a:04X}: {s}")

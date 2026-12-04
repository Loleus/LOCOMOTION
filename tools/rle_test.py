import os
def load(fn):
    d=open('/home/user/LOCOMOTION/asm/'+fn,'rb').read()
    return d[2:]
def rle_vc(b):
    out=[]
    i=0
    while i+1 < len(b):
        v=b[i]; c=b[i+1]
        if c==0: 
            i+=2; continue
        out += [v]*c
        i+=2
    return out
def rle_cv(b):
    out=[]
    i=0
    while i+1 < len(b):
        c=b[i]; v=b[i+1]
        if c==0:
            i+=2; continue
        out += [v]*c
        i+=2
    return out
for f in sorted(os.listdir('/home/user/LOCOMOTION/asm')):
    if f.startswith('LOCOMOTION DATA'):
        b=load(f)
        for name,dec in (('VC',rle_vc),('CV',rle_cv)):
            out=dec(b)
            print(f, name, "decoded len:", len(out), "nonzero:", sum(1 for x in out if x!=0))

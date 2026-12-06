import sys, os, glob

def load_prg(path):
    with open(path,'rb') as f:
        d = f.read()
    addr = d[0] | (d[1]<<8)
    return addr, d[2:]

base = '/home/user/LOCOMOTION/asm'
for fn in sorted(os.listdir(base)):
    addr, data = load_prg(os.path.join(base, fn))
    print(f"{fn:32s} load=${addr:04X} len={len(data)} end=${addr+len(data)-1:04X}")

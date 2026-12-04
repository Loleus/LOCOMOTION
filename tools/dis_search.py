import sys; sys.path.insert(0,'/home/user/LOCOMOTION/tools')
mem=open('/home/user/LOCOMOTION/tools/unpacked.bin','rb').read()
# find absolute references (2-byte LE) to a set of addresses in $0801-$8000
targets = [0x7B00, 0x886F, 0x88A7]
for t in targets:
    hits=[]
    pat = bytes([t&0xFF, t>>8])
    i=0
    while True:
        i = mem.find(pat, i)
        if i<0: break
        if 0x0801<=i<0x8000: hits.append(i)
        i+=1
    print(f"refs to ${t:04X}:", [f"${h:04X}" for h in hits])

import json
from collections import defaultdict, Counter
d36=json.load(open('/home/user/LOCOMOTION/tools/levels36.json'))
sig=defaultdict(Counter)
tot=Counter()
for k,lv in sorted(d36.items()):
    scr=bytes.fromhex(lv['screen'])
    blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off=(lv['level']-1)*80
    grid=[blob[off+r*10:off+r*10+10] for r in range(8)]
    for cy in range(8):
        for cx in range(10):
            pid=grid[cy][cx]
            chars=tuple(scr[(3*cy+ry)*40+3*cx+rx] for ry in range(3) for rx in range(3))
            sig[pid][chars]+=1
            tot[pid]+=1
print("distinct piece IDs:", len(sig))
cons=sum(1 for pid in sig if sig[pid].most_common(1)[0][1]/tot[pid] > 0.8)
print("IDs with >80% dominant signature:", cons)
state=open('/home/user/LOCOMOTION/tools/level_state.bin','rb').read()
charset=state[0x1800:0x1800+2048]
for pid,_ in tot.most_common(16):
    best,n=sig[pid].most_common(1)[0]
    print("piece $%02X usage %d, top x%d/%d:" % (pid,tot[pid],n,tot[pid]))
    for r in range(3):
        row=best[r*3:(r+1)*3]
        art=''.join('#' if charset[ch*8+r]&0x80 else '.' for ch in row)
        print("   ", art, "|", ' '.join("%02X"%ch for ch in row))

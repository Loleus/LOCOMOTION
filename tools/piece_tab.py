import json
from collections import defaultdict, Counter
d36=json.load(open('/home/user/LOCOMOTION/tools/levels36.json'))
# piece grid: blob[i] row-major 8 rows x 10 cols; screen cell (cx,cy) = chars x=4cx..4cx+3, y=3cy..3cy+2
# build piece -> list of 12-char screens (raw, may be polluted)
sig=defaultdict(Counter)
samples=defaultdict(list)
for k,lv in sorted(d36.items()):
    scr=bytes.fromhex(lv['screen'])
    blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off=(lv['level']-1)*80
    grid=[blob[off+r*10:off+r*10+10] for r in range(8)]
    for cy in range(8):
        for cx in range(10):
            pid=grid[cy][cx]
            chars=tuple(scr[(3*cy+ry)*40+4*cx+rx] for ry in range(3) for rx in range(4))
            sig[pid][chars]+=1
            if len(samples[pid])<3: samples[pid].append((k,cx,cy,chars))
print("distinct piece IDs:", len(sig))
# print top pieces by usage with most common 12-char signature
tot=Counter()
for pid,c in sig.items():
    tot[pid]=sum(c.values())
for pid,_ in tot.most_common(30):
    best,n=sig[pid].most_common(1)[0]
    # render 12 chars as 4x3 ascii art using charset
    state=open('/home/user/LOCOMOTION/tools/level_state.bin','rb').read()
    charset=state[0x1800:0x1800+2048]
    print("piece $%02X usage %d, top sig x%d:" % (pid,tot[pid],n))
    for r in range(3):
        row=best[r*4:(r+1)*4]
        line1=''.join('#' if charset[ch*8+0]&0x80 else '.' for ch in row)
        line2=''.join('#' if charset[ch*8+3]&0x80 else '.' for ch in row)
        print("   ", line1, "|", ' '.join("%02X"%ch for ch in row), "| mid:", line2)

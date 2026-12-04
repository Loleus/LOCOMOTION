import json
from collections import defaultdict, Counter
d36=json.load(open('/home/user/LOCOMOTION/tools/levels36.json'))
state=open('/home/user/LOCOMOTION/tools/level_state.bin','rb').read()
charset=state[0x1800:0x1800+2048]
tpl=[0x34,0x35,0x36, 0x41,0x42,0x43, 0x37,0x38,0x39, 0x44,0x45,0x46, 0x3A,0x3B,0x3C, 0x47,0x48,0x49, 0x3D,0x3E,0x3F, 0x4A,0x4B,0x4C]
# CORRECT grid: 13 cols; col 0-8 = blob[r*9+c]; col 9-11 = template; col 12 = blob[72+r]
sig9=defaultdict(Counter); tot9=Counter()
sig10=defaultdict(Counter); tot10=Counter()
for k,lv in sorted(d36.items()):
    scr=bytes.fromhex(lv['screen'])
    blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off=(lv['level']-1)*80
    for cy in range(8):
        for cx in range(13):
            chars=tuple(scr[(3*cy+ry)*40+3*cx+rx] for ry in range(3) for rx in range(3))
            pid9 = blob[off+cy*9+cx] if cx<9 else (tpl[cy*3+(cx-9)] if cx<12 else blob[off+72+cy])
            sig9[pid9][chars]+=1; tot9[pid9]+=1
            pid10 = blob[off+cy*10+cx] if cx<10 else (tpl[cy*3+(cx-10)] if cx<13 else 0)
            sig10[pid10][chars]+=1; tot10[pid10]+=1
def score(sig,tot):
    good=sum(c.most_common(1)[0][1] for c in sig.values())
    return good/sum(tot.values()), sum(1 for p in sig if sig[p].most_common(1)[0][1]/tot[p]>0.95), len(sig)
print("stride 9 (+tail col12): consistency=%.4f  IDs>=95%%: %d/%d" % score(sig9,tot9))
print("stride 10 (old, wrong): consistency=%.4f  IDs>=95%%: %d/%d" % score(sig10,tot10))

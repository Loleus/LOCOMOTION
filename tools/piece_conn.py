import json
from collections import defaultdict, Counter
d36=json.load(open('/home/user/LOCOMOTION/tools/levels36.json'))
state=open('/home/user/LOCOMOTION/tools/level_state.bin','rb').read()
charset=state[0x1800:0x1800+2048]
sig=defaultdict(Counter)
tot=Counter()
for k,lv in sorted(d36.items()):
    scr=bytes.fromhex(lv['screen'])
    blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off=(lv['level']-1)*80
    grid=[blob[off+r*10:off+r*10+10] for r in range(8)]
    for cy in range(8):
        for cx in range(13):
            if cx<10: pid=grid[cy][cx]
            else: pid=None
            # screen chars for cols 10-12 (markers) too
            chars=tuple(scr[(3*cy+ry)*40+3*cx+rx] for ry in range(3) for rx in range(3))
            if pid is None:
                # marker piece: ID from static template row
                tpl=[0x34,0x35,0x36,0x41,0x42,0x43,0x37,0x38,0x39,0x44,0x45,0x46,0x3A,0x3B,0x3C,0x47,0x48,0x49,0x3D,0x3E,0x3F,0x4A,0x4B,0x4C]
                pid=tpl[cy*3+(cx-10)]
            sig[pid][chars]+=1
            tot[pid]+=1

def bitmap(chars):
    bm=[[0]*24 for _ in range(24)]
    for r in range(3):
        for c in range(3):
            ch=chars[r*3+c]
            g=charset[ch*8:(ch+1)*8]
            for gy in range(8):
                row=g[gy]
                for gx in range(8):
                    if (row>>(7-gx))&1: bm[r*8+gy][c*8+gx]=1
    return bm

def analyze(bm):
    # rail pixels near each edge (middle 16 px of edge, within 3px of edge)
    def band(edge):
        if edge=='N': cells=[(y,x) for y in range(0,3) for x in range(4,20)]
        if edge=='S': cells=[(y,x) for y in range(21,24) for x in range(4,20)]
        if edge=='W': cells=[(y,x) for y in range(4,20) for x in range(0,3)]
        if edge=='E': cells=[(y,x) for y in range(4,20) for x in range(21,24)]
        return sum(bm[y][x] for y,x in cells)
    n=[band(e) for e in 'NESW']
    conns=[e for e,v,c in zip('NESW',n,'NESW') if v>=6]
    fill=sum(sum(row) for row in bm)
    return conns, n, fill

pieces={}
for pid in sorted(sig):
    chars=sig[pid].most_common(1)[0][0]
    bm=bitmap(chars)
    conns,n,fill=analyze(bm)
    pieces[pid]={'chars':[list(c) for c in [chars]], 'use':tot[pid],
                 'consistency':round(sig[pid].most_common(1)[0][1]/tot[pid],2),
                 'edges':''.join(conns), 'bands':n, 'fill':fill}
json.dump(pieces, open('/home/user/LOCOMOTION/tools/pieces_raw.json','w'))
# summary by edge pattern
byep=defaultdict(list)
for pid,p in pieces.items():
    if p['use']>=10: byep[p['edges']].append(pid)
print("edge patterns (usage>=10):")
for ep,ids in sorted(byep.items(), key=lambda kv:-len(kv[1])):
    print(f"  '{ep}': {len(ids)} pieces e.g. {['$%02X'%i for i in ids[:8]]}")

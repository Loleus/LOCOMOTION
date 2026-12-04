import json
from collections import defaultdict, Counter, deque
d36=json.load(open('/home/user/LOCOMOTION/tools/levels36.json'))
state=open('/home/user/LOCOMOTION/tools/level_state.bin','rb').read()
charset=state[0x1800:0x1800+2048]
sig=defaultdict(Counter)
tpl=[0x34,0x35,0x36,0x41,0x42,0x43,0x37,0x38,0x39,0x44,0x45,0x46,0x3A,0x3B,0x3C,0x47,0x48,0x49,0x3D,0x3E,0x3F,0x4A,0x4B,0x4C]
for k,lv in sorted(d36.items()):
    scr=bytes.fromhex(lv['screen'])
    blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off=(lv['level']-1)*80
    for cy in range(8):
        for cx in range(13):
            if cx==12: continue
            pid=grid_pid = blob[off+cy*10+cx] if cx<10 else tpl[cy*3+(cx-10)]
            chars=tuple(scr[(1+3*cy+ry)*40+2+3*cx+rx] for ry in range(3) for rx in range(3))
            sig[pid][chars]+=1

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

# per piece: horizontal rails (y, x0,x1), vertical rails (x, y0,y1) using runs>=10
def rails(bm):
    hr=[]
    for y in range(24):
        x=0
        while x<24:
            if bm[y][x]:
                x0=x
                while x<24 and bm[y][x]: x+=1
                if x-x0>=10: hr.append((y,x0,x-1))
            else: x+=1
    vr=[]
    for x in range(24):
        y=0
        while y<24:
            if bm[y][x]:
                y0=y
                while y<24 and bm[y][x]: y+=1
                if y-y0>=10: vr.append((x,y0,y-1))
            else: y+=1
    return hr,vr

pieces={}
for pid in sorted(sig):
    chars=sig[pid].most_common(1)[0][0]
    bm=bitmap(chars)
    hr,vr=rails(bm)
    # edge crossing points
    pts=[]
    for y,x0,x1 in hr:
        if x0<=0: pts.append(('W',y))
        if x1>=23: pts.append(('E',y))
    for x,y0,y1 in vr:
        if y0<=0: pts.append(('N',x))
        if y1>=23: pts.append(('S',x))
    pieces[pid]={'hr':hr,'vr':vr,'pts':pts,'use':sum(sig[pid].values())}
json.dump({('%02X'%k if isinstance(k,int) else k):v for k,v in pieces.items()}, open('/home/user/LOCOMOTION/tools/pieces_rails.json','w'))

byc=Counter()
for pid,p in pieces.items():
    if p['use']>=10: byc[tuple(sorted(e for e,_ in p['pts']))]+=1
print("piece edge-connection classes (use>=10):")
for k,n in byc.most_common():
    ex=[('$%02X'%pid) for pid,p in pieces.items() if p['use']>=10 and tuple(sorted(e for e,_ in p['pts']))==k][:6]
    print("  ", k, "x%d"%n, ex)

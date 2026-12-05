"""make_levels14.py — semantic board graphs, final v2.
Piece class = deduped edge letters (pieces_rails.json). Uniform graph build:
links across boundaries where both sides expose matching ports; each side
extends to its piece anchor (node center / corner / through-piece).
  {EW}/{NS} straight, {ENSW} crossing (straight-through both axes),
  corner (2 adjacent), switch (3), stub (1), {} empty.
"""
import json
from collections import defaultdict, Counter

d36 = json.load(open('tools/levels36.json'))
pr = json.load(open('tools/pieces_rails.json'))
OPP = {'N':'S','S':'N','E':'W','W':'E'}

def piece_ports(pid):
    p = pr.get("%02X" % pid)
    if not p: return set()
    return set(e for e, _ in p['pts'])

def port_abs(cx, cy, d):
    return {'N':(cx*24+12, cy*24), 'S':(cx*24+12, cy*24+24),
            'W':(cx*24, cy*24+12), 'E':(cx*24+24, cy*24+12)}[d]

def neighbor(cx, cy, d):
    return (cx+1,cy) if d=='E' else (cx-1,cy) if d=='W' else (cx,cy-1) if d=='N' else (cx,cy+1)

boards = []
for k, lv in sorted(d36.items(), key=lambda kv:(kv[0][0], int(kv[0][1]))):
    blob = open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off = (lv['level']-1)*80
    grid = [[blob[off+cy*10+cx] for cx in range(10)] for cy in range(8)]
    P = {(cx,cy): piece_ports(grid[cy][cx]) for cy in range(8) for cx in range(10)}
    def center(cx,cy): return (cx*24+12.0, cy*24+12.0)
    nodes = {(cx,cy) for (cx,cy),s in P.items()
             if s and (len(s)==1 or (len(s)==2 and s not in ({'E','W'},{'N','S'})) or len(s)==3)}
    def anchor(ccx, ccy, curd):
        """enter piece (ccx,ccy) through port `curd`; walk through-pieces to anchor.
        Straight/crossing pieces: exit via the OPPOSITE port. Corner/switch/stub
        pieces are anchors (their center). Loops guarded by visited set."""
        pts = []
        seen = set()
        for _ in range(24):
            cs = P[(ccx,ccy)]
            if (ccx,ccy) in nodes or len(cs)==1 or (len(cs)==2 and cs not in ({'E','W'},{'N','S'})):
                return center(ccx,ccy), pts
            key=(ccx,ccy,curd)
            if key in seen: return None, pts
            seen.add(key)
            nd = OPP[curd] if OPP[curd] in cs else None
            if nd is None: return None, pts
            pts.append(port_abs(ccx,ccy,nd))
            n2 = neighbor(ccx,ccy,nd)
            if not (0 <= n2[0] < 10 and 0 <= n2[1] < 8): return None, pts
            ccx, ccy, curd = n2[0], n2[1], OPP[nd]
        return None, pts
    edges = []
    for (cx,cy), s in P.items():
        for d in ('E','S'):
            if d not in s: continue
            ncx, ncy = neighbor(cx,cy,d)
            if not (0 <= ncx < 10 and 0 <= ncy < 8): continue
            od = OPP[d]
            if od not in P[(ncx,ncy)]: continue
            a = port_abs(cx,cy,d)
            b = port_abs(ncx,ncy,od)
            # anchor A: from piece (cx,cy) exit via d
            ra = anchor(cx,cy,OPP[d])
            rb = anchor(ncx,ncy,d)
            if not ra or not rb or ra[0] is None or rb[0] is None: continue
            (ax,ay), _ = ra
            (bx,by), _ = rb
            edges.append([ax,ay, a[0],a[1], b[0],b[1], bx,by])
    def ekey(e):
        key=list(zip(e[0::2],e[1::2]))
        if key[0] > key[-1]: key=key[::-1]
        return tuple((round(x,1),round(y,1)) for x,y in key)
    seen=set(); e2=[]
    for e in edges:
        kk=ekey(e)
        if kk in seen or len(kk)<2: continue
        seen.add(kk); e2.append([round(v/8.0,3) for v in e])
    edges=e2
    deg=Counter()
    for e in edges:
        deg[(e[0],e[1])]+=1; deg[(e[-2],e[-1])]+=1
    junctions=[]; crossings=[]; deadends=[]
    for (cx,cy), s in P.items():
        c=center(cx,cy); kk=(round(c[0]/8.0,3), round(c[1]/8.0,3))
        n=deg.get(kk,0)
        if len(s)==3 and n>=2: junctions.append([kk[0],kk[1]])
        elif s=={'N','S','E','W'} and n>=3: crossings.append([kk[0],kk[1]])
        elif len(s) in (1,2,3) and n==1: deadends.append([kk[0],kk[1]])
    cands = sorted({(round(center(cx,cy)[0]/8.0,3), round(center(cx,cy)[1]/8.0,3)) for (cx,cy) in nodes})
    stt=[]
    if cands:
        def mdist(a,B): return min(abs(a[0]-b[0])+abs(a[1]-b[1]) for b in B)
        sel=[cands[(sum(ord(ch) for ch in k)*31)%len(cands)]]
        while len(sel)<min(8,len(cands)):
            far=max(cands, key=lambda c:(mdist(c,sel),-c[0],-c[1]))
            if mdist(far,sel)==0: break
            sel.append(far)
        stt=[[a,b] for a,b in sel]
    boards.append({'name':k,'W':30,'H':24,'edges':edges,'junctions':junctions,
                   'crossings':crossings,'deadends':deadends,'stations':stt})
    print(f"{k}: edges={len(edges)} junc={len(junctions)} cross={len(crossings)} dead={len(deadends)} st={len(stt)}")

json.dump(boards, open('tools/boards36.json','w'), separators=(',',':'))
print("saved tools/boards36.json")

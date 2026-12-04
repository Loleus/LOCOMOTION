import json
from collections import Counter, deque

state = open('tools/level_state.bin','rb').read()
charset = state[0x1800:0x1800+2048]
boards = json.load(open('tools/boards.json'))

ROW0, ROW1, COLS = 0, 24, 40

DENYLIST = {0x25, 0x91, 0x9F, 0xAA, 0x95, 0xB0, 0x38, 0x2C, 0x2B}

def glyph(ch): return charset[ch*8:(ch+1)*8]

def col_run(g, c):
    return sum(1 for r in range(8) if (g[r] >> (7-c)) & 1)

def row_run(g, r):
    return bin(g[r]).count('1')

def classify(ch):
    """returns (railish, Hlines{row:width}, Vlines{col:width})"""
    g = glyph(ch)
    H = {r: row_run(g,r) for r in (0,7)}
    V = {c: col_run(g,c) for c in (0,7)}
    fullH = {r for r in (0,7) if H[r] >= 7}
    fullV = {c for c in (0,7) if V[c] >= 7}
    maxrun = max([H[0], H[7]] + [V[0], V[7]] + [col_run(g,c) for c in range(1,7)] + [row_run(g,r) for r in range(1,7)])
    railish = (fullH or fullV or (maxrun >= 5)) and ch not in DENYLIST and ch != 0x00
    if ch == 0x00:
        # background frame tile: rows 0 and 7 full — treat as H-rail (it draws track!)
        railish = True
        fullH = {0, 7}
    return railish, fullH, fullV

def ports(ch):
    """boundary pixel masks: T,B as col-sets; L,R as row-sets"""
    g = glyph(ch)
    T = {c for c in range(8) if (g[0] >> (7-c)) & 1}
    B = {c for c in range(8) if (g[7] >> (7-c)) & 1}
    L = {r for r in range(8) if g[r] & 0x80}
    R = {r for r in range(8) if g[r] & 1}
    return T, B, L, R

out = []
for name, d in sorted(boards.items()):
    scr = bytes.fromhex(d['screen'])
    cls = {}
    for ty in range(ROW0, ROW1+1):
        for tx in range(COLS):
            ch = scr[ty*40+tx]
            cls[(tx,ty)] = classify(ch)

    tadj = {}
    def add(a,b):
        tadj.setdefault(a,set()).add(b); tadj.setdefault(b,set()).add(a)

    for ty in range(ROW0, ROW1+1):
        for tx in range(COLS):
            rail, fH, fV = cls[(tx,ty)]
            if not rail: continue
            ch = scr[ty*40+tx]
            T,B,L,R = ports(ch)
            # right neighbor
            if tx+1 < COLS:
                ch2 = scr[ty*40+tx+1]
                rail2, fH2, fV2 = cls[(tx+1,ty)]
                if rail2:
                    T2,B2,L2,R2 = ports(ch2)
                    common = R & L2
                    # require the shared pixels to be part of a horizontal line in at least one tile
                    strong = bool(common & (fH | fH2))
                    weak = len(common) >= 2
                    if strong or weak:
                        add((tx,ty),(tx+1,ty))
            # down neighbor
            if ty+1 <= ROW1:
                ch2 = scr[(ty+1)*40+tx]
                rail2, fH2, fV2 = cls[(tx,ty+1)]
                if rail2:
                    T2,B2,L2,R2 = ports(ch2)
                    common = B & T2
                    strong = bool(common & (fV | fV2))
                    weak = len(common) >= 2
                    if strong or weak:
                        add((tx,ty),(tx,ty+1))

    # largest component
    seen=set(); comps=[]
    for v in tadj:
        if v in seen: continue
        comp=[]; st=[v]; seen.add(v)
        while st:
            p=st.pop(); comp.append(p)
            for nb in tadj[p]:
                if nb not in seen: seen.add(nb); st.append(nb)
        comps.append(comp)
    comps.sort(key=len, reverse=True)
    mainset = set(comps[0]) if comps else set()
    tadj = {v: {n for n in ns if n in mainset} for v, ns in tadj.items() if v in mainset}
    deg = {v: len(n) for v,n in tadj.items()}

    # polylines
    nodes = {v for v,dgr in deg.items() if dgr != 2}
    visited=set(); edges_pl=[]
    for n in sorted(nodes):
        for nb in sorted(tadj.get(n,())):
            if (min(n,nb),max(n,nb)) in visited: continue
            visited.add((min(n,nb),max(n,nb)))
            chain=[n,nb]; prev,cur=n,nb; guard=0
            while cur not in nodes and guard<600:
                guard+=1
                nxts=[x for x in tadj[cur] if x!=prev]
                if len(nxts)!=1: break
                prev,cur=cur,nxts[0]
                visited.add((min(prev,cur),max(prev,cur)))
                chain.append(cur)
            pts=[]
            for t in chain: pts.extend([t[0]+0.5, t[1]+0.5])
            edges_pl.append(pts)

    junctions = sorted(v for v,dgr in deg.items() if dgr==3)
    crossings = sorted(v for v,dgr in deg.items() if dgr>=4)
    deadends  = sorted(v for v,dgr in deg.items() if dgr==1)

    # stations: farthest-point sampling on graph, prefer deadends/junctions
    cand = deadends + junctions + crossings + sorted(v for v in deg if deg[v]==2)
    seed = 1234567 + sum(ord(c) for c in name)
    stations=[]
    if cand:
        first = cand[seed % len(cand)]
        stations=[first]
        while len(stations) < 8 and len(stations) < len(cand):
            dist={}; q=deque()
            for s in stations: dist[s]=0; q.append(s)
            while q:
                p=q.popleft()
                for nb in tadj.get(p,()):
                    if nb not in dist: dist[nb]=dist[p]+1; q.append(nb)
            reach=[v for v in cand if v in dist]
            if not reach: break
            far=max(reach, key=lambda v:(dist[v], -v[0], -v[1]))
            stations.append(far)

    hist=Counter(deg.values())
    print(f"{name}: tiles={len(tadj)} d1={hist.get(1,0)} d2={hist.get(2,0)} d3={hist.get(3,0)} d4+={sum(c for k,c in hist.items() if k>=4)} edges={len(edges_pl)} st={len(stations)}")
    out.append({'name':name,'W':COLS,'H':ROW1-ROW0+1,
        'edges':edges_pl,
        'junctions':[list(v) for v in junctions],
        'crossings':[list(v) for v in crossings],
        'deadends':[list(v) for v in deadends],
        'stations':[[v[0],v[1]] for v in stations]})

json.dump(out, open('game/src/data/levels.json','w'), separators=(',',':'))
print('saved v6')

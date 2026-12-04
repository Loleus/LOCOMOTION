import json
from collections import Counter, deque

state = open('tools/level_state.bin','rb').read()
charset = state[0x1800:0x1800+2048]
boards = json.load(open('tools/boards.json'))

ROW0, ROW1, COLS = 0, 24, 40
W, H = COLS*8, (ROW1-ROW0+1)*8

# text / decor glyphs to EXCLUDE from bitmap entirely (letters, flags, windows, clouds)
DENY = {0x25, 0x91, 0x9F, 0xAA, 0x95, 0xB0, 0x38, 0x2C, 0x59, 0x5C, 0xCE, 0xBF, 0xC5, 0x5F, 0x03, 0x06, 0x0C, 0x87, 0xB9, 0xBC}

def build_bitmap(scr):
    bmp = bytearray(W*H)
    for ty in range(ROW0, ROW1+1):
        for tx in range(COLS):
            ch = scr[ty*40+tx]
            if ch in DENY: continue
            g = charset[ch*8:(ch+1)*8]
            base = ((ty-ROW0)*8)*W + tx*8
            for r in range(8):
                row = g[r]
                if not row: continue
                off = base + r*W
                for c in range(8):
                    if (row >> (7-c)) & 1:
                        bmp[off+c] = 1
    return bmp

def run_pixels(bmp):
    rail = bytearray(W*H)
    for y in range(H):
        x = 0; base = y*W
        while x < W:
            if bmp[base+x]:
                x0 = x
                while x < W and bmp[base+x]: x += 1
                if x-x0 >= 9:
                    for xx in range(x0, x): rail[base+xx] = 1
            else: x += 1
    for x in range(W):
        y = 0
        while y < H:
            if bmp[y*W+x]:
                y0 = y
                while y < H and bmp[y*W+x]: y += 1
                if y-y0 >= 9:
                    for yy in range(y0, y): rail[yy*W+x] = 1
            else: y += 1
    return rail

def largest_component(rail):
    seen = bytearray(W*H); best = []
    for i in range(W*H):
        if rail[i] and not seen[i]:
            comp = []; st = [i]; seen[i] = 1
            while st:
                p = st.pop(); comp.append(p)
                x, y = p % W, p // W
                for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                    nx, ny = x+dx, y+dy
                    if 0 <= nx < W and 0 <= ny < H:
                        q = ny*W+nx
                        if rail[q] and not seen[q]:
                            seen[q] = 1; st.append(q)
            if len(comp) > len(best): best = comp
    return set(best)

def in_hrun(bmp, p):
    x, y = p % W, p // W; base = y*W
    x0 = x
    while x0 > 0 and bmp[base+x0-1]: x0 -= 1
    x1 = x
    while x1 < W-1 and bmp[base+x1+1]: x1 += 1
    return x1-x0+1 >= 9

def in_vrun(bmp, p):
    x, y = p % W, p // W
    y0 = y
    while y0 > 0 and bmp[(y0-1)*W+x]: y0 -= 1
    y1 = y
    while y1 < H-1 and bmp[(y1+1)*W+x]: y1 += 1
    return y1-y0+1 >= 9

out = []
for name, d in sorted(boards.items()):
    scr = bytes.fromhex(d['screen'])
    bmp = build_bitmap(scr)
    rail = run_pixels(bmp)
    main = largest_component(rail)

    tiledges = set()
    for p in main:
        x, y = p % W, p // W
        tx, ty = x//8, y//8 + ROW0
        if x+1 < W:
            q = y*W + x+1
            if q in main and (x+1)//8 != tx:
                if in_hrun(bmp,p) and in_hrun(bmp,q):
                    a=(tx,ty); b=((x+1)//8, y//8 + ROW0)
                    tiledges.add((a,b) if a<b else (b,a))
        if y+1 < H:
            q = (y+1)*W + x
            if q in main and (y+1)//8 + ROW0 != ty:
                if in_vrun(bmp,p) and in_vrun(bmp,q):
                    a=(tx,ty); b=(x//8, (y+1)//8 + ROW0)
                    tiledges.add((a,b) if a<b else (b,a))

    tadj = {}
    for a,b in tiledges:
        tadj.setdefault(a,set()).add(b)
        tadj.setdefault(b,set()).add(a)
    deg = {v: len(n) for v,n in tadj.items()}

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
print('saved v7')

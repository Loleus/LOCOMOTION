import json
from collections import Counter, deque

state = open('tools/level_state.bin','rb').read()
charset = state[0x1800:0x1800+2048]
boards = json.load(open('tools/boards.json'))

ROW0, ROW1, COLS = 0, 24, 40
W, H = COLS*8, (ROW1-ROW0+1)*8

def build_bitmap(scr):
    bmp = bytearray(W*H)
    for ty in range(ROW0, ROW1+1):
        for tx in range(COLS):
            ch = scr[ty*40+tx]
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

    # --- polyline edges between nodes (deg != 2) through deg-2 chains ---
    nodes = {v for v,dgr in deg.items() if dgr != 2}
    visited = set()
    edges_pl = []
    for n in nodes:
        for nb in tadj[n]:
            if (n, nb) in visited or (nb, n) in visited: continue
            chain = [n, nb]
            visited.add((n, nb) if n < nb else (nb, n))
            prev, cur = n, nb
            guard = 0
            while cur not in nodes and guard < 500:
                guard += 1
                nxts = [x for x in tadj[cur] if x != prev]
                if len(nxts) != 1: break
                prev, cur = cur, nxts[0]
                visited.add((prev, cur) if prev < cur else (cur, prev))
                chain.append(cur)
            pts = []
            for t in chain:
                pts.append(t[0]+0.5)
                pts.append(t[1]+0.5)
            edges_pl.append(pts)

    junctions = sorted(v for v,dgr in deg.items() if dgr==3)
    crossings = sorted(v for v,dgr in deg.items() if dgr>=4)
    deadends  = sorted(v for v,dgr in deg.items() if dgr==1)

    # --- stations: 8 spread rail tiles (farthest point sampling, deterministic) ---
    # prefer dead-ends and junctions (authentic feel: depots at track ends/switches)
    cand = deadends + junctions + crossings + [v for v in deg if deg[v]==2]
    cand = [v for v in cand if v in tadj]
    seed = 1234567 + sum(ord(c) for c in name)
    stations = []
    if cand:
        first = cand[(seed) % len(cand)]
        stations = [first]
        dist = {v: abs(v[0]-first[0])+abs(v[1]-first[1]) for v in cand}
        while len(stations) < 8 and len(stations) < len(cand):
            # BFS distances from all stations
            dist = {}
            q = deque()
            for s in stations:
                dist[s] = 0; q.append(s)
            while q:
                p = q.popleft()
                for nb in tadj.get(p,()):
                    if nb not in dist:
                        dist[nb] = dist[p]+1; q.append(nb)
            far = max((v for v in cand if v in dist), key=lambda v: (dist[v], -v[0], -v[1]))
            stations.append(far)

    hist = Counter(deg.values())
    print(f"{name}: tiles={len(tadj)} d1={hist.get(1,0)} d2={hist.get(2,0)} d3={hist.get(3,0)} d4+={sum(c for k,c in hist.items() if k>=4)} edges={len(edges_pl)} st={len(stations)}")
    out.append({'name':name,'W':COLS,'H':ROW1-ROW0+1,
        'edges':edges_pl,
        'junctions':[list(v) for v in junctions],
        'crossings':[list(v) for v in crossings],
        'deadends':[list(v) for v in deadends],
        'stations':[[v[0], v[1]] for v in stations]})

json.dump(out, open('game/src/data/levels.json','w'), separators=(',',':'))
print('saved game/src/data/levels.json (v5 polyline)')

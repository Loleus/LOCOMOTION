import json
from collections import Counter, deque

state = open('tools/level_state.bin','rb').read()
charset = state[0x1800:0x1800+2048]
boards = json.load(open('tools/levels36.json'))

ROW0, ROW1, COLS = 0, 24, 40
W, H = COLS*8, (ROW1-ROW0+1)*8
DENY = {0x25, 0x2B}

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
                    if (row >> (7-c)) & 1: bmp[off+c] = 1
    return bmp

def find_runs(bmp):
    """all horizontal and vertical maximal runs >= MIN px"""
    MIN = 9
    hruns = []   # (y, x0, x1)
    for y in range(H):
        x = 0; base = y*W
        while x < W:
            if bmp[base+x]:
                x0 = x
                while x < W and bmp[base+x]: x += 1
                if x-x0 >= MIN: hruns.append((y, x0, x-1))
            else: x += 1
    vruns = []   # (x, y0, y1)
    for x in range(W):
        y = 0
        while y < H:
            if bmp[y*W+x]:
                y0 = y
                while y < H and bmp[y*W+x]: y += 1
                if y-y0 >= MIN: vruns.append((x, y0, y-1))
            else: y += 1
    return hruns, vruns

def merge_runs(runs, is_h):
    """merge parallel runs (gap <= 3 px along the thin axis, overlap along long axis)"""
    runs = sorted(runs)
    used = [False]*len(runs)
    groups = []
    for i, r in enumerate(runs):
        if used[i]: continue
        grp = [r]; used[i] = True
        changed = True
        while changed:
            changed = False
            for j, s in enumerate(runs):
                if used[j]: continue
                for g in grp:
                    if is_h:
                        # r = (y, x0, x1): thin axis y, long axis x
                        if abs(s[0]-g[0]) <= 3 and not (s[2] < g[1]-2 or s[1] > g[2]+2):
                            grp.append(s); used[j] = True; changed = True; break
                    else:
                        if abs(s[0]-g[0]) <= 3 and not (s[2] < g[1]-2 or s[1] > g[2]+2):
                            grp.append(s); used[j] = True; changed = True; break
        groups.append(grp)
    merged = []
    for grp in groups:
        if is_h:
            y = sum(g[0] for g in grp)/len(grp)
            x0 = min(g[1] for g in grp); x1 = max(g[2] for g in grp)
            merged.append((y, x0, x1))
        else:
            x = sum(g[0] for g in grp)/len(grp)
            y0 = min(g[1] for g in grp); y1 = max(g[2] for g in grp)
            merged.append((x, y0, y1))
    return merged

def build_track_graph(hrails, vrails):
    """nodes = H×V intersections + run endpoints; edges along runs"""
    nodes = {}
    def node(x, y):
        k = (round(x), round(y))
        if k not in nodes: nodes[k] = {'x': x, 'y': y, 'adj': set()}
        return nodes[k]
    for hy, hx0, hx1 in hrails:
        crossings = []
        for vx, vy0, vy1 in vrails:
            if hx0-1 <= vx <= hx1+1 and vy0-1 <= hy <= vy1+1:
                crossings.append(vx)
        crossings.sort()
        pts = [hx0] + crossings + [hx1]
        prev = None
        for px in pts:
            n = node(px, hy)
            if prev is not None and n is not prev:
                n['adj'].add(id(prev)); prev['adj'].add(id(n))
            prev = n
    for vx, vy0, vy1 in vrails:
        crossings = []
        for hy, hx0, hx1 in hrails:
            if vy0-1 <= hy <= vy1+1 and hx0-1 <= vx <= hx1+1:
                crossings.append(hy)
        crossings.sort()
        pts = [vy0] + crossings + [vy1]
        prev = None
        for py in pts:
            n = node(vx, py)
            if prev is not None and n is not prev:
                n['adj'].add(id(prev)); prev['adj'].add(id(n))
            prev = n
    # endpoint chaining: connect nearby endpoints of different runs (curves)
    ends = []
    for hy, hx0, hx1 in hrails:
        ends.append(((hx0, hy), (hx1, hy)))
    for vx, vy0, vy1 in vrails:
        ends.append(((vx, vy0), (vx, vy1)))
    seen = set()
    for i, (a1, a2) in enumerate(ends):
        for j, (b1, b2) in enumerate(ends):
            if j <= i: continue
            for p in (a1, a2):
                for q in (b1, b2):
                    if abs(p[0]-q[0]) <= 3 and abs(p[1]-q[1]) <= 3 and (p[0] != q[0] or p[1] != q[1]):
                        na = node(*p); nb = node(*q)
                        if id(na) not in nb['adj']:
                            na['adj'].add(id(nb)); nb['adj'].add(id(na))
    return nodes

out = []
for name, d in sorted(boards.items(), key=lambda kv: (kv[0][0], int(kv[0][1]))):
    scr = bytes.fromhex(d['screen'])
    bmp = build_bitmap(scr)
    hruns, vruns = find_runs(bmp)
    hrails = merge_runs(hruns, True)
    vrails = merge_runs(vruns, False)
    nodes = build_track_graph(hrails, vrails)

    # adjacency by object identity -> keyed
    nlist = list(nodes.values())
    idmap = {id(n): i for i, n in enumerate(nlist)}
    adj = [set() for _ in nlist]
    for i, n in enumerate(nlist):
        for jid in n['adj']:
            adj[i].add(idmap[jid])
    deg = [len(a) for a in adj]

    # keep largest component
    seen = set(); comps = []
    for i in range(len(nlist)):
        if i in seen: continue
        comp = [i]; st=[i]; seen.add(i)
        while st:
            p = st.pop()
            for nb in adj[p]:
                if nb not in seen: seen.add(nb); st.append(nb); comp.append(nb)
        comps.append(comp)
    comps.sort(key=len, reverse=True)
    main = set(comps[0])

    junctions = sorted(i for i in main if deg[i]==3)
    crossings = sorted(i for i in main if deg[i]>=4)
    deadends  = sorted(i for i in main if deg[i]==1)

    # polylines between nodes (deg != 2)
    nodeset = {i for i in main if deg[i] != 2}
    visited=set(); edges_pl=[]
    for n0 in sorted(nodeset):
        for nb in sorted(adj[n0]):
            e = (min(n0,nb), max(n0,nb))
            if e in visited: continue
            visited.add(e)
            chain=[n0, nb]; prev, cur = n0, nb; guard=0
            while cur not in nodeset and guard < 600:
                guard += 1
                nxts = [x for x in adj[cur] if x != prev]
                if len(nxts) != 1: break
                prev, cur = cur, nxts[0]
                e2 = (min(prev,cur), max(prev,cur))
                if e2 in visited: break
                visited.add(e2)
                chain.append(cur)
            pts=[]
            for t in chain: pts.extend([nlist[t]['x']/8, nlist[t]['y']/8])
            edges_pl.append(pts)

    # stations: 8 farthest-apart graph points (tile coords)
    def tile_of(i): return (int(nlist[i]['x']//8), int(nlist[i]['y']//8))
    cand = sorted(main)
    seed = 1234567 + sum(ord(c) for c in name)
    stations=[]
    if cand:
        first = cand[seed % len(cand)]
        stations=[first]
        # BFS on graph
        def bfs_from(group):
            dist={}
            q=deque()
            for s in group: dist[s]=0; q.append(s)
            while q:
                p=q.popleft()
                for nb in adj[p]:
                    if nb not in dist: dist[nb]=dist[p]+1; q.append(nb)
            return dist
        while len(stations) < 8 and len(stations) < len(cand):
            dist = bfs_from(stations)
            reach = [v for v in cand if v in dist]
            if not reach: break
            far = max(reach, key=lambda v:(dist[v], -nlist[v]['x'], -nlist[v]['y']))
            stations.append(far)
    st_tiles = [[round(nlist[s]['x']/8,3), round(nlist[s]['y']/8,3)] for s in stations]
    # dedupe tiles
    seen_t=set(); stt=[]
    for t in st_tiles:
        tt=(t[0],t[1])
        if tt in seen_t: continue
        seen_t.add(tt); stt.append([tt[0],tt[1]])

    print(f"{name}: rails H={len(hrails)} V={len(vrails)} nodes={len(main)} d1={len(deadends)} d3={len(junctions)} d4+={len(crossings)} edges={len(edges_pl)} st={len(stt)}")
    out.append({'name':name,'W':COLS,'H':ROW1-ROW0+1,
        'edges':[[round(p,3) for p in pts] for pts in edges_pl],
        'junctions':[[round(nlist[i]['x']/8,3), round(nlist[i]['y']/8,3)] for i in junctions],
        'crossings':[[round(nlist[i]['x']/8,3), round(nlist[i]['y']/8,3)] for i in crossings],
        'deadends':[[round(nlist[i]['x']/8,3), round(nlist[i]['y']/8,3)] for i in deadends],
        'stations':stt})

json.dump(out, open('game/src/data/levels.json','w'), separators=(',',':'))
print('saved v10: %d levels' % len(out))

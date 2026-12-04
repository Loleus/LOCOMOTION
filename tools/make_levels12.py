"""make_levels12.py — semantic board graphs from the original piece grid.
Piece semantics come from edge-connection classes (charset-independent):
  letters deduped: {E,W}=H straight, {N,S}=V straight, 2 adjacent letters=corner,
  3 letters=switch (junction), 4 letters=crossing, 1 letter=stub, {}=empty/decor.
Graph: ports on piece boundaries (double rails are visual only), nodes at piece
centers for corners/switches/stubs; straights pass through.
"""
import json
from collections import defaultdict, Counter, deque

d36 = json.load(open('tools/levels36.json'))
pr = json.load(open('tools/pieces_rails.json'))
TPL = [0x34,0x35,0x36, 0x41,0x42,0x43, 0x37,0x38,0x39, 0x44,0x45,0x46,
       0x3A,0x3B,0x3C, 0x47,0x48,0x49, 0x3D,0x3E,0x3F, 0x4A,0x4B,0x4C]

def piece_class(pid):
    p = pr.get("%02X" % pid)
    if p is None: return None
    letters = set(e for e, _ in p['pts'])
    return tuple(sorted(letters))

CLS_H = ('E','W'); CLS_V = ('N','S'); CLS_CROSS = ('E','N','S','W')
CORNERS = {('E','N'),('E','S'),('N','W'),('S','W')}

def port_point(cx, cy, side):
    x0, y0 = cx*24, cy*24
    if side == 'E': return (x0+24, y0+12)
    if side == 'W': return (x0,    y0+12)
    if side == 'N': return (x0+12, y0)
    if side == 'S': return (x0+12, y0+24)
    raise ValueError(side)

boards = []
for k, lv in sorted(d36.items(), key=lambda kv: (kv[0][0], int(kv[0][1]))):
    blob = open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off = (lv['level']-1)*80
    grid = [[blob[off+cy*10+cx] for cx in range(10)] for cy in range(8)]
    vmap = {}
    def V(px, py):
        key = (int(px), int(py))
        if key not in vmap:
            vmap[key] = {'x': px, 'y': py, 'adj': set()}
        return vmap[key]
    def link(a, b):
        if a is b: return
        ka = (a['x'], a['y']); kb = (b['x'], b['y'])
        if kb in a['adj']: return
        a['adj'].add(kb); b['adj'].add(ka)
    stats = Counter()
    for cy in range(8):
        for cx in range(10):
            pid = grid[cy][cx]
            cls = piece_class(pid)
            if cls is None or cls == ():
                stats['empty'] += 1; continue
            center = (cx*24+12, cy*24+12)
            if cls == CLS_H:
                link(V(*port_point(cx,cy,'W')), V(*port_point(cx,cy,'E'))); stats['H'] += 1
            elif cls == CLS_V:
                link(V(*port_point(cx,cy,'N')), V(*port_point(cx,cy,'S'))); stats['V'] += 1
            elif cls == CLS_CROSS:
                link(V(*port_point(cx,cy,'W')), V(*port_point(cx,cy,'E')))
                link(V(*port_point(cx,cy,'N')), V(*port_point(cx,cy,'S'))); stats['cross'] += 1
            elif cls in CORNERS:
                c = V(*center)
                for s in cls: link(c, V(*port_point(cx,cy,s)))
                stats['corner:'+''.join(cls)] += 1
            elif len(cls) == 3:
                c = V(*center)
                for s in cls: link(c, V(*port_point(cx,cy,s)))
                stats['switch'] += 1
            elif len(cls) == 1:
                c = V(*center)
                link(c, V(*port_point(cx,cy,cls[0]))); stats['stub'] += 1
            else:
                stats['unknown'] += 1
    nlist = list(vmap.values())
    kmap = {(n['x'], n['y']): i for i, n in enumerate(nlist)}
    adj = [set() for _ in nlist]
    for i, n in enumerate(nlist):
        for kk in n['adj']: adj[i].add(kmap[kk])
    seen = set(); comps = []
    for i in range(len(nlist)):
        if i in seen: continue
        comp = [i]; st = [i]; seen.add(i)
        while st:
            p = st.pop()
            for nb in adj[p]:
                if nb not in seen:
                    seen.add(nb); st.append(nb); comp.append(nb)
        comps.append(comp)
    comps.sort(key=len, reverse=True)
    main = set(comps[0]) if comps else set()
    deg = [len(a) for a in adj]
    junctions = [i for i in main if deg[i] == 3]
    deadends  = [i for i in main if deg[i] == 1]
    nodeset = {i for i in main if deg[i] != 2}
    visited = set(); pl = []
    for n0 in sorted(nodeset):
        for nb in sorted(adj[n0]):
            e = (min(n0,nb), max(n0,nb))
            if e in visited: continue
            visited.add(e)
            chain = [n0, nb]; prev, cur = n0, nb; guard = 0
            while cur not in nodeset and guard < 200:
                guard += 1
                nxts = [x for x in adj[cur] if x != prev]
                if len(nxts) != 1: break
                prev, cur = cur, nxts[0]
                e2 = (min(prev,cur), max(prev,cur))
                if e2 in visited: break
                visited.add(e2)
                chain.append(cur)
            pts = []
            for t in chain: pts.extend([nlist[t]['x']/8.0, nlist[t]['y']/8.0])
            pl.append([round(p,3) for p in pts])
    def bfs(group):
        dist = {}; q = deque()
        for s in group: dist[s] = 0; q.append(s)
        while q:
            p = q.popleft()
            for nb in adj[p]:
                if nb not in dist: dist[nb] = dist[p]+1; q.append(nb)
        return dist
    cand = sorted(main)
    stations = []
    if cand:
        first = cand[(1234567+sum(ord(c) for c in k)) % len(cand)]
        stations = [first]
        while len(stations) < 8 and len(stations) < len(cand):
            dist = bfs(stations)
            reach = [v for v in cand if v in dist]
            if not reach: break
            far = max(reach, key=lambda v: (dist[v], -nlist[v]['x'], -nlist[v]['y']))
            stations.append(far)
    stt = []; seen_t = set()
    for s in stations:
        tt = (round(nlist[s]['x']/8.0,3), round(nlist[s]['y']/8.0,3))
        if tt in seen_t: continue
        seen_t.add(tt); stt.append([tt[0], tt[1]])
    boards.append({'name': k, 'W': 30, 'H': 24,
        'edges': pl,
        'junctions': [[round(nlist[i]['x']/8.0,3), round(nlist[i]['y']/8.0,3)] for i in junctions],
        'crossings': [],
        'deadends': [[round(nlist[i]['x']/8.0,3), round(nlist[i]['y']/8.0,3)] for i in deadends],
        'stations': stt})
    print(f"{k}: nodes={len(main)} junc={len(junctions)} dead={len(deadends)} edges={len(pl)} st={len(stt)} | {dict(stats)}")

json.dump(boards, open('tools/boards36.json','w'), separators=(',',':'))
print("saved tools/boards36.json (semantic v12)")

import json
from collections import Counter, deque

state = open('tools/level_state.bin','rb').read()
charset = state[0x1800:0x1800+2048]
boards = json.load(open('tools/boards.json'))
old = json.load(open('game/src/data/levels.json'))

def tile_lines(ch):
    g = charset[ch*8:(ch+1)*8]
    H0 = bin(g[0]).count('1') >= 7      # full top pixel row = horizontal rail
    H7 = bin(g[7]).count('1') >= 7      # full bottom pixel row = horizontal rail
    V0 = sum((g[r] >> 7) & 1 for r in range(8)) >= 7   # full left col = vertical rail
    V7 = sum(g[r] & 1 for r in range(8)) >= 7          # full right col = vertical rail
    return H0, H7, V0, V7

ROW0, ROW1 = 1, 22   # board tile rows (status bars excluded)
COLS = 40

out = []
for name, d in boards.items():
    scr = bytes.fromhex(d['screen'])
    L = [[tile_lines(scr[y*40+x]) for x in range(COLS)] for y in range(25)]

    edges = set()
    def add(a, b):
        edges.add((a, b) if a < b else (b, a))
    for y in range(ROW0, ROW1+1):
        for x in range(COLS):
            h0, h7, v0, v7 = L[y][x]
            if x+1 < COLS:
                h0b, h7b, _, _ = L[y][x+1]
                if (h0 and h0b) or (h7 and h7b):
                    add((x, y), (x+1, y))
            if y+1 <= ROW1:
                _, _, v0b, v7b = L[y+1][x]
                if (v0 and v0b) or (v7 and v7b):
                    add((x, y), (x, y+1))

    adj = {}
    for a, b in edges:
        adj.setdefault(a, set()).add(b)
        adj.setdefault(b, set()).add(a)

    # largest component
    seen, comps = set(), []
    for v in adj:
        if v in seen: continue
        comp, st = set(), [v]
        while st:
            p = st.pop()
            if p in comp: continue
            comp.add(p); st.extend(adj[p] - comp)
        seen |= comp; comps.append(comp)
    comps.sort(key=len, reverse=True)
    main = comps[0] if comps else set()
    edges = [(a, b) for a, b in edges if a in main and b in main]
    adj = {v: set() for v in main}
    for a, b in edges:
        adj[a].add(b); adj[b].add(a)

    deg = {v: len(n) for v, n in adj.items()}
    junctions = sorted(v for v, dgr in deg.items() if dgr == 3)
    crossings = sorted(v for v, dgr in deg.items() if dgr >= 4)

    # stations from v2 (tile coords: px = cellX*8+4)
    old_lvl = next(l for l in old if l['name'] == name)
    stations = []
    for px, py, _cnt in old_lvl['stations']:
        tx, ty = (px-4)//8, (py-4)//8
        stations.append([tx, ty])

    # snap stations to nearest rail tile in main comp (deg>=1)
    def snap(tx, ty):
        best, bd = None, 10**9
        for v in main:
            ddist = abs(v[0]-tx) + abs(v[1]-ty)
            if ddist < bd: bd, best = ddist, v
        return best, bd

    snapped = []
    for tx, ty in stations:
        v, dd = snap(tx, ty)
        snapped.append((v, dd))
    # dedupe same tile
    used = set()
    final_st = []
    for v, dd in snapped:
        if v in used:
            continue
        used.add(v)
        final_st.append(list(v))

    # BFS: all stations mutually reachable?
    ok = True
    if final_st:
        src = tuple(final_st[0])
        dist = {src: 0}
        q = deque([src])
        while q:
            p = q.popleft()
            for nb in adj.get(p, ()):
                if nb not in dist:
                    dist[nb] = dist[p]+1
                    q.append(nb)
        for s in final_st[1:]:
            if tuple(s) not in dist:
                ok = False
    hist = Counter(deg.values())
    print(f"{name}: edges={len(edges)} comp={len(main)}/{len(adj)} "
          f"deg1={hist.get(1,0)} deg2={hist.get(2,0)} deg3={hist.get(3,0)} deg4+={sum(c for d,c in hist.items() if d>=4)} "
          f"stations={len(final_st)} snapMax={max((dd for _,dd in snapped), default=0)} allReachable={ok}")
    out.append({
        'name': name, 'W': COLS, 'H': ROW1-ROW0+1,
        'edges': [list(a)+list(b) for a, b in sorted(edges)],
        'junctions': [list(v) for v in junctions],
        'crossings': [list(v) for v in crossings],
        'stations': final_st,
    })

json.dump(out, open('game/src/data/levels.json','w'), separators=(',',':'))
print('saved levels.json v3')

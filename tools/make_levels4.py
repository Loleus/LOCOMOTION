import json
from collections import Counter, deque

state = open('tools/level_state.bin','rb').read()
charset = state[0x1800:0x1800+2048]
boards = json.load(open('tools/boards.json'))
old = json.load(open('game/src/data/levels.json'))

def lines(ch):
    g = charset[ch*8:(ch+1)*8]
    H0 = bin(g[0]).count('1') >= 7
    H7 = bin(g[7]).count('1') >= 7
    V0 = sum((g[r] >> 7) & 1 for r in range(8)) >= 7
    V7 = sum(g[r] & 1 for r in range(8)) >= 7
    return H0, H7, V0, V7

LINE_CH = {}
for ch in range(256):
    H0,H7,V0,V7 = lines(ch)
    n = H0+H7+V0+V7
    if ch == 0x00: continue          # background box frame
    if n >= 3: LINE_CH[ch] = 'X'     # mixed hub (junction/corner/crossing footprint)
    elif n == 2:
        if H0 and H7: LINE_CH[ch] = 'H'
        elif V0 and V7: LINE_CH[ch] = 'V'
    elif n == 1:
        # stub tiles: full bottom/top rail + corner stubs (switch blades)
        if H7: LINE_CH[ch] = 'h'     # horizontal track, stubs up
        elif H0: LINE_CH[ch] = 'h'
        elif V0 or V7: LINE_CH[ch] = 'v'

ROW0, ROW1, COLS = 1, 22, 40

def connect(a, b, side):
    """a,b orientation classes; side = 'h' (horizontal neighbors) or 'v' (vertical)."""
    if a not in LINE_CH or b not in LINE_CH: return False
    a, b = LINE_CH[a], LINE_CH[b]
    H = {'H','h','X'}
    V = {'V','v','X'}
    if side == 'h': return a in H and b in H
    else: return a in V and b in V

out = []
for name, d in boards.items():
    scr = bytes.fromhex(d['screen'])
    adj = {}
    def add(a,b):
        adj.setdefault(a,set()).add(b); adj.setdefault(b,set()).add(a)
    for y in range(ROW0, ROW1+1):
        for x in range(COLS):
            c = scr[y*40+x]
            if c not in LINE_CH: continue
            if x+1 < COLS and connect(c, scr[y*40+x+1], 'h'): add((x,y),(x+1,y))
            if y+1 <= ROW1 and connect(c, scr[(y+1)*40+x], 'v'): add((x,y),(x,y+1))
    seen, comps = set(), []
    for v in adj:
        if v in seen: continue
        comp, st = set(), [v]
        while st:
            p = st.pop()
            if p in comp: continue
            comp.add(p); st.extend(adj[p]-comp)
        seen |= comp; comps.append(comp)
    comps.sort(key=len, reverse=True)
    main = comps[0] if comps else set()
    adj = {v: {n for n in ns if n in main} for v, ns in adj.items() if v in main}
    deg = {v: len(ns) for v, ns in adj.items()}
    junctions = sorted(v for v,dgr in deg.items() if dgr==3)
    crossings = sorted(v for v,dgr in deg.items() if dgr>=4)

    old_lvl = next(l for l in old if l['name']==name)
    snapped, used = [], set()
    snapmax = 0
    for s in old_lvl['stations']:
        tx, ty = s[0], s[1]
        best, bd = None, 10**9
        for v in main:
            dd = abs(v[0]-tx)+abs(v[1]-ty)
            if dd < bd: bd, best = dd, v
        snapmax = max(snapmax, bd)
        if best and best not in used:
            used.add(best); snapped.append(list(best))
    ok = True
    if snapped:
        src = tuple(snapped[0]); dist={src:0}; q=deque([src])
        while q:
            p=q.popleft()
            for nb in adj.get(p,()):
                if nb not in dist: dist[nb]=dist[p]+1; q.append(nb)
        ok = all(tuple(s) in dist for s in snapped[1:])
    hist = Counter(deg.values())
    print(f"{name}: tiles={len(adj)} main={len(main)} d1={hist.get(1,0)} d2={hist.get(2,0)} d3={hist.get(3,0)} d4+={sum(c for k,c in hist.items() if k>=4)} st={len(snapped)} snap={snapmax} reach={ok}")
    out.append({'name':name,'W':COLS,'H':ROW1-ROW0+1,
        'edges':[list(a)+list(b) for a,b in sorted((min(a,b),max(a,b)) for a in adj for b in adj[a] if a<b)],
        'junctions':[list(v) for v in junctions], 'crossings':[list(v) for v in crossings],
        'stations':snapped})

json.dump(out, open('game/src/data/levels.json','w'), separators=(',',':'))
print('saved v4')

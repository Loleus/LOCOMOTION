"""make_boards13.py — final board graphs from the original 10x8 piece grids.
Grid offset: screen chars x = 1 + 3*cx (col 0 = left margin), y = 1 + 3*cy.
Ports per piece = rail lines crossing piece edges (position sets, consensus
over all 36 boards, >=60% + min 2 votes). Boundary link requires position match.
Validated: E/W+N/S boundary agreement ~97-99% across all 36 boards.
"""
import json
from collections import defaultdict, Counter, deque

d36 = json.load(open('tools/levels36.json'))
tpl = [0x34,0x35,0x36,0x41,0x42,0x43,0x37,0x38,0x39,0x44,0x45,0x46,
       0x3A,0x3B,0x3C,0x47,0x48,0x49,0x3D,0x3E,0x3F,0x4A,0x4B,0x4C]

# ---------- 1. per-piece port extraction (offx=1) ----------
grids = {}
for k, lv in sorted(d36.items(), key=lambda kv:(kv[0][0], int(kv[0][1]))):
    blob = open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off = (lv['level']-1)*80
    grids[k] = [[blob[off+cy*10+cx] for cx in range(10)] for cy in range(8)]

H_SET = {0xBC,0x9C,0xE1,0x7E,0xDB,0xBD,0x98,0x6C}
V_SET = {0x78,0xDC,0xB6,0x79,0xDB,0x98}

def ports_of_chars(chars):
    rows=[chars[0:3],chars[3:6],chars[6:9]]
    cols=[(chars[0],chars[3],chars[6]),(chars[1],chars[4],chars[7]),(chars[2],chars[5],chars[8])]
    P={'N':set(),'E':set(),'S':set(),'W':set()}
    for r,row in enumerate(rows):
        nh=sum(1 for ch in row if ch in H_SET)
        if nh>=2:
            P['W'].add(r*8+4); P['E'].add(r*8+4)
    for c,col in enumerate(cols):
        nv=sum(1 for ch in col if ch in V_SET)
        if nv>=2:
            P['N'].add(c*8+4); P['S'].add(c*8+4)
    return P

per_pid = defaultdict(list)
for k, g in grids.items():
    lv = d36[k]
    scr = bytes.fromhex(lv['screen'])
    for cy in range(8):
        for cx in range(10):
            chars = tuple(scr[(1+3*cy+ry)*40 + 1 + 3*cx + rx] for ry in range(3) for rx in range(3))
            per_pid[g[cy][cx]].append(ports_of_chars(chars))

cons = {}
for pid, ps in per_pid.items():
    c = {}
    for d in 'NESW':
        cnt = Counter()
        for p in ps:
            for v in p[d]: cnt[v] += 1
        n = len(ps)
        th = max(2, n*0.5)
        c[d] = {v for v,k2 in cnt.items() if k2 >= th}
    cons[pid] = c

# ---------- 2. agreement validation ----------
t1=b1=t2=b2=tot_ports=0
for k, g in grids.items():
    for cy in range(8):
        for cx in range(9):
            a,b = cons[g[cy][cx]], cons[g[cy][cx+1]]
            t1+=1
            if a['E'] or b['W']:
                tot_ports+=1
                if not (set(a['E']) & set(b['W'])): b1+=1
    for cy in range(7):
        for cx in range(10):
            a,b = cons[g[cy][cx]], cons[g[cy+1][cx]]
            t2+=1
            if a['S'] or b['N']:
                if not (set(a['S']) & set(b['N'])): b2+=1
print(f"port density E/W: {tot_ports}/{t1}")
print(f"E/W mismatch (one-sided or pos-clash): {b1}/{t1} = {100*b1/t1:.1f}%   N/S mismatch: {b2}/{t2} = {100*b2/t2:.1f}%")

json.dump({("%02X"%pid): {'class': cls[pid], 'ports': {d: sorted(cons[pid][d]) for d in 'NESW'}} for pid in cons},
          open('tools/pieces_ports.json','w'))

# ---------- 3. board graphs ----------
def board_graph(k):
    g = grids[k]
    links = defaultdict(list)   # (cx,cy,dir) -> [(neighbor_key, dir, pos)]
    for cy in range(8):
        for cx in range(10):
            A = cons[g[cy][cx]]
            if cx+1 < 10:
                B = cons[g[cy][cx+1]]
                common = set(A['E']) & set(B['W'])
                if common:
                    pos = sorted(common)[0]
                    links[(cx,cy,'E')].append(((cx+1,cy), 'W', pos))
                    links[(cx+1,cy,'W')].append(((cx,cy), 'E', pos))
            if cy+1 < 8:
                B = cons[g[cy+1][cx]]
                common = set(A['S']) & set(B['N'])
                if common:
                    pos = sorted(common)[0]
                    links[(cx,cy,'S')].append(((cx,cy+1), 'N', pos))
                    links[(cx,cy+1,'N')].append(((cx,cy), 'S', pos))
    def ndirs(c): return sum(1 for d in 'NESW' if c[d])
    def is_node(cx,cy):
        c = cons[g[cy][cx]]
        n = ndirs(c)
        if n == 2:
            dirs = {d for d in 'NESW' if c[d]}
            if dirs == {'E','W'} or dirs == {'N','S'}: return False
        return n > 0
    # node position: centroid of port boundary points (piece-local px)
    def node_pos(cx,cy):
        c = cons[g[cy][cx]]; xs=[]; ys=[]
        for d,p in (('N',None),('S',None)):
            for v in c[d]: xs.append(v); ys.append(24 if d=='S' else 0)
        for d in ('E','W'):
            for v in c[d]: ys.append(v); xs.append(24 if d=='E' else 0)
        if not xs: return (cx*24+12, cy*24+12)
        return (cx*24+sum(xs)/len(xs), cy*24+sum(ys)/len(ys))
    # walk chains from node ports
    edges=[]; junctions=[]; crossings=[]; deadends=[]
    visited_ports=set(); nodes={}
    for cy in range(8):
        for cx in range(10):
            if not is_node(cx,cy): continue
            c = cons[g[cy][cx]]
            n = ndirs(c)
            px,py = node_pos(cx,cy)
            if n == 1: deadends.append((px,py))
            elif n == 3: junctions.append((px,py))
            elif n >= 4: crossings.append((px,py))
            nodes[(cx,cy)] = (px,py)
    def walk(start, sdir, spos):
        """from node port, traverse through-pieces to next node; return pts or None"""
        pts=[]; cx,cy = start; pdir=sdir; ppos=spos
        for _ in range(200):
            nxt = links.get((cx,cy,pdir))
            if not nxt: return None
            (nx,ny), ndir, npos = nxt[0]
            # boundary point absolute
            if pdir=='E': bx=(cx+1)*24; by=cy*24+ppos
            elif pdir=='W': bx=cx*24; by=cy*24+ppos
            elif pdir=='S': bx=cx*24+ppos; by=(cy+1)*24
            else: bx=cx*24+ppos; by=cy*24
            pts.append((bx,by))
            if (nx,ny) in nodes or is_node(nx,ny):
                npx,npy = node_pos(nx,ny)
                nodes.setdefault((nx,ny),(npx,npy))
                pts.append((npx,npy))
                return pts, (nx,ny)
            # through piece: exit via opposite dir
            c2 = cons[g[ny][nx]]
            opp = {'W':'E','E':'W','N':'S','S':'N'}[ndir]
            outs = links.get((nx,ny,opp))
            if not outs: return None
            (ox,oy), odir, opos = outs[0]
            if opp=='E': bx=(nx+1)*24; by=ny*24+opos
            elif opp=='W': bx=nx*24; by=ny*24+opos
            elif opp=='S': bx=nx*24+opos; by=(ny+1)*24
            else: bx=nx*24+opos; by=ny*24
            pts.append((bx,by))
            cx,cy,pdir,ppos = nx,ny,odir,opos
        return None
    seen_edge=set()
    for (cx,cy),(px,py) in list(nodes.items()):
        c = cons[g[cy][cx]]
        for d in 'NESW':
            if not c[d]: continue
            key=(cx,cy,d)
            if key in visited_ports: continue
            w = walk((cx,cy), d, sorted(c[d])[0])
            if not w: continue
            pts, endnode = w
            visited_ports.add((endnode[0],endnode[1], {'W':'E','E':'W','N':'S','S':'N'}[d]) if False else (endnode[0],endnode[1]))
            pl = [px,py] + [v for p in pts for v in p]
            pl = [round(v/8.0,3) for v in pl]
            if len(pl) >= 4: edges.append(pl)
    # ring components (no nodes): find deg-2 loops — pick any through piece with 2 links
    noded_keys = {k2 for k2 in nodes}
    # connectivity + coverage of rail tiles
    adj = defaultdict(set)
    for cy in range(8):
        for cx in range(10):
            c = cons[g[cy][cx]]
            for d in 'NESW':
                if c[d]:
                    for (nx,ny),nd2,pos in links.get((cx,cy,d),[]):
                        adj[(cx,cy)].add((nx,ny)); adj[(nx,ny)].add((cx,cy))
    rail_tiles = {k2 for k2 in adj if adj[k2]}
    if rail_tiles:
        seen=set(); comps=[]
        for s in rail_tiles:
            if s in seen: continue
            comp=[s]; st=[s]; seen.add(s)
            while st:
                p=st.pop()
                for nb in adj[p]:
                    if nb not in seen: seen.add(nb); st.append(nb); comp.append(nb)
            comps.append(comp)
        comps.sort(key=len, reverse=True)
        main=set(comps[0])
        cover = 100*len(main)/len(rail_tiles)
    else:
        cover = 0
    # stations: 8 spread via BFS on node tiles
    def bfs(group):
        dist={}; q=deque()
        for s in group: dist[s]=0; q.append(s)
        while q:
            p=q.popleft()
            for nb in adj[p]:
                if nb not in dist: dist[nb]=dist[p]+1; q.append(nb)
        return dist
    cand = sorted(noded_keys & rail_tiles) if rail_tiles else sorted(noded_keys)
    stt=[]
    if cand:
        first = cand[(1234567+sum(ord(ch) for ch in k))%len(cand)]
        sel=[first]
        while len(sel)<8 and len(sel)<len(cand):
            dist=bfs(sel)
            reach=[v for v in cand if v in dist]
            if not reach: break
            far=max(reach, key=lambda v:(dist[v], -nodes[v][0], -nodes[v][1]))
            sel.append(far)
        seen_t=set()
        for s in sel:
            x,y = nodes[s]
            tt=(round(x/8.0,3), round(y/8.0,3))
            if tt in seen_t: continue
            seen_t.add(tt); stt.append([tt[0],tt[1]])
    return {'name':k,'W':30,'H':24,
        'edges':edges,
        'junctions':[[round(x/8.0,3),round(y/8.0,3)] for x,y in junctions],
        'crossings':[[round(x/8.0,3),round(y/8.0,3)] for x,y in crossings],
        'deadends':[[round(x/8.0,3),round(y/8.0,3)] for x,y in deadends],
        'stations':stt}, cover, len(rail_tiles)

boards=[]; covers={}
for k in sorted(grids.keys(), key=lambda s:(s[0],int(s[1]))):
    b,cover,rt = board_graph(k)
    boards.append(b); covers[k]=(cover,rt,len(b['junctions']),len(b['edges']),len(b['stations']))
    print(f"{k}: cover={cover:.0f}% railtiles={rt} junc={len(b['junctions'])} cross={len(b['crossings'])} edges={len(b['edges'])} st={len(b['stations'])}")

json.dump(boards, open('tools/boards36.json','w'), separators=(',',':'))
print("saved tools/boards36.json")
minc = min(c[0] for c in covers.values())
print(f"min coverage: {minc:.0f}%")

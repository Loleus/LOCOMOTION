"""make_levels11.py — port/stitch-based board graphs from the original piece grid.
Board = 10x8 piece grid (piece = 3x3 chars). Piece rails are re-derived per piece
(parallel rail pairs merged via tie test), then stitched across cell boundaries.
"""
import json
from collections import defaultdict, Counter, deque

d36 = json.load(open('tools/levels36.json'))
state = open('tools/level_state.bin','rb').read()
charset = state[0x1800:0x1800+2048]

# --- piece signatures (piece byte -> dominant 3x3 chars), data cols only (0..9) ---
sig = defaultdict(Counter)
for k, lv in sorted(d36.items()):
    scr = bytes.fromhex(lv['screen'])
    blob = open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off = (lv['level']-1)*80
    for cy in range(8):
        for cx in range(10):
            pid = blob[off+cy*10+cx]
            chars = tuple(scr[(1+3*cy+ry)*40+3*cx+rx] for ry in range(3) for rx in range(3))
            sig[pid][chars] += 1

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

def runs_h(bm, minlen=10):
    out=[]
    for y in range(24):
        x=0
        while x<24:
            if bm[y][x]:
                x0=x
                while x<24 and bm[y][x]: x+=1
                if x-x0>=minlen: out.append((y,x0,x-1))
            else: x+=1
    return out

def runs_v(bm, minlen=10):
    out=[]
    for x in range(24):
        y=0
        while y<24:
            if bm[y][x]:
                y0=y
                while y<24 and bm[y][x]: y+=1
                if y-y0>=minlen: out.append((x,y0,y-1))
            else: y+=1
    return out

def has_tie_h(bm, y1, y2, x0, x1):
    # vertical ties connecting the two rails between rows y1..y2 within x0..x1
    ties=0
    for x in range(x0, x1+1):
        col=[bm[y][x] for y in range(y1, y2+1)]
        if col[0] and col[-1] and sum(col)>=len(col)-1: ties+=1
    return ties>=3

def has_tie_v(bm, x1, x2, y0, y1):
    ties=0
    for y in range(y0, y1+1):
        row=[bm[y][x] for x in range(x1, x2+1)]
        if row[0] and row[-1] and sum(row)>=len(row)-1: ties+=1
    return ties>=3

def merge_h(rs, bm):
    rs=sorted(rs); used=[False]*len(rs); out=[]
    for i in range(len(rs)):
        if used[i]: continue
        grp=[rs[i]]; used[i]=True
        changed=True
        while changed:
            changed=False
            for j in range(len(rs)):
                if used[j]: continue
                y,x0,x1=rs[j]
                for gy,gx0,gx1 in grp:
                    if abs(y-gy)<=9 and min(x1,gx1)-max(x0,gx0)>=8 and has_tie_h(bm, min(y,gy), max(y,gy), max(x0,gx0), min(x1,gx1)):
                        grp.append(rs[j]); used[j]=True; changed=True; break
        ys=[g[0] for g in grp]
        x0=min(g[1] for g in grp); x1=max(g[2] for g in grp)
        out.append((sum(ys)/len(ys), x0, x1, len(grp)))
    return out

def merge_v(rs, bm):
    rs=sorted(rs); used=[False]*len(rs); out=[]
    for i in range(len(rs)):
        if used[i]: continue
        grp=[rs[i]]; used[i]=True
        changed=True
        while changed:
            changed=False
            for j in range(len(rs)):
                if used[j]: continue
                x,y0,y1=rs[j]
                for gx,gy0,gy1 in grp:
                    if abs(x-gx)<=9 and min(y1,gy1)-max(y0,gy0)>=8 and has_tie_v(bm, min(x,gx), max(x,gx), max(y0,gy0), min(y0,gy0) if False else min(y0,gy0)):
                        grp.append(rs[j]); used[j]=True; changed=True; break
        xs=[g[0] for g in grp]
        y0=min(g[1] for g in grp); y1=max(g[2] for g in grp)
        out.append((sum(xs)/len(xs), y0, y1, len(grp)))
    return out

# --- per-piece centerlines (cached) ---
piece_cache={}
def piece_graph(pid):
    if pid in piece_cache: return piece_cache[pid]
    if pid not in sig: piece_cache[pid]=None; return None
    chars=sig[pid].most_common(1)[0][0]
    bm=bitmap(chars)
    H=merge_h(runs_h(bm), bm)
    V=merge_v(runs_v(bm), bm)
    res={'H':[(round(y,1),x0,x1,n) for y,x0,x1,n in H], 'V':[(round(x,1),y0,y1,n) for x,y0,y1,n in V], 'fill': sum(sum(r) for r in bm)}
    piece_cache[pid]=res
    return res

# --- build boards ---
def snap(v): return int(round(v/8.0))*8  # snap to char line

boards=[]
for k, lv in sorted(d36.items(), key=lambda kv:(kv[0][0], int(kv[0][1]))):
    blob=open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off=(lv['level']-1)*80
    grid=[[blob[off+cy*10+cx] for cx in range(10)] for cy in range(8)]
    nodes={}  # (x,y) snapped px -> node
    def node(x,y):
        key=(int(round(x/4.0)), int(round(y/4.0)))
        if key not in nodes: nodes[key]={'x':key[0]*4,'y':key[1]*4,'adj':set(),'pts':[]}
        nodes[key]['pts'].append((x,y))
        return nodes[key]
    edges=[]
    def join(a,b): 
        if a is b: return
        if id(b) in a['adj']: return
        a['adj'].add(id(b)); b['adj'].add(id(a)); edges.append((a,b))
    for cy in range(8):
        for cx in range(10):
            pg=piece_graph(grid[cy][cx])
            if pg is None or (not pg['H'] and not pg['V']): continue
            ox,oy=cx*24, cy*24
            local_nodes={}
            # create nodes for run endpoints (snapped to boundary if at edge)
            def ln(x,y,at_edge):
                if at_edge:
                    if x<=1: x=0
                    if x>=23: x=24
                    if y<=1: y=0
                    if y>=23: y=24
                return node(ox+x, oy+y)
            for y,x0,x1,n in pg['H']:
                a=ln(x0,y, x0<=1); b=ln(x1,y, x1>=23)
                join(a,b)
            for x,y0,y1,n in pg['V']:
                a=ln(x,y0, y0<=1); b=ln(x,y1, y1>=23)
                join(a,b)
    # largest component
    nlist=list(nodes.values())
    if not nlist:
        boards.append({'name':k,'W':30,'H':24,'edges':[],'junctions':[],'crossings':[],'deadends':[],'stations':[]})
        continue
    idmap={id(n):i for i,n in enumerate(nlist)}
    adj=[set() for _ in nlist]
    for i,n in enumerate(nlist):
        for jid in n['adj']: adj[i].add(idmap[jid])
    seen=set(); comps=[]
    for i in range(len(nlist)):
        if i in seen: continue
        comp=[i]; st=[i]; seen.add(i)
        while st:
            p=st.pop()
            for nb in adj[p]:
                if nb not in seen: seen.add(nb); st.append(nb)
        comps.append(comp)
    comps.sort(key=len, reverse=True)
    main=set(comps[0])
    deg=[len(a) for a in adj]
    junctions=[i for i in main if deg[i]==3]
    crossings=[i for i in main if deg[i]>=4]
    deadends=[i for i in main if deg[i]==1]
    # polylines between non-deg2 nodes
    nodeset={i for i in main if deg[i]!=2}
    visited=set(); pl=[]
    for n0 in sorted(nodeset):
        for nb in sorted(adj[n0]):
            e=(min(n0,nb),max(n0,nb))
            if e in visited: continue
            visited.add(e)
            chain=[n0,nb]; prev,cur=n0,nb; guard=0
            while cur not in nodeset and guard<100:
                guard+=1
                nxts=[x for x in adj[cur] if x!=prev]
                if len(nxts)!=1: break
                prev,cur=cur,nxts[0]
                e2=(min(prev,cur),max(prev,cur))
                if e2 in visited: break
                visited.add(e2)
                chain.append(cur)
            pts=[]
            for t in chain: pts.extend([nlist[t]['x']/8.0, nlist[t]['y']/8.0])
            pl.append([round(p,3) for p in pts])
    # stations: 8 farthest-apart nodes (BFS)
    def bfs(group):
        dist={}; q=deque()
        for s in group: dist[s]=0; q.append(s)
        while q:
            p=q.popleft()
            for nb in adj[p]:
                if nb not in dist: dist[nb]=dist[p]+1; q.append(nb)
        return dist
    cand=sorted(main)
    stations=[]
    if cand:
        first=cand[(1234567+sum(ord(c) for c in k))%len(cand)]
        stations=[first]
        while len(stations)<8 and len(stations)<len(cand):
            dist=bfs(stations)
            reach=[v for v in cand if v in dist]
            if not reach: break
            far=max(reach, key=lambda v:(dist[v],-nlist[v]['x'],-nlist[v]['y']))
            stations.append(far)
    stt=[]
    seen_t=set()
    for s in stations:
        tt=(round(nlist[s]['x']/8.0,3), round(nlist[s]['y']/8.0,3))
        if tt in seen_t: continue
        seen_t.add(tt); stt.append([tt[0],tt[1]])
    boards.append({'name':k,'W':30,'H':24,
        'edges':pl,
        'junctions':[[round(nlist[i]['x']/8.0,3), round(nlist[i]['y']/8.0,3)] for i in junctions],
        'crossings':[[round(nlist[i]['x']/8.0,3), round(nlist[i]['y']/8.0,3)] for i in crossings],
        'deadends':[[round(nlist[i]['x']/8.0,3), round(nlist[i]['y']/8.0,3)] for i in deadends],
        'stations':stt})
    print(f"{k}: nodes={len(main)} junc={len(junctions)} cross={len(crossings)} dead={len(deadends)} edges={len(pl)} st={len(stt)}")

json.dump(boards, open('tools/boards36_v11.json','w'), separators=(',',':'))
print("saved tools/boards36_v11.json")

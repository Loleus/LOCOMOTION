import json

boards=json.load(open('/home/user/LOCOMOTION/tools/boards.json'))
st=open('/home/user/LOCOMOTION/tools/level_state.bin','rb').read()

def glyph(c):
    off=0x1800+c*8
    return [st[off+r] for r in range(8)]

def rail_edges(c):
    rows=glyph(c)
    t=sum(1 for i in range(8) if rows[0]&(0x80>>i))
    b=sum(1 for i in range(8) if rows[7]&(0x80>>i))
    l=sum(1 for r in range(8) if rows[r]&0x80)
    r=sum(1 for rr in range(8) if rows[rr]&1)
    return t,b,l,r

STRUCT={'2A','2B','AA','55','25','BF','EF','BA','9F','97','29','B5','FB','BD','DB','E8','E1','03','03'}
# background empties
BG=set([0xFC,0xE1,0xFB,0xF8,0xF9,0xED,0xE8,0xEF,0xF6,0xE6,0xE7,0xFE,0xFF,0xDE,0xE0,0xB5,0xB6,0xB7,0x66,0x95,0xA0,0xA5,0xA8,0xAB,0xB0,0xB2,0x14,0x16,0x19,0x97])

levels=[]
names=[]
for fn in sorted(boards.keys()):
    scr=bytes.fromhex(boards[fn]['screen'])
    names.append(fn)
    W,H=40,22
    # rail edges
    h_edge=[[False]*(W) for _ in range(H+1)]  # h_edge[y][x]: horizontal rail on line y, segment x..x+1 (top edge of cell row y)
    v_edge=[[False]*(W+1) for _ in range(H)]  # v_edge[y][x]: vertical rail on line x, segment y..y+1 (left edge of cell (x,y))
    struct_cells=set()
    for y in range(H):
        for x in range(W):
            c=scr[y*40+x]
            t,b,l,r=rail_edges(c)
            if t>=7: h_edge[y][x]=True
            if b>=7: h_edge[y+1][x]=True
            if l>=7: v_edge[y][x]=True
            if r>=7: v_edge[y][x+1]=True
            if c in (0x2A,0xAA,0x55,0x2B,0xB5,0xFB,0xBD,0xDB,0xBF,0xEF,0xBA,0x9F,0x97,0x29,0x25):
                struct_cells.add((x,y))
    # build vertex graph: vertex (x,y) at grid crossing; edges connect adjacent vertices
    adj={}
    def add(a,b):
        adj.setdefault(a,set()).add(b)
        adj.setdefault(b,set()).add(a)
    for y in range(H+1):
        for x in range(W-1):
            if h_edge[y][x]: add((x,y),(x+1,y))
    for y in range(H):
        for x in range(W+1):
            if v_edge[y][x]: add((x,y),(x,y+1))
    # junctions: >=3 connections
    junctions=sorted([v for v,d in adj.items() if len(d)>=3])
    # stations: cluster struct cells into 3x2-ish groups
    seen=set(); stations=[]
    for (x,y) in sorted(struct_cells):
        if (x,y) in seen: continue
        # flood fill nearby struct cells (within distance 3)
        cluster=[]
        stack=[(x,y)]
        while stack:
            p=stack.pop()
            if p in seen: continue
            seen.add(p); cluster.append(p)
            px,py=p
            for dx in range(-3,4):
                for dy in range(-2,3):
                    q=(px+dx,py+dy)
                    if q in struct_cells and q not in seen:
                        stack.append(q)
        cx=sum(p[0] for p in cluster)/len(cluster)
        cy=sum(p[1] for p in cluster)/len(cluster)
        stations.append((round(cx*8+4), round(cy*8+4), len(cluster)))
    levels.append(dict(name=fn, W=W, H=H,
        h=[['1' if e else '0' for e in row] for row in h_edge],
        v=[['1' if e else '0' for e in row] for row in v_edge],
        junctions=[[x,y] for x,y in junctions],
        stations=stations))
    print(fn, "verts:", len(adj), "junctions:", len(junctions), "stations:", len(stations))

json.dump(levels, open('/home/user/LOCOMOTION/game/src/data/levels.json','w'))
print("saved", len(levels))

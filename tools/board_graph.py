"""board_graph.py v3 — exact rail graphs from emulated C64 screens.

Board = 10x8 tiles (24x24 px each) from the game's own builder chain.
Per tile: 8-connected pixel components; ports = border pixel runs.
Adjacent tiles link via EXACT border pixel match (all runs -> multi-track).
Node = component with >=3 ports (switch/cross) or letter blob (station) or 1 port.
Edges = chains of pass-through (2-port) components.
Output: tools/graphs_c64.json
"""
import sys, json
sys.path.insert(0, '/home/user/LOCOMOTION/tools')
from emu6502 import CPU

DUMP = '/home/user/LOCOMOTION/tools/unpacked_game.bin'
LAND = 0xFFFE
W_T, H_T = 10, 8

def run_brett(dump, xb):
    mem = bytearray(dump); mem[1] = 0x37
    cpu = CPU(mem)
    def call(addr, x=0):
        cpu.X = x
        cpu.push((LAND-1) >> 8); cpu.push((LAND-1) & 0xFF)
        cpu.PC = addr
        n = 0
        while cpu.PC != LAND and n < 2_000_000:
            cpu.step(); n += 1
        cpu.PC = 0
    call(0x6998); call(0x7844, xb); call(0x7403); call(0x6982)
    return bytes(cpu.mem)

def raster(char, codes_2d):
    Hc = len(codes_2d); Wc = len(codes_2d[0])
    bm = [[False]*(Wc*8) for _ in range(Hc*8)]
    for r in range(Hc):
        for c in range(Wc):
            g = char[codes_2d[r][c]*8:(codes_2d[r][c]+1)*8]
            for y in range(8):
                b = g[y]
                if not b: continue
                row = bm[r*8+y]
                for x in range(8):
                    if (b >> (7-x)) & 1: row[c*8+x] = True
    return bm

def comps_of(bm):
    seen = set(); out = []
    ys = len(bm); xs = len(bm[0])
    for y in range(ys):
        for x in range(xs):
            if not bm[y][x] or (x, y) in seen: continue
            stack = [(x, y)]; seen.add((x, y)); comp = []
            while stack:
                px, py = stack.pop(); comp.append((px, py))
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0: continue
                        nx, ny = px+dx, py+dy
                        if 0 <= nx < xs and 0 <= ny < ys and bm[ny][nx] and (nx, ny) not in seen:
                            seen.add((nx, ny)); stack.append((nx, ny))
            out.append(comp)
    return out

def runs_of(sorted_vals):
    if not sorted_vals: return []
    out = []; s = p = sorted_vals[0]
    for q in sorted_vals[1:]:
        if q == p+1: p = q
        else: out.append((s, p)); s = p = q
    out.append((s, p))
    return out

def comp_info(comp):
    ports = {'N': [], 'E': [], 'S': [], 'W': []}
    pxset = set(comp)
    for (x, y) in comp:
        if y == 0: ports['N'].append(x)
        if y == 23: ports['S'].append(x)
        if x == 0: ports['W'].append(y)
        if x == 23: ports['E'].append(y)
    pr = {s: runs_of(sorted(v)) for s, v in ports.items()}
    # branch pixels: 4-conn degree >= 3
    branch = 0
    for (x, y) in comp:
        d = sum(1 for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)) if (x+dx, y+dy) in pxset)
        if d >= 3: branch += 1
    return pr, branch

def analyze(dump, xb):
    mem = run_brett(dump, xb)
    char = mem[0x5000:0x6000]
    scr = mem[0x0400:0x07E8]
    codes_2d = [[scr[r*40+c] for c in range(30)] for r in range(24)]
    bm = raster(char, codes_2d)
    # tile comps
    tiles = [None]*(W_T*H_T)
    comp_id = {}    # (tc,tr,ci) -> global comp key
    all_comps = []  # dicts
    for tr in range(H_T):
        for tc in range(W_T):
            sub = [[bm[tr*24+y][tc*24+x] for x in range(24)] for y in range(24)]
            cs = [c for c in comps_of(sub) if len(c) >= 8]
            tcomps = []
            for ci, c in enumerate(cs):
                pr, br = comp_info(c)
                nports = sum(len(v) for v in pr.values())
                if nports == 0: continue
                # letter blob: densest char pixel count > 40
                dense = 0
                for yy in range(3):
                    for xx in range(3):
                        g = char[codes_2d[tr*3+yy][tc*3+xx]*8:(codes_2d[tr*3+yy][tc*3+xx]+1)*8]
                        dense = max(dense, sum(bin(b).count('1') for b in g))
                tcomps.append({'tile': (tc, tr), 'ci': ci, 'ports': pr, 'nports': nports,
                               'branch': br, 'dense': dense, 'npx': len(c)})
                comp_id[(tc, tr, ci)] = len(all_comps) + len(tcomps) - 1
            tiles[tr*W_T+tc] = tcomps
            all_comps += tcomps
    # link comps across tile borders: exact port pixel match
    N = len(all_comps)
    adj = [set() for _ in range(N)]
    def portpix(side, r):
        return set(range(r[0], r[1]+1))
    for tr in range(H_T):
        for tc in range(W_T):
            for a in tiles[tr*W_T+tc] or []:
                # E neighbor
                if tc+1 < W_T:
                    for b in tiles[tr*W_T+tc+1] or []:
                        for ra in a['ports'].get('E', []):
                            for rb in b['ports'].get('W', []):
                                if set(range(ra[0], ra[1]+1)) & set(range(rb[0], rb[1]+1)):
                                    ia = comp_id[(tc, tr, a['ci'])]; ib = comp_id[(tc+1, tr, b['ci'])]
                                    adj[ia].add(ib); adj[ib].add(ia)
                if tr+1 < H_T:
                    for b in tiles[(tr+1)*W_T+tc] or []:
                        for ra in a['ports'].get('S', []):
                            for rb in b['ports'].get('N', []):
                                if set(range(ra[0], ra[1]+1)) & set(range(rb[0], rb[1]+1)):
                                    ia = comp_id[(tc, tr, a['ci'])]; ib = comp_id[(tc, tr+1, b['ci'])]
                                    adj[ia].add(ib); adj[ib].add(ia)
    # classify comps
    for i, c in enumerate(all_comps):
        deg = len(adj[i])
        if c['dense'] >= 40 and c['nports'] >= 2:
            c['type'] = 'station'
        elif c['nports'] >= 3:
            c['type'] = 'switch' if c['branch'] else 'cross'
        elif c['nports'] == 2:
            c['type'] = 'pass'
        elif c['nports'] == 1:
            c['type'] = 'end'
        else:
            c['type'] = 'isolated'
    return mem, all_comps, adj, comp_id, codes_2d

def build_graph(all_comps, adj, comp_id):
    OPP = {'N':'S','S':'N','E':'W','W':'E'}
    nodes = [i for i, c in enumerate(all_comps) if c['type'] in ('switch','cross','station','end')]
    seen = set(); edges = []
    for i in nodes:
        for j in adj[i]:
            if j in nodes:  # direct node-node adjacency
                key = tuple(sorted((i, j)))
                if key not in seen:
                    seen.add(key)
                    edges.append({'from': i, 'to': j, 'path': [all_comps[i]['tile'], all_comps[j]['tile']]})
                continue
            # walk through pass comps
            prev = i; cur = j; path = [all_comps[i]['tile'], all_comps[cur]['tile']]
            while cur not in nodes and len(path) < 90:
                nxt = [k for k in adj[cur] if k != prev]
                if len(nxt) != 1: break
                prev, cur = cur, nxt[0]
                path.append(all_comps[cur]['tile'])
            if cur in nodes:
                key = tuple(sorted((i, cur)))
                if key not in seen:
                    seen.add(key)
                    edges.append({'from': i, 'to': cur, 'path': path})
    return nodes, edges

def graph_for(dump, xb):
    mem, comps, adj, comp_id, codes = analyze(dump, xb)
    nodes, edges = build_graph(comps, adj, comp_id)
    gnodes = []
    for i in nodes:
        c = comps[i]
        gnodes.append({'tile': list(c['tile']), 'type': c['type'], 'nports': c['nports'],
                       'ports': {s: v for s, v in c['ports'].items() if v}})
    return gnodes, edges, comps

if __name__ == '__main__':
    dump = open(DUMP, 'rb').read()
    out = {}
    for g in range(12):
        letter = chr(ord('A')+g)
        # Brett index from level table w1 (cycle per game) — try all 3 chunks; label by chunk
        for b in range(3):
            gnodes, edges, comps = graph_for(dump, b)
            from collections import Counter
            tc = Counter(n['type'] for n in gnodes)
            out['%s%d' % (letter, b+1)] = {'nodes': gnodes, 'edges': edges}
            print('%s chunk%d: nodes=%s edges=%d' % (letter, b, dict(tc), len(edges)))
    json.dump(out, open('/home/user/LOCOMOTION/tools/graphs_c64.json', 'w'), indent=1)
    print('saved tools/graphs_c64.json')

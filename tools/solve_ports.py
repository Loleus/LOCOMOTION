"""solve_ports.py — derive per-piece port patterns (N/E/S/W) via cross-board consistency.
Sources of truth:
  1. pieces_rails.json — pixel-band evidence per piece (prior, from screens)
  2. hard constraint: piece's E port must equal right neighbor's W port on ALL 36 boards
Solves by voting across all occurrences.
"""
import json
from collections import defaultdict, Counter

d36 = json.load(open('tools/levels36.json'))
pr = json.load(open('tools/pieces_rails.json'))
tpl = [0x34,0x35,0x36, 0x41,0x42,0x43, 0x37,0x38,0x39, 0x44,0x45,0x46,
       0x3A,0x3B,0x3C, 0x47,0x48,0x49, 0x3D,0x3E,0x3F, 0x4A,0x4B,0x4C]

# occurrences: piece -> list of (E-neighbor, W-neighbor, N-neighbor, S-neighbor)
occ = defaultdict(list)
boards_grids = {}
for k, lv in sorted(d36.items(), key=lambda kv:(kv[0][0], int(kv[0][1]))):
    blob = open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off = (lv['level']-1)*80
    grid = [[blob[off+cy*10+cx] for cx in range(13)] for cy in range(9)]
    for cy in range(8):
        for cx in range(12):  # col 12 = tail col; col 9-11 = template (fixed, skip solving)
            if cx < 10:
                pid = grid[cy][cx]
            elif cx < 12:
                pid = tpl[cy*3+(cx-10)]
            else:
                continue
            E = grid[cy][cx+1] if cx+1 < 10 else None
            W = grid[cy][cx-1] if cx-1 >= 0 else None
            N = grid[cy-1][cx] if cy-1 >= 0 and cx < 10 else None
            S = grid[cy+1][cx] if cy+1 < 8 and cx < 10 else None
            occ[pid].append({'board':k,'cx':cx,'cy':cy,'E':E,'W':W,'N':N,'S':S})

# prior from edge-crossing points (deduped edges), order N,E,S,W
prior = {}
for pid_s, p in pr.items():
    pid = int(pid_s, 16)
    edges = set(e for e, _ in p['pts'])
    prior[pid] = tuple(1 if d in edges else 0 for d in 'NESW')

# consistency voting: for each pair (pid_X, pid_Y) observed adjacent (X at cx, Y at cx+1):
#   X.E should == Y.W.  Count disagreements per piece vs current assignment; flip lowest-support bits.
ports = dict(prior)
support = defaultdict(lambda: [0,0,0,0])  # pid -> [N,E,S,W] evidence counts

def edge_evidence(pid):
    ev = [Counter(), Counter(), Counter(), Counter()]  # N,E,S,W
    for o in occ.get(pid, []):
        # if my E port is on, neighbor W should be on (and vice versa)
        nb = o['E']
        if nb is not None and nb in prior:
            # evidence for E=1 if neighbor's W=1, for E=0 if neighbor's W=0
            ev[1][prior[nb][3]] += 1  # prior W index 3? define order N,E,S,W -> W idx 3
        nb = o['W']
        if nb is not None and nb in prior:
            ev[3][prior[nb][1]] += 1
        nb = o['N']
        if nb is not None and nb in prior:
            ev[0][prior[nb][2]] += 1  # S idx 2
        nb = o['S']
        if nb is not None and nb in prior:
            ev[2][prior[nb][0]] += 1
    return ev

# iterate: recompute ports as consensus(prior votes, neighbor consistency)
for it in range(6):
    newports = {}
    changed = 0
    for pid in occ:
        ev = edge_evidence(pid)
        p = list(ports.get(pid, (0,0,0,0)))
        for i,(dirn) in enumerate('NESW'):
            votes = ev[i]
            tot = sum(votes.values())
            if tot >= 4:
                on = votes[1]
                off = votes[0]
                # neighbor consistency is strong evidence
                p[i] = 1 if on >= off else 0
        newports[pid] = tuple(p)
    changed = sum(1 for pid in newports if ports.get(pid) != newports[pid])
    ports = newports
    if changed == 0: break

# residual disagreements count
bad = 0; total = 0
for pid, os_ in occ.items():
    for o in os_:
        nb = o['E']
        if nb is not None and nb in ports:
            total += 1
            if ports[pid][1] != ports[nb][3]: bad += 1
print(f"E/W port agreement after solve: {total-bad}/{total} ({100*(total-bad)/max(total,1):.1f}%)")
bad2 = 0
for pid, os_ in occ.items():
    for o in os_:
        nb = o['N']
        if nb is not None and nb in ports:
            if ports[pid][0] != ports[nb][2]: bad2 += 1
print("N/S residuals:", bad2)

# classify pieces
def classify(p):
    n = sum(p)
    if n == 0: return 'empty'
    if n == 1: return 'stub'
    if p == (1,0,1,0): return 'V'
    if p == (0,1,0,1): return 'H'
    if n == 2: return 'corner'
    if n == 3: return 'switch'
    if n == 4: return 'cross'
    return 'weird'
cnt = Counter(classify(p) for p in ports.values())
print("piece classes:", dict(cnt))
json.dump({("%02X"%pid if isinstance(pid,int) else pid): {'ports': list(p), 'class': classify(p)} for pid,p in ports.items()},
          open('tools/ports_solved.json','w'))
print("saved tools/ports_solved.json")

# report per-board switch counts with solved ports
def grid_of(bk):
    lv = d36[bk]
    blob = open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off = (lv['level']-1)*80
    return [[blob[off+cy*10+cx] for cx in range(10)] for cy in range(8)]
sws = {pid: ports[pid] for pid,p in ports.items() if classify(p)=='switch'}
print("\nswitch pieces:", {("%02X"%pid): ''.join('NESW'[i] for i in range(4) if p[i]) for pid,p in sws.items()})
for bk in ('A1','A2','A3','B1'):
    g = grid_of(bk)
    junc = sum(1 for cy in range(8) for cx in range(10) if g[cy][cx] in sws)
    print(f"{bk}: switch tiles = {junc}")

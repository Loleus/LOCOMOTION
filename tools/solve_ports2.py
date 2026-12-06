"""solve_ports2.py — position-aware port solver.
Each piece exposes rail lines at its 4 edges with POSITIONS (e.g. W:[16,23]).
Hard constraint: X.E ≡ Y.W for adjacent pieces on all 36 boards.
Solve by majority consensus over all boundary observations (own pixel evidence
+ every neighbor's opposite-edge observation)."""
import json
from collections import defaultdict

d36 = json.load(open('tools/levels36.json'))
pr = json.load(open('tools/pieces_rails.json'))

def own_ports(pid):
    p = pr.get("%02X" % pid)
    out = {'N': set(), 'E': set(), 'S': set(), 'W': set()}
    if not p: return out
    for e, pos in p['pts']:
        out[e].add(int(pos))
    return out

occ = defaultdict(list)   # pid -> occurrences with neighbor ids
for k, lv in sorted(d36.items(), key=lambda kv:(kv[0][0], int(kv[0][1]))):
    blob = open('/home/user/LOCOMOTION/asm/LOCOMOTION DATA%s.PRG' % lv['board'],'rb').read()[2:]
    off = (lv['level']-1)*80
    grid = [[blob[off+cy*10+cx] for cx in range(10)] for cy in range(8)]
    for cy in range(8):
        for cx in range(10):
            occ[grid[cy][cx]].append({'board':k,'cx':cx,'cy':cy,
                'E': grid[cy][cx+1] if cx<9 else None,
                'W': grid[cy][cx-1] if cx>0 else None,
                'N': grid[cy-1][cx] if cy>0 else None,
                'S': grid[cy+1][cx] if cy<7 else None})

# observations: dir -> pid -> list of position sets
obs = {d: defaultdict(list) for d in 'NESW'}
for pid, os_ in occ.items():
    op = own_ports(pid)
    for d in 'NESW':
        if op[d]: obs[d][pid].append(set(op[d]))
for pid, os_ in occ.items():
    for o in os_:
        if o['E'] is not None: obs['E'][pid].append(set(own_ports(o['E'])['W']))
        if o['W'] is not None: obs['W'][pid].append(set(own_ports(o['W'])['E']))
        if o['N'] is not None: obs['N'][pid].append(set(own_ports(o['N'])['S']))
        if o['S'] is not None: obs['S'][pid].append(set(own_ports(o['S'])['N']))

solved = {}
for pid in occ:
    sp = {}
    for d in 'NESW':
        os_ = obs[d].get(pid, [])
        if not os_: sp[d] = set(); continue
        cnt = defaultdict(int)
        for s in os_:
            for v in s: cnt[v] += 1
        th = max(2, len(os_) * 0.5)
        sp[d] = {v for v, c in cnt.items() if c >= th}
    solved[pid] = sp

# agreement check after solve
def ag(own, nb, d_own, d_nb):
    tot = bad = 0
    for pid, os_ in occ.items():
        for o in os_:
            n = o[d_own[0]]
            if n is None: continue
            tot += 1
            if solved[pid][d_own] != solved[n][d_nb]: bad += 1
    return tot, bad
t1, b1 = ag(None, None, 'E', 'W')
t2, b2 = ag(None, None, 'S', 'N')
t3, b3 = ag(None, None, 'N', 'S')
t4, b4 = ag(None, None, 'W', 'E')
print(f"E/W agreement: {t1-b1}/{t1} ({100*(t1-b1)/max(t1,1):.1f}%)")
print(f"N/S agreement: {t2-b2}/{t2} ({100*(t2-b2)/max(t2,1):.1f}%)")

def classify(sp):
    dirs = [d for d in 'NESW' if sp[d]]
    n = len(dirs)
    if n == 0: return 'empty'
    if n == 1: return 'stub'
    if n == 2: return 'H' if set(dirs)=={'E','W'} else ('V' if set(dirs)=={'N','S'} else 'corner')
    if n == 3: return 'switch'
    return 'cross'
cls = {pid: classify(sp) for pid, sp in solved.items()}
from collections import Counter
print("classes:", dict(Counter(cls.values())))
json.dump({("%02X"%pid): {d: sorted(solved[pid][d]) for d in 'NESW'} for pid in solved},
          open('tools/ports_pos.json','w'))
print("saved tools/ports_pos.json")

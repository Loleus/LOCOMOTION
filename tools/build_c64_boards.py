#!/usr/bin/env python3
"""build_c64_boards.py v2 — EXACT board graphs + level params from the ORIGINAL C64 data.

No emulation needed. Sources (all authentic):
- tools/unpacked_game.bin        game memory dump: tile->port mask table at $9A21
- tools/deparsed/LOCOMOTION_DATA{A-L}.bin
                                 per-game DEPACKED data (depack4.py, verified: DATAA
                                 output == dump $7B00 region):
                                 - 3 board chunks at $7B00+$50*b (80 B = 8 rows x 10
                                   tile IDs, row-major) — the loader $7844 copies them
                                   to the board buffer $78E5 (13-wide stride) and the
                                   walker $9967 runs on $7B00+offset with X=$6A6D[w0].
                                 - 9 level param records at $7BF0+24*lv (8 words,
                                   16-bit HI:LO): the reader $86F0 (LDY $876F,X with
                                   X=$888B level 1-9) loads
                                   $13=w0 $14=w1 $888E=w2 $15=w3 $16=w4 $17=w5
                                   $18=w6 $19=w7.

Field semantics (gameplay consumers, all verified in code):
  w0 BRETT-NUMMER      board/chunk index 0-2 ($6A38: LDX $13; LDA $6A6D,X)
  w1 AUFGTRAE          orders (deliveries required, $14)
  w2 ZEIT/AUFTRAG      time units per order ($888E; initial budget = 20 + orders*w2)
  w3 UNFALL-ZAEHLER    crash counter ($15/$6C1A)
  w4 -> $6A70=[10,8,6,4,2,0] ticks: TRAIN SPAWN INTERVAL ($3D, spawner $6AB3)
  w5 -> $6C18: CONCURRENT TRAIN CAP (spawner compares $6C24 count vs $6C18)
  w6 -> $6C11=[6,5,4,3,2,1,0]: PAL frame divider for gameplay logic ($3F/$6C17)
  w7 GESCHWINDIGKEIT   speed setting 0/1 ($3E, robot movement)
Engine mapping: maxRobots = w5; traffic(s) = $6A70[w4]/10 (spawn pressure);
speed = 0.45 + 0.15*w7 cells/s (C64 robots crawl — observed ~3x slower than
the earlier 1.4+0.4*w7 guess); time = 20 + orders*w2.

Tile port bitmask (walker $9967 checks, mutually):
  $01 = open UP    (neighbor above must have $04)
  $02 = open RIGHT (neighbor right must have $08)
  $04 = open DOWN  (neighbor below must have $01)
  $08 = open LEFT  (neighbor left  must have $02)
Stations = tile IDs $1E-$21, each with exactly ONE open port; letters are
assigned in scan order (row-major), same as the game's $7321.

Output: game/src/data/levels.json {boards:[36], levels:[108]} — boards carry
W=10/H=8 (tile units; CELL=24 px per tile in the web engine -> the canvas is the
authentic C64 board 240x192 px) plus 'tiles' = the 10x8 tile-ID grid so the web
renderer can blit the original art from tools/visuals/tiles_<1-6>.png (sheet per
game pair: 1=A/B..6=K/L, tile t at ((t%10)*24,(t//10)*24)).
(level.ts buildGraph: edges are polylines in tile-center coords t+0.5;
junctions must land on deg-3 vertices; stations snap to the nearest vertex).
"""
import json
import sys

ROOT = '/home/user/LOCOMOTION'
DUMP = ROOT + '/tools/unpacked_game.bin'
DEP = ROOT + '/tools/deparsed/LOCOMOTION_DATA%s.bin'
OUT = ROOT + '/game/src/data/levels.json'

BIT_N, BIT_E, BIT_S, BIT_W = 0x01, 0x02, 0x04, 0x08
SPAWN_TABLE = [10, 8, 6, 4, 2, 0]     # $6A70[w4] train spawn interval (ticks)
ORDER_TABLE = [6, 5, 4, 3, 2, 1, 0]   # $6C11[w6] order generation interval (ticks)

dump = open(DUMP, 'rb').read()
MASK = dump[0x9A21:0x9A43]  # tile ID -> port bits ($00-$21 = 34 entries; $22+ = 0)

def ports(tile):
    return MASK[tile] if tile < len(MASK) else 0

def nports(m):
    return bin(m).count('1')

def main():
    boards, levels, warnings = [], [], []
    for gi in range(12):
        letter = chr(ord('A') + gi)
        img = open(DEP % letter, 'rb').read()

        records = []
        for lv in range(9):
            base = 0x7BF0 + 24 * lv
            records.append([(img[base + 2 * k] << 8) | img[base + 2 * k + 1] for k in range(8)])

        for b in range(3):
            base = 0x7B00 + 0x50 * b
            grid = [[img[base + r * 10 + c] for c in range(10)] for r in range(8)]
            name = letter + str(b + 1)

            edges, junctions, crossings, deadends, stations = [], [], [], [], []
            for r in range(8):
                for c in range(10):
                    t = grid[r][c]
                    m = ports(t)
                    if m & BIT_E:
                        if c + 1 < 10 and ports(grid[r][c + 1]) & BIT_W:
                            edges.append([c + 0.5, r + 0.5, c + 1.5, r + 0.5])
                        else:
                            warnings.append('%s: dangling E port at (%d,%d) tile %02X' % (name, c, r, t))
                    if m & BIT_S:
                        if r + 1 < 8 and ports(grid[r + 1][c]) & BIT_N:
                            edges.append([c + 0.5, r + 0.5, c + 0.5, r + 1.5])
                        else:
                            warnings.append('%s: dangling S port at (%d,%d) tile %02X' % (name, c, r, t))
            for r in range(8):
                for c in range(10):
                    t = grid[r][c]
                    m = ports(t)
                    if not m:
                        continue
                    p = nports(m)
                    x, y = c + 0.5, r + 0.5
                    if 0x1E <= t < 0x22:
                        stations.append([x, y])
                    elif p == 3:
                        junctions.append([x, y])
                    elif p >= 4:
                        crossings.append([x, y])
                    elif p == 1:
                        deadends.append([x, y])
            boards.append({'name': name, 'W': 10, 'H': 8, 'tiles': grid, 'edges': edges,
                           'junctions': junctions, 'crossings': crossings,
                           'deadends': deadends, 'stations': stations})

        for lv in range(9):
            w = records[lv]
            brett = w[0]
            if not 0 <= brett <= 2:
                warnings.append('%s level %d: bad BRETT-NUMMER %d' % (letter, lv + 1, brett))
                brett = min(max(brett, 0), 2)
            tick = ORDER_TABLE[w[6]] / 100.0  # one game tick in seconds (0 -> fallback)
            levels.append({
                'name': '%s%d' % (letter, lv + 1),
                'board': letter + str(brett + 1),
                'orders': w[1],
                'time': 20 + w[1] * w[2],
                'tick': round(tick, 3),
                'traffic': round(max(0.2, SPAWN_TABLE[w[4]] / 10) if w[4] < len(SPAWN_TABLE) else 1.0, 2),
                'spawnInterval': SPAWN_TABLE[w[4]],  # exact $3D, not the UI traffic approximation
                'maxRobots': w[5],
                'crashes': w[3],
                'speed': round(0.45 + 0.15 * w[7], 2),
            })

    with open(OUT, 'w') as f:
        json.dump({'boards': boards, 'levels': levels}, f, indent=1)
        f.write('\n')

    print('boards: %d  levels: %d  warnings: %d' % (len(boards), len(levels), len(warnings)))
    for b in boards:
        print('%s: edges=%d junctions=%d crossings=%d deadends=%d stations=%d' % (
            b['name'], len(b['edges']), len(b['junctions']), len(b['crossings']),
            len(b['deadends']), len(b['stations'])))
    if warnings:
        print('\n'.join(warnings[:40]))

if __name__ == '__main__':
    main()

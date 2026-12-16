#!/usr/bin/env python3
"""Trace the *physical* route of every train in the original game.

The original routes trains with a tile script interpreter (see
tools/c64_tile_scripts.py and tools/c64_route_oracle.py).  This tool runs the
real IRQ handler of the original once per frame and records

  * the map index ($A2 + 4*slot) and the heading ($A3 + 4*slot) of every
    train slot, so the physical route can be reconstructed,
  * the tile map at $78E5, so a switch throw (the only two places that write
    the map are $7195 and $6E87) is detected,
  * the state of every train slot ($6C26) and its destination ($6C2D).

Usage:
  python3 tools/c64_route_trace.py --level 1 --seed 1 --frames 4000
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from c64_startup_order import depack, prepare  # noqa: E402
from c64_startup_order import call_irq  # noqa: E402

MAP_WINDOW = 0x78E5
MAP_STRIDE = 13
MAP_ROWS = 8
MAP_COLS = 10
SLOTS = 7


def cell_of(index: int):
    return index % MAP_STRIDE, index // MAP_STRIDE


def trace(c, frames: int):
    routes = [dict() for _ in range(SLOTS)]
    map_changes = []
    map_before = list(c.mem[MAP_WINDOW:MAP_WINDOW + MAP_ROWS * MAP_STRIDE])
    for frame in range(1, frames + 1):
        call_irq(c)
        for slot in range(SLOTS):
            index = c.mem[0xA2 + 4 * slot]
            heading = c.mem[0xA3 + 4 * slot]
            state = c.mem[0x6C26 + slot]
            dest = c.mem[0x6C2D + slot]
            route = routes[slot]
            last = route.get('path')
            if not last or last[-1]['index'] != index or last[-1]['heading'] != heading:
                route.setdefault('path', []).append(
                    {'frame': frame, 'index': index, 'heading': heading,
                     'cell': list(cell_of(index)), 'state': state, 'dest': dest})
        map_now = list(c.mem[MAP_WINDOW:MAP_WINDOW + MAP_ROWS * MAP_STRIDE])
        if map_now != map_before:
            diffs = [{'slot': i, 'from': map_before[i], 'to': map_now[i],
                      'cell': list(cell_of(i))}
                     for i in range(len(map_now)) if map_now[i] != map_before[i]]
            map_changes.append({'frame': frame, 'diffs': diffs})
            map_before = map_now
    return {'routes': routes, 'mapChanges': map_changes}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--level', type=int, default=1, choices=range(1, 109))
    ap.add_argument('--seed', type=int, default=1, choices=range(0, 257))
    ap.add_argument('--frames', type=int, default=4000)
    args = ap.parse_args()
    blob = depack((args.level - 1) // 9)
    c = prepare(args.level, args.seed, 0, blob)
    out = trace(c, args.frames)
    out['level'] = args.level
    out['seed'] = args.seed
    out['stationAddrs'] = list(c.station_addrs)
    print(json.dumps(out, separators=(',', ':')))


if __name__ == '__main__':
    main()

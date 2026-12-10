#!/usr/bin/env python3
"""Run the ORIGINAL movement code for every station route of the campaign.

The route parity regression (game/tools/c64-route-parity-test.ts) compares
the HD graph with the routes of `tools/c64_route_oracle.py`, which is a
Python re-implementation of the original's tile script interpreter.  This
tool closes that gap: it runs the ORIGINAL 6502 code ($6AE5 materialises a
train on a station, $750E moves every train one step) and records the map
index the train really visits.  The visited cells must be the cells the
oracle computes, for every station of every campaign level.

Provenance of the original's route:
  $6AE5  materialises a train on the station given in X, with the
         destination $6C22, and points it at the spawn script of the
         station tile ($C957/$C953).
  $750E  moves every active train by one step.
  $75C6  a train without a script reads the tile code of its cell again
         ($75CA) and takes the script of its heading, so the state of a
         switch is read at the moment the train needs it.
  $75F0  the script interpreter: $FE = arrive, $FD = junction (wait for
         the timer $77), $FF = next cell, everything else = one pixel.
  $7559  the train reached its destination: the slot is freed.

The destination of the train is the station the oracle's route ends at, so
that the train delivers exactly where the route says.  A route that ends
at a closed switch gets a destination that the route never visits.

Usage:
  python3 tools/c64_route_execution.py --level 1
  python3 tools/c64_route_execution.py            # the whole campaign
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from c64_route_oracle import (  # noqa: E402
    DIR_HEADING, cell_of, flat_map, reactive_route, spawn_script,
    station_direction, switch_partner,
)
from c64_route_export import route_of  # noqa: E402
from c64_startup_order import call, depack, prepare  # noqa: E402

MAP_STRIDE = 13
MAP_COLS = 10
MAP_ROWS = 8
SLOTS = 7
# the junction timer $77 is reloaded with $50 after every $FD record, so the
# train waits 80 steps at a junction.  The wait does not change the route,
# so the validation shortens it to one step.
JUNCTION_TIMER = 1
# a train that does not move for this many steps stands still
STUCK_STEPS = 60
# the cells the train drives after the switch was flipped; a train that
# drives in circles is cut at the same cell for both models
TAIL_CELLS = 30
# the longest route of the campaign needs 40 cells, 24 steps each
MAX_STEPS = 4000


def destination_for(route, final, stations, source):
    """The destination of the train for a route of the oracle.

    A route that reaches a station ends there, so the train has to deliver
    exactly at that station.  A route that ends at a closed switch gets a
    station the route never visits, so the train cannot deliver early.
    """
    if final == 'arrive':
        end = tuple(cell_of(route[-1]))
        for index, addr in enumerate(stations):
            if tuple(cell_of(addr)) == end:
                return index
    visited = {tuple(cell_of(i)) for i in route}
    for index, addr in enumerate(stations):
        if tuple(cell_of(addr)) in visited:
            continue
        return index
    # every station is on the route: the source station is safe, the train
    # leaves it on its spawn script and never delivers there
    return source


def run_route(c, station_index, destination):
    """The cells the ORIGINAL code drives a train through.

    Returns the visited map indices and whether the train delivered
    (``arrive``) or stands still at a closed arm (``blocked``).
    """
    c.mem[0x6C22] = destination
    # free every slot so that $6AE5 takes the first one
    for slot in range(SLOTS):
        c.mem[0x6C26 + slot] = 1
    c.X = station_index
    call(c, 0x6AE5)
    slot = next(s for s in range(SLOTS) if c.mem[0x6C26 + s] == 2)

    visited = [c.mem[0xA2 + 4 * slot]]
    previous = visited[0]
    x = c.mem[0x781D + 4 * slot]
    y = c.mem[0x781E + 4 * slot]
    stuck = 0
    final = 'blocked'
    for _ in range(MAX_STEPS):
        c.mem[0x77 + slot] = JUNCTION_TIMER
        call(c, 0x750E)
        index = c.mem[0xA2 + 4 * slot]
        if index != previous:
            visited.append(index)
            previous = index
        now_x = c.mem[0x781D + 4 * slot]
        now_y = c.mem[0x781E + 4 * slot]
        if now_x == x and now_y == y:
            stuck += 1
            if stuck >= STUCK_STEPS:
                final = 'blocked'
                break
        else:
            stuck = 0
            x, y = now_x, now_y
        if c.mem[0x6C26 + slot] != 2:
            # $7559 freed the slot: the train delivered
            final = 'arrive'
            break
    return visited, final


def run_route_with_flip(c, station_index, destination, max_flips=1, cap=0):
    """The cells the ORIGINAL code drives a train through, with the switch
    the train faces flipped once.

    A train that reaches a closed arm waits at the tile boundary.  The
    player flips that switch ($7183) and the train continues through the
    other arm - the original reads the tile code again while the train is
    stopped, so it sees the new state.

    Returns the visited map indices, the map indices of the flipped
    switches and why the run ended.
    """
    c.mem[0x6C22] = destination
    for slot in range(SLOTS):
        c.mem[0x6C26 + slot] = 1
    c.X = station_index
    call(c, 0x6AE5)
    slot = next(s for s in range(SLOTS) if c.mem[0x6C26 + s] == 2)

    visited = [c.mem[0xA2 + 4 * slot]]
    previous = visited[0]
    x = c.mem[0x781D + 4 * slot]
    y = c.mem[0x781E + 4 * slot]
    stuck = 0
    flips = []
    final = 'blocked'
    for _ in range(MAX_STEPS):
        if cap and len(visited) > cap:
            # the train drives in circles: the comparison stops here
            final = 'loop'
            break
        c.mem[0x77 + slot] = JUNCTION_TIMER
        call(c, 0x750E)
        index = c.mem[0xA2 + 4 * slot]
        if index != previous:
            visited.append(index)
            previous = index
        now_x = c.mem[0x781D + 4 * slot]
        now_y = c.mem[0x781E + 4 * slot]
        if now_x == x and now_y == y:
            stuck += 1
            if stuck >= STUCK_STEPS:
                partner = switch_partner(c.mem[0x78E5 + index])
                if not partner or len(flips) >= max_flips:
                    # no switch to flip (a signal) or the budget is used up
                    final = 'blocked'
                    break
                c.mem[0x52] = index
                call(c, 0x7183)      # the original's switch toggle
                flips.append(index)
                stuck = 0
                continue
        else:
            stuck = 0
            x, y = now_x, now_y
        if c.mem[0x6C26 + slot] != 2:
            final = 'arrive'
            break
    return visited, final, flips


def level_report(index, blob, flip=False):
    """The comparison of one level: every station route of the original."""
    c = prepare(index + 1, 1, 0, blob)
    grid = [[c.mem[0x78E5 + row * MAP_STRIDE + col] for col in range(MAP_COLS)]
            for row in range(MAP_ROWS)]
    cells = flat_map(grid)
    stations = list(c.station_addrs)
    rows = []
    for station_index, addr in enumerate(stations):
        tile = cells[addr]
        heading = DIR_HEADING.get(station_direction(tile))
        if flip:
            route, flips, flip_at, final = reactive_route(
                cells, addr, heading, spawn_script(tile), max_flips=1)
            destination = destination_for(route, final, stations, station_index)
            # the comparison covers the route to the first closed arm, the
            # flip and the cells the train drives afterwards; a train that
            # drives in circles is cut at the same cell for both models
            if flip_at:
                cap = min(len(route), flip_at[0] + 1 + TAIL_CELLS)
            else:
                cap = len(route)
            if len(route) > cap:
                route = route[:cap]
                final = 'loop'
            saved = {cell: c.mem[0x78E5 + cell] for cell in flips}
            visited, executed, real_flips = run_route_with_flip(
                c, station_index, destination, cap=cap)
            for cell, code in saved.items():
                c.mem[0x78E5 + cell] = code      # restore the board
        else:
            route, steps, final = route_of(cells, addr, heading, spawn_script(tile))
            destination = destination_for(route, final, stations, station_index)
            visited, executed = run_route(c, station_index, destination)
            flips, real_flips = [], []
        oracle_cells = [list(cell_of(i)) for i in route]
        real_cells = [list(cell_of(i)) for i in visited]
        if flip:
            oracle_cells = oracle_cells[:cap]
            real_cells = real_cells[:cap]
        row = {
            'level': index + 1,
            'station': station_index,
            'cell': list(cell_of(addr)),
            'destination': destination,
            'oracle': oracle_cells,
            'executed': real_cells,
            'oracleFinal': final,
            'executedFinal': executed,
            'same': oracle_cells == real_cells and final == executed,
        }
        if flip:
            row['flips'] = [list(cell_of(i)) for i in flips]
            row['executedFlips'] = [list(cell_of(i)) for i in real_flips]
            row['cap'] = cap
            row['same'] = (row['oracle'] == row['executed'] and
                           flips == real_flips and final == executed)
        rows.append(row)
    return rows


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--level', type=int, default=0,
                    help='one campaign level (1..108), default: all')
    ap.add_argument('--out', default=None, help='write the JSON report here')
    ap.add_argument('--full', action='store_true',
                    help='include every route of the report, not only the mismatches')
    ap.add_argument('--flip', action='store_true',
                    help='flip the switch the train faces, once per route')
    args = ap.parse_args()

    levels = json.loads((ROOT / 'game/src/data/levels.json').read_text())['levels']
    first = args.level - 1 if args.level else 0
    last = args.level if args.level else len(levels)

    rows = []
    digest = hashlib.sha256()
    for index in range(first, last):
        blob = depack(index // 9)
        rows.extend(level_report(index, blob, flip=args.flip))
    for row in rows:
        digest.update(f"{row['level']}:{row['station']}:{row['executedFinal']}:".encode())
        for cell in row['executed']:
            digest.update(f"{cell[0]},{cell[1]};".encode())
        for cell in row.get('executedFlips', []):
            digest.update(f"flip{cell[0]},{cell[1]};".encode())
    report = {
        'levels': len(levels),
        'routes': len(rows),
        'cells': sum(len(r['executed']) for r in rows),
        'mismatch': sum(0 if r['same'] else 1 for r in rows),
        'flips': sum(len(r.get('executedFlips', [])) for r in rows),
        'digest': digest.hexdigest(),
        'rows': rows if args.full else [r for r in rows if not r['same']],
    }
    text = json.dumps(report, separators=(',', ':'))
    if args.out:
        Path(args.out).write_text(text)
    else:
        print(text)


if __name__ == '__main__':
    main()

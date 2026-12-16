#!/usr/bin/env python3
"""Compare the source tile-script routes with the HD graph routes.

The source routes a train with a *tile script interpreter*: the tile code of
the cell decides which arms are connected, and a train that arrives on a
closed arm freezes at the cell boundary.  The HD builds its graph from the
port-mask table at ``$9A21`` and models every three- and four-armed cell as a
switch whose two states are the two wirings of the tile code pair.

This tool walks both models from every station of every campaign level and
reports the first cell where they disagree.  It is the regression that
protects the HD routing against the original.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from c64_route_oracle import (  # noqa: E402
    DIR_HEADING, OPPOSITE_ARM, cell_of, flat_map, load_level_map, port_mask,
    route_cells, spawn_script, station_direction,
)
from c64_startup_order import depack, prepare  # noqa: E402

HD_LEVELS = json.loads((ROOT / 'game/src/data/levels.json').read_text())

# The HD junction model (game/src/game/level.ts) — the two wirings of every
# switch tile, from the ORIGINAL tile table at $C979.
TILE_PAIRS = {
    1: ('E', 'W'), 2: ('N', 'S'),
    3: ('N', 'S'), 4: ('E', 'S'), 5: ('N', 'S'), 6: ('S', 'W'),
    7: ('N', 'S'), 8: ('N', 'E'), 9: ('N', 'S'), 10: ('N', 'W'),
    11: ('E', 'W'), 12: ('S', 'W'), 13: ('E', 'W'), 14: ('N', 'W'),
    15: ('E', 'W'), 16: ('E', 'S'), 17: ('E', 'W'), 18: ('N', 'E'),
}

DIR_OF = {'N': 'N', 'E': 'E', 'S': 'S', 'W': 'W'}
# tile -> the arms the ORIGINAL connects (from the tile scripts)
SOURCE_ARMS = {
    0x01: ('E', 'W'), 0x02: ('N', 'S'), 0x03: ('N', 'S'), 0x04: ('E', 'S'),
    0x05: ('N', 'S'), 0x06: ('S', 'W'), 0x07: ('N', 'S'), 0x08: ('N', 'E'),
    0x09: ('N', 'S'), 0x0A: ('N', 'W'), 0x0B: ('E', 'W'), 0x0C: ('S', 'W'),
    0x0D: ('E', 'W'), 0x0E: ('N', 'W'), 0x0F: ('E', 'W'), 0x10: ('E', 'S'),
    0x11: ('E', 'W'), 0x12: ('N', 'E'), 0x13: ('E', 'W'), 0x14: ('N', 'S'),
    0x15: ('E', 'S'), 0x16: ('S', 'W'), 0x17: ('N', 'E'), 0x18: ('N', 'W'),
    0x19: (), 0x1A: ('E', 'W'), 0x1B: (), 0x1C: ('N', 'S'), 0x1D: ('E', 'W'),
    0x1E: ('E',), 0x1F: ('N',), 0x20: ('W',), 0x21: ('S',),
}

ARM_VECTORS = {'N': (0, -1), 'E': (1, 0), 'S': (0, 1), 'W': (-1, 0)}


def board_grid(level_index: int):
    """The source tile grid of a campaign level (10 columns, 8 rows)."""
    group, level_in_group = divmod(level_index, 9)
    blob = depack(group)
    cpu = prepare(level_index + 1, 0, 0, blob)
    return load_level_map(cpu), cpu


def hd_board_name(level_index: int) -> str:
    return HD_LEVELS['levels'][level_index]['board']


def build_hd_graph(grid):
    """Vertices, arms and the junction pairings of the HD model."""
    arms = {}
    for r in range(8):
        for c in range(10):
            mask = port_mask(grid[r][c])
            cell_arms = []
            for bit, name in ((1, 'N'), (2, 'E'), (4, 'S'), (8, 'W')):
                if mask & bit:
                    cell_arms.append(name)
            arms[(c, r)] = cell_arms
    junctions = {}
    for cell, cell_arms in arms.items():
        tile = grid[cell[1]][cell[0]]
        if len(cell_arms) == 3:
            initial = TILE_PAIRS.get(tile)
            partner = TILE_PAIRS.get(tile + 1 if tile % 2 == 1 else tile - 1)
            if initial and partner and all(a in cell_arms for a in initial + partner):
                junctions[cell] = [initial, partner]
                continue
        if len(cell_arms) == 4:
            initial = TILE_PAIRS.get(tile)
            partner = TILE_PAIRS.get(tile + 1 if tile % 2 == 1 else tile - 1)
            if initial and partner:
                junctions[cell] = [initial, partner]
                continue
        junctions[cell] = None
    return arms, junctions


def hd_route(grid, start, limit=200):
    """Walk the HD model from a station cell, mirroring Engine.arriveVertex.

    The HD graph only has an edge when both cells agree on the port, so the
    walk follows the edges.  Returns ``(cells, blocked)`` where ``blocked``
    is the cell the walk got stuck on (a closed switch arm) or ``None``.
    """
    arms, junctions = build_hd_graph(grid)

    def edge_arm(cell, arm):
        """The neighbour of ``cell`` through ``arm`` when the port agrees."""
        dx, dy = ARM_VECTORS[arm]
        nxt = (cell[0] + dx, cell[1] + dy)
        if not (0 <= nxt[0] < 10 and 0 <= nxt[1] < 8):
            return None
        if OPPOSITE_ARM[arm] not in arms[nxt]:
            return None
        return nxt

    route = [start]
    cell = start
    entry = None
    blocked = None
    for _ in range(limit):
        here = arms[cell]
        pairing = junctions.get(cell)
        exit_arm = None
        if pairing is not None:
            state = pairing[0]
            if entry is not None and entry not in state:
                blocked = cell
                break
            candidate = state[0] if state[0] != entry else state[1]
            if edge_arm(cell, candidate) is not None:
                exit_arm = candidate
            else:
                blocked = cell
                break
        else:
            candidates = [a for a in here if a != entry]
            if entry is None:
                candidates = list(here)
            for arm in candidates:
                if edge_arm(cell, arm) is not None:
                    exit_arm = arm
                    break
            if exit_arm is None:
                blocked = cell
                break
        nxt = edge_arm(cell, exit_arm)
        route.append(nxt)
        entry = OPPOSITE_ARM[exit_arm]
        cell = nxt
    return route, blocked


def source_route(cells, index, heading, script, limit=200):
    out = []
    for i in route_cells(cells, index, heading, script, limit):
        out.append(cell_of(i))
    return out


def compare(source, hd):
    """Compare the two walks cell by cell.

    ``source`` is the list of cells the original visits, ``hd`` the tuple
    ``(cells, blocked)`` of the HD model.  A walk that ends on a closed arm
    is reported as a mismatch when the two models stop in different cells.
    """
    hd_cells, blocked = hd
    n = min(len(source), len(hd_cells))
    for i in range(n):
        if source[i] != hd_cells[i]:
            return False, i, source[i], hd_cells[i]
    if len(source) != len(hd_cells):
        return False, n, (source[n] if len(source) > n else None), \
            (hd_cells[n] if len(hd_cells) > n else None)
    return True, n, None, None


def main():
    levels = HD_LEVELS['levels']
    board_cache = {}
    rows = []
    for index in range(len(levels)):
        grid, cpu = board_grid(index)
        cells = flat_map(grid)
        addrs = list(cpu.station_addrs)
        arms, junctions = build_hd_graph(grid)
        for station_no, addr in enumerate(addrs):
            tile = cells[addr]
            direction = station_direction(tile)
            heading = DIR_HEADING.get(direction)
            src = source_route(cells, addr, heading, spawn_script(tile))
            hd = hd_route(grid, cell_of(addr))
            same, at, a, b = compare(src, hd)
            rows.append({
                'level': index + 1,
                'name': levels[index]['name'],
                'board': levels[index]['board'],
                'station': station_no,
                'cell': list(cell_of(addr)),
                'tile': tile,
                'same': same,
                'at': at,
                'sourceCell': list(a) if a else None,
                'hdCell': list(b) if b else None,
                'source': [list(c) for c in src],
            })
    bad = [r for r in rows if not r['same']]
    print(json.dumps({'total': len(rows), 'mismatch': len(bad),
                      'rows': bad[:20]}, separators=(',', ':')))


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Export the source routes of the original LOCOMOTION.

The original routes a train with a *tile script interpreter*: the tile code
of the map cell decides which arms are connected and a script walks the
train from cell to cell.  This tool runs that interpreter over every station
of every campaign level and writes the result as JSON.

The state of a switch is the tile code in the map window: the toggle at
``$718B`` reads the code of the clicked cell, looks up the other state in
the partner table at ``$6D10`` and writes it back into ``$78E5``.  A
configuration is therefore nothing but a set of map cells whose code has
been replaced by its partner, and this tool exports the routes of several
configurations per level:

* the initial configuration,
* one configuration per switch of the level (that switch in its other
  state),
* one configuration with every switch of the level in its other state,
* one deterministic pseudo random configuration per level.

Output:

    {
      "levels": [
        {"level": 1, "board": "A1",
         "grid": [[tile, ...8 rows of 10...]],
         "tiles": {"3": {"mask": 7, "arms": ["N","E","S"], "kind": "switch",
                         "partner": 4, "wiring": [["N","S"],["S","N"]],
                         "partner_wiring": [["E","S"],["S","E"]]}},
         "switches": [[col, row], ...],
         "configs": [
           {"flipped": [], "kind": "initial",
            "stations": [{"index": 0, "cell": [col, row], "tile": 31,
                          "route": [[col, row], ...],
                          "steps": [{"cell": [col, row], "tile": 31,
                                     "heading": 6, "entry": null,
                                     "exit": "W", "event": "next"}, ...],
                          "final": "arrive" | "blocked" | "wait"}]}
         ]}
      ]
    }

``route`` holds the map cells the train visits, starting at the station
cell.  ``steps`` holds one record per visited cell and describes what the
original's script did there:

* ``entry`` -- the arm the train came in through (``null`` in the first
  cell: the train spawns there), ``exit`` -- the arm it leaves through
  (``null`` when it stays).
* ``event`` -- ``next`` (the script carried an ``$FF`` record and the train
  moved on), ``arrive`` (an ``$FE`` record: the train reached a platform),
  ``blocked`` (the cell has no script for the arriving heading: the arm is
  closed, so the train waits at the cell boundary) or ``wait`` (the script
  exists but carries no ``$FF`` record: the train runs out of route records
  and stays in the cell).

``tiles`` describes the tile codes of the level: the port mask at ``$9A21``,
the arms the ROM's tile scripts connect (``wiring``) and the other state of
a switch (``partner`` / ``partner_wiring`` from the table at ``$6D10``).
The ``kind`` separates the five tile families of the campaign:

* ``empty``   -- no ports at all (background),
* ``track``   -- a plain straight or corner piece,
* ``switch``  -- a three- or four-armed cell with two states,
* ``signal``  -- a simple stop signal (``$19``/``$1A``/``$1B``/``$1C``),
* ``station`` -- a platform (``$1E``..``$21``).

The consumer is ``game/tools/c64-route-parity-test.ts``, which checks the
routes against the HD graph built by ``game/src/game/level.ts``.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from c64_route_oracle import (  # noqa: E402
    DELTA_OF_DIR, DIR_E, DIR_HEADING, DIR_N, DIR_S, DIR_W, HEADING_DIR,
    OPPOSITE_ARM, cell_of, flat_map, port_mask, script_for, source_wiring,
    spawn_script, station_direction, switch_partner,
)
from c64_startup_order import depack, prepare  # noqa: E402

HD_LEVELS = json.loads((ROOT / 'game/src/data/levels.json').read_text())
MAP_ROWS = 8
MAP_COLS = 10

ARM_OF_DIR = {DIR_N: 'N', DIR_E: 'E', DIR_S: 'S', DIR_W: 'W'}
DIR_OF_ARM = {v: k for k, v in ARM_OF_DIR.items()}
# the arms the ROM connects in a tile, sorted for a stable comparison
ARM_ORDER = ('N', 'E', 'S', 'W')
# the tile codes of the two simple stop signals of the original
SIGNAL_CODES = (0x19, 0x1A, 0x1B, 0x1C)


def board_grid(level_index: int):
    """The source tile grid of a campaign level (10 columns, 8 rows)."""
    group, level_in_group = divmod(level_index, 9)
    blob = depack(group)
    cpu = prepare(level_index + 1, 0, 0, blob)
    grid = [[cpu.mem[0x78E5 + row * 13 + col] for col in range(MAP_COLS)]
            for row in range(MAP_ROWS)]
    return grid, cpu


def tile_info(tile: int) -> dict:
    """Everything the ROM says about one tile code."""
    mask = port_mask(tile)
    arms = [a for a in ARM_ORDER if mask & DIR_OF_ARM[a]]
    partner = switch_partner(tile)
    wiring = [[entry, exit] for entry, exit in source_wiring(tile)]
    if mask == 0:
        kind = 'empty'
    elif 0x1E <= tile <= 0x21:
        kind = 'station'
    elif tile in SIGNAL_CODES:
        kind = 'signal'
    elif partner and partner != tile:
        kind = 'switch'
    else:
        kind = 'track'
    info = {
        'tile': tile,
        'mask': mask,
        'arms': arms,
        'kind': kind,
        'partner': partner,
        'wiring': wiring,
    }
    if kind == 'switch':
        info['partner_wiring'] = [[e, x] for e, x in source_wiring(partner)]
    if kind == 'signal':
        info['partner_wiring'] = [[e, x] for e, x in source_wiring(partner)]
    if kind == 'signal':
        # $19/$1B are the closed states, $1A/$1C the open ones: a closed
        # signal has no script at all, an open one passes the train.
        info['closed'] = not wiring
    return info


def route_of(cells, index, heading, script=None, limit=400):
    """The visited cells, the per-cell events and why the route stops.

    Mirrors ``c64_route_oracle.route_cells`` but keeps the events of
    every cell, so the caller can tell a delivery from a closed arm.
    """
    route = []
    steps = []
    final = 'blocked'
    for _ in range(limit):
        tile = cells[index]
        if script is None:
            script = script_for(tile, heading)
        travel = ARM_OF_DIR[HEADING_DIR[heading]]
        entry = OPPOSITE_ARM[travel] if steps else None
        cell = list(cell_of(index))
        if script is None:
            # no script for this heading: the arm is closed, the train waits
            route.append(index)
            steps.append({'cell': cell, 'tile': tile, 'heading': heading,
                          'entry': entry, 'exit': None, 'event': 'blocked'})
            final = 'blocked'
            break
        exit_arm = None
        event = 'wait'
        delta = 0
        for op in script:
            if op[0] == 'next':
                delta = op[1] - 256 if op[1] > 127 else op[1]
                for direction, value in DELTA_OF_DIR.items():
                    if value == delta:
                        exit_arm = ARM_OF_DIR[direction]
                        break
                event = 'next'
                break
            if op[0] == 'arrive':
                # the platform is in the middle of the cell: the train pulls
                # in, stops and reverses out through the arm it came from
                exit_arm = entry
                event = 'arrive'
                break
        route.append(index)
        steps.append({'cell': cell, 'tile': tile, 'heading': heading,
                      'entry': entry, 'exit': exit_arm, 'event': event})
        if event != 'next':
            final = 'arrive' if event == 'arrive' else 'wait'
            break
        index = (index + delta) & 0xFF
        heading = op[2]
        script = None
    else:
        # the train never left the map: it drives in circles
        final = 'loop'
    return route, steps, final


def random_config(switches, level_index: int):
    """A deterministic pseudo random subset of the switches of the level."""
    # a small linear congruential generator, seeded by the level number
    seed = (level_index * 1103515245 + 12345) & 0x7FFFFFFF
    out = []
    for cell in switches:
        seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF
        if (seed >> 16) % 3 == 0:
            out.append(list(cell))
    return out


def level_configs(level_index: int, grid, cpu):
    """Every switch configuration of one level and its station routes."""
    cells = flat_map(grid)
    tiles = {}
    for row in grid:
        for tile in row:
            if tile not in tiles:
                tiles[str(tile)] = tile_info(tile)
    switches = [(c, r) for r in range(MAP_ROWS) for c in range(MAP_COLS)
                if tiles[str(grid[r][c])]['kind'] in ('switch', 'signal')]

    stations = []
    for station_no, addr in enumerate(cpu.station_addrs):
        tile = cells[addr]
        direction = station_direction(tile)
        heading = DIR_HEADING.get(direction)
        stations.append((station_no, addr, tile, heading))

    configs = []

    def run(flipped, kind):
        """The routes of every station with ``flipped`` in the other state."""
        effective = list(cells)
        for c, r in flipped:
            index = r * 13 + c
            effective[index] = switch_partner(effective[index])
        out = []
        for station_no, addr, tile, heading in stations:
            route, steps, final = route_of(effective, addr, heading,
                                           spawn_script(tile))
            out.append({
                'index': station_no,
                'cell': list(cell_of(addr)),
                'tile': tile,
                'route': [list(cell_of(i)) for i in route],
                'steps': steps,
                'final': final,
            })
        configs.append({'flipped': [list(c) for c in flipped], 'kind': kind,
                        'stations': out})

    run([], 'initial')
    for cell in switches:
        run([cell], 'single')
    run(switches, 'all')
    run(random_config(switches, level_index), 'random')
    return tiles, switches, configs


def main() -> None:
    out_path = None
    args = sys.argv[1:]
    if args and args[0] == '--out':
        out_path = Path(args[1])
        args = args[2:]
    if args:
        raise SystemExit(f'unknown argument: {args[0]}')

    levels = HD_LEVELS['levels']
    out = []
    for index in range(len(levels)):
        grid, cpu = board_grid(index)
        tiles, switches, configs = level_configs(index, grid, cpu)
        out.append({
            'level': index + 1,
            'board': levels[index]['board'],
            'grid': grid,
            'tiles': tiles,
            'switches': [list(c) for c in switches],
            'configs': configs,
        })
    text = json.dumps({'levels': out}, separators=(',', ':'))
    if out_path is None:
        print(text)
    else:
        out_path.write_text(text)


if __name__ == '__main__':
    main()

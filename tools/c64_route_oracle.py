#!/usr/bin/env python3
"""Source-accurate route oracle for the original LOCOMOTION.

The original game routes trains with a *tile script interpreter*, not with a
graph search.  Every tile code owns an eight byte table entry with four
direction scripts; a train that enters a cell executes the script of its
current heading and the script walks the train along the track until the next
map cell, where an ``$FF`` record carries the map index delta and the new
heading.

This module reproduces that walk exactly and compares it with the graph the
HD engine builds from the port-mask table at ``$9A21``.

Key facts (all addresses in the unpacked original image):

* the map window ``$78E5`` holds eight rows of ten columns with a stride of
  thirteen bytes, so a map index is ``row * 13 + column``;
* ``$C768``/``$C7D0`` hold the pixel origin of every one of the 104 slots,
  which confirms the 13 byte stride and the 8x13 slot space;
* the tile table lives at ``$C979`` (eight bytes per tile) and the 16 bit
  offsets of those entries live at ``$6D3A``;
* the four script pointers of an entry sit at byte offsets 0/2/4/6 and the
  heading byte stored per robot in ``$A3`` selects the slot directly
  (0 = down, 2 = left, 4 = up, 6 = right);
* an ``$FF`` record advances the map index by an *unsigned* delta (mod 256)
  and stores the new heading byte verbatim;
* ``$FD`` is a one byte junction record: the train waits for the per-train
  timer ``$77`` and then continues with the same script;
* ``$FE`` marks the station platform in the middle of a station cell: the
  train is delivered when the station matches its destination and then
  reverses out of the siding;
* the tile codes of a switch come in pairs with an identical port mask but a
  different wiring; ``$6D10`` maps a code onto its partner.

The station spawn scripts live in the table at ``$C953``/``$C957`` (indexed by
the station tile code) and the station platform scripts live in the tile table
itself.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from c64_tile_scripts import (  # noqa: E402
    HEADING_NAME, HEADINGS, MEMORY, OP_ARRIVE, OP_JUNCTION, OP_NEXT,
    decode_script, tile_slots,
)

MAP_WINDOW = 0x78E5
MAP_ROWS = 8
MAP_COLS = 10
MAP_STRIDE = 13
MAP_SLOTS = MAP_ROWS * MAP_STRIDE

SPAWN_TABLE_LOW = 0xC957      # low byte of the spawn script pointer
SPAWN_TABLE_HIGH = 0xC953     # high byte of the spawn script pointer
PORT_MASK = 0x9A21            # tile code -> open port bits
SWITCH_PARTNER = 0x6D10       # tile code -> the code of its other state

DIR_N, DIR_E, DIR_S, DIR_W = 1, 2, 4, 8
# heading byte -> travel direction
HEADING_DIR = {0: DIR_S, 2: DIR_W, 4: DIR_N, 6: DIR_E}
DIR_HEADING = {v: k for k, v in HEADING_DIR.items()}
# the slot a train uses when it enters a cell travelling in a direction
SLOT_FOR_DIR = {DIR_S: 0, DIR_W: 2, DIR_N: 4, DIR_E: 6}
# the direction a train leaves a cell when it enters travelling in a direction
# (read from the script masks)
DIR_VECTORS = {DIR_N: (0, -1), DIR_E: (1, 0), DIR_S: (0, 1), DIR_W: (-1, 0)}


def slot_exit_direction(slot: int):
    """Direction a train travels when it enters a cell in ``slot``.

    The slot is the byte offset of the script inside the tile table entry.
    The travel direction follows from the first movement mask of the script.
    """
    address = tile_slots_address(slot)
    if address is None:
        return None
    script = decode_script(address)
    for op in script:
        if op[0] == 'move':
            mask = op[1]
            if mask:
                for bit in (DIR_N, DIR_E, DIR_S, DIR_W):
                    if mask & bit:
                        return bit
            return None
        if op[0] in ('next', 'arrive', 'junction'):
            return None
    return None


def tile_slots_address(tile: int):
    base = 0xC979 + 8 * tile
    return MEMORY[base], MEMORY[base + 1]


def script_for(tile: int, heading: int):
    """Decoded script of ``tile`` for ``heading`` (None when the slot is empty)."""
    base = 0xC979 + 8 * tile
    lo = MEMORY[base + heading]
    hi = MEMORY[base + heading + 1]
    address = (hi << 8) | lo
    if address == 0:
        return None
    return decode_script(address)


def spawn_script(tile: int):
    """Script a train uses when it spawns on a station of ``tile`` code."""
    lo = MEMORY[SPAWN_TABLE_LOW + tile]
    hi = MEMORY[SPAWN_TABLE_HIGH + tile]
    address = (hi << 8) | lo
    if address == 0:
        return None
    return decode_script(address)


def port_mask(tile: int) -> int:
    return MEMORY[PORT_MASK + tile] if tile < 0x40 else 0


def switch_partner(tile: int) -> int:
    if tile >= 0x40:
        return 0
    return MEMORY[SWITCH_PARTNER + tile]


def cell_of(index: int):
    """(column, row) of a map slot."""
    return index % MAP_STRIDE, index // MAP_STRIDE


def index_of(col: int, row: int) -> int:
    return row * MAP_STRIDE + col


def station_direction(tile: int):
    """Travel direction a train uses when it enters a station cell."""
    for heading in HEADINGS:
        script = script_for(tile, heading)
        if script is None:
            continue
        for op in script:
            if op[0] == 'move':
                return HEADING_DIR[heading]
            if op[0] == 'arrive':
                return HEADING_DIR[heading]
    return None


# travel direction -> the arm the train leaves through
EXIT_ARM = {DIR_S: 'S', DIR_W: 'W', DIR_N: 'N', DIR_E: 'E'}
OPPOSITE_ARM = {'N': 'S', 'S': 'N', 'E': 'W', 'W': 'E'}
# the signed map-index delta of every travel direction (13 byte row stride)
DELTA_OF_DIR = {DIR_E: 1, DIR_W: -1, DIR_S: MAP_STRIDE, DIR_N: -MAP_STRIDE}


def source_wiring(tile: int):
    """The arms the ORIGINAL connects in one tile.

    Returns a list of ``(entry arm, exit arm)`` pairs.  A train that enters
    the cell through ``entry arm`` leaves it through ``exit arm``.  A station
    tile reverses on the same arm, so its pair has the same arm twice.
    """
    pairs = []
    for heading in HEADINGS:
        script = script_for(tile, heading)
        if script is None:
            continue
        travel = HEADING_DIR[heading]
        entry = OPPOSITE_ARM[EXIT_ARM[travel]]
        exit_arm = None
        for op in script:
            if op[0] == 'next':
                delta = op[1] - 256 if op[1] > 127 else op[1]
                for direction, value in DELTA_OF_DIR.items():
                    if value == delta:
                        exit_arm = EXIT_ARM[direction]
                        break
                break
            if op[0] == 'arrive':
                # the platform is in the middle of the cell: the train pulls
                # in, stops and reverses out through the arm it came from
                exit_arm = entry
                break
        if exit_arm:
            pairs.append((entry, exit_arm))
    return pairs


def walk(map_cells, start_index, heading, script=None, limit=400):
    """Walk the tile scripts and return the visited cells.

    Returns a list of dictionaries with the map index, the heading, the tile
    code, the pixel position and the events that happened in the cell.
    """
    index = start_index
    route = []
    for _ in range(limit):
        tile = map_cells[index]
        if script is None:
            script = script_for(tile, heading)
        if script is None:
            route.append({'index': index, 'heading': heading, 'tile': tile,
                          'stuck': True})
            break
        events = []
        moved = False
        for op in script:
            if op[0] == 'move':
                continue
            if op[0] == 'junction':
                events.append('junction')
                continue
            if op[0] == 'arrive':
                events.append('arrive')
                continue
            if op[0] == 'next':
                index = (index + op[1]) & 0xFF
                heading = op[2]
                moved = True
                break
        route.append({'index': index if not moved else index,
                      'entered': index, 'heading': heading, 'tile': tile,
                      'events': events})
        if not moved:
            break
        script = None
    return route


def reactive_route(map_cells, start_index, heading, script=None, limit=600,
                   max_flips=4):
    """The cells a train visits when the player flips the switch it faces.

    This is the core mechanic of the original: a train that reaches a
    closed arm waits at the tile boundary, the player flips that switch
    and the train continues through the other arm.  The original reads
    the tile code again whenever the train is stopped, so the switch
    state is seen at the moment the train needs it.

    Returns the visited map indices, the map indices of the flipped
    switches, the positions of the flips in the visited list and why the
    walk stopped (``arrive``, ``blocked``, ``loop``).
    """
    effective = list(map_cells)
    visited = []
    flips = []
    flip_at = []
    index = start_index
    for _ in range(limit):
        tile = effective[index]
        if script is None:
            script = script_for(tile, heading)
        if not visited or visited[-1] != index:
            visited.append(index)
        if script is None:
            # a closed arm: the train waits, the player flips the switch
            partner = switch_partner(tile)
            if not partner or len(flips) >= max_flips:
                return visited, flips, flip_at, 'blocked'
            effective[index] = partner
            flips.append(index)
            flip_at.append(len(visited) - 1)
            script = None
            continue
        moved = False
        for op in script:
            if op[0] == 'next':
                index = (index + op[1]) & 0xFF
                heading = op[2]
                moved = True
                break
        if not moved:
            # the script ends with the arrival at a station
            return visited, flips, flip_at, 'arrive'
        script = None
    return visited, flips, flip_at, 'loop'


def route_cells(map_cells, start_index, heading, script=None, limit=400):
    """Plain list of the map indices a train visits."""
    cells = []
    index = start_index
    for _ in range(limit):
        tile = map_cells[index]
        if script is None:
            script = script_for(tile, heading)
        if script is None:
            cells.append(index)
            break
        moved = False
        for op in script:
            if op[0] == 'next':
                cells.append(index)
                index = (index + op[1]) & 0xFF
                heading = op[2]
                moved = True
                break
        if not moved:
            cells.append(index)
            break
        script = None
    return cells


def load_level_map(cpu):
    """Read the 8x10 tile grid out of a loaded source image."""
    grid = []
    for row in range(MAP_ROWS):
        grid.append([cpu.mem[MAP_WINDOW + row * MAP_STRIDE + col]
                     for col in range(MAP_COLS)])
    return grid


def flat_map(grid):
    """Flatten a grid into the 104 slot map the interpreter sees."""
    cells = [0] * MAP_SLOTS
    for row in range(MAP_ROWS):
        for col in range(MAP_COLS):
            cells[row * MAP_STRIDE + col] = grid[row][col]
    return cells


def main() -> None:
    from c64_station_audit import call, depack
    from emu6502 import CPU

    group, level_in_group = 0, 0
    if len(sys.argv) > 1:
        level = int(sys.argv[1])
        group, level_in_group = divmod(level - 1, 9)
    blob = depack(group)
    cpu = CPU(MEMORY)
    cpu.mem[1] = 0x36
    cpu.mem[0x7B00:0x7CC8] = blob[0x7B00:0x7CC8]
    record = 0x7BF0 + 24 * level_in_group
    words = [cpu.mem[record + 2 * i + 1] for i in range(8)]
    for addr, value in zip([0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19],
                           [words[0], words[1], words[3], words[4],
                            words[5], words[6], words[7]]):
        cpu.mem[addr] = value
    cpu.mem[0x20] = 0
    call(cpu, 0x6909)
    grid = load_level_map(cpu)
    cells = flat_map(grid)
    count = cpu.mem[0x6C23] + 1
    addrs = [cpu.mem[0x6C92 + i] for i in range(count)]
    print(json.dumps({
        'grid': grid,
        'stations': [{'index': a, 'cell': list(cell_of(a)),
                      'tile': cells[a],
                      'direction': station_direction(cells[a])}
                     for a in addrs],
    }, separators=(',', ':')))
    for entry in addrs:
        tile = cells[entry]
        direction = station_direction(tile)
        heading = DIR_HEADING.get(direction)
        print(f'-- station index {entry} cell {cell_of(entry)} tile ${tile:02X} '
              f'entry {HEADING_NAME.get(heading)}')
        script = spawn_script(tile)
        print(f'   spawn script {script}')
        print('   cells:', [cell_of(i) for i in
                            route_cells(cells, entry, heading, script)])


if __name__ == '__main__':
    main()

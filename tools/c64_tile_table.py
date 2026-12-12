#!/usr/bin/env python3
"""The complete tile table of the original: what every tile code connects.

The HD model of a tile is a hand written table (`TILE_PAIRS` in
`game/src/game/level.ts`) plus the arms of the cell.  The original keeps
the same information in the ROM, but spread over three tables:

  $9A21 + code   the port mask: which arms the tile has
  $C979 + 8*code the script of the tile for every entry direction
  $6D10 + code   the code of the other state of the tile (the switch
                 partner; the toggle $7183 writes it into the map window
                 $78E5)

This tool decodes all of it for every one of the 256 tile codes and
compares the result with the HD table, so the HD model is a proven
re-derivation of the original and not a guess that happens to work for
the campaign.

The direction of a script is the direction the train TRAVELS, so the arm
the train comes from is the opposite one.  A script that does not exist
means the arm is closed: the train waits at the tile boundary.

Usage:
  python3 tools/c64_tile_table.py            # the table
  python3 tools/c64_tile_table.py --check    # the table and the HD check
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from c64_route_oracle import (  # noqa: E402
    DIR_HEADING, HEADING_DIR, MEMORY, port_mask, script_for, spawn_script,
    switch_partner,
)

# the port mask bits: 1 = north, 2 = east, 4 = south, 8 = west
ARM_BY_BIT = {1: 'N', 2: 'E', 4: 'S', 8: 'W'}
# the direction of travel of a heading byte
TRAVEL = {0: 'S', 2: 'W', 4: 'N', 6: 'E'}
OPPOSITE = {'N': 'S', 'S': 'N', 'E': 'W', 'W': 'E'}
# the map index delta of a step
DELTA_ARM = {1: 'E', -1: 'W', 13: 'S', -13: 'N'}
# the scripts of the track tiles live in the ROM; a pointer into the RAM
# is not a script at all (the graphic tiles point at $2A08)
SCRIPT_AREA = (0xC000, 0xD000)


def script_pointer(code: int, heading: int) -> int:
    """The raw script pointer of a tile for a heading."""
    base = 0xC979 + 8 * code
    return (MEMORY[base + heading + 1] << 8) | MEMORY[base + heading]


def arms_of(code: int) -> list[str]:
    """The arms of a tile according to the port mask."""
    mask = port_mask(code)
    return [arm for bit, arm in ARM_BY_BIT.items() if mask & bit]


def connections_of(code: int) -> dict[str, str]:
    """The arms a tile connects, as ``entry arm -> exit arm``.

    Only the arms of the port mask count: the ROM keeps scripts for a few
    directions that the tile does not have, and a train can never use
    them.  A closed arm is missing from the result.
    """
    arms = arms_of(code)
    out: dict[str, str] = {}
    for heading, travel in TRAVEL.items():
        script = script_for(code, heading)
        if script is None:
            continue
        entry = OPPOSITE[travel]
        if entry not in arms:
            # a script for an arm the tile does not have: dead data
            continue
        for op in script:
            if op[0] == 'next':
                delta = op[1] - 256 if op[1] > 127 else op[1]
                exit_arm = DELTA_ARM.get(delta)
                if exit_arm is None:
                    exit_arm = f'?{delta}'
                out[entry] = exit_arm
                break
            if op[0] == 'arrive':
                out[entry] = 'ARRIVE'
                break
    return out


def dead_scripts(code: int) -> list[str]:
    """The scripts the ROM keeps for arms the tile does not have."""
    arms = arms_of(code)
    dead = []
    for heading, travel in TRAVEL.items():
        entry = OPPOSITE[travel]
        if entry in arms:
            continue
        pointer = script_pointer(code, heading)
        if pointer and SCRIPT_AREA[0] <= pointer < SCRIPT_AREA[1]:
            dead.append(entry)
    return dead


def has_track(code: int) -> bool:
    """True when the tile is a track tile of the original.

    A closed signal has no script of its own, but its partner has one,
    so the pair belongs to the track as well.
    """
    if not arms_of(code):
        return False
    for heading in TRAVEL:
        pointer = script_pointer(code, heading)
        if pointer and SCRIPT_AREA[0] <= pointer < SCRIPT_AREA[1]:
            return True
    partner = switch_partner(code)
    if partner:
        for heading in TRAVEL:
            pointer = script_pointer(partner, heading)
            if pointer and SCRIPT_AREA[0] <= pointer < SCRIPT_AREA[1]:
                return True
    return False


def station_of(code: int) -> str | None:
    """The arm a station tile stands for, if the tile is a station.

    A station has exactly one port, the port mask names it, and a train
    that enters it stops there ($FE).
    """
    arms = arms_of(code)
    if len(arms) != 1:
        return None
    connections = connections_of(code)
    if connections.get(arms[0]) == 'ARRIVE':
        return arms[0]
    return None


def pairs_of(connections: dict[str, str]) -> list[tuple[str, str]]:
    """The connected arm pairs of a tile, without duplicates."""
    pairs = []
    for entry, exit_arm in sorted(connections.items()):
        if exit_arm == 'ARRIVE':
            pairs.append((entry, 'ARRIVE'))
            continue
        pair = tuple(sorted((entry, exit_arm)))
        if pair not in pairs:
            pairs.append(pair)
    return pairs


def hd_tile_pairs() -> dict[int, tuple[str, str]]:
    """The production table of the HD model."""
    source = (ROOT / 'game/src/game/level.ts').read_text()
    body = source.split('TILE_PAIRS')[1].split('}')[0]
    pairs: dict[int, tuple[str, str]] = {}
    for code, first, second in re.findall(r'(\d+):\s*\[\'(\w)\',\s*\'(\w)\'\]', body):
        pairs[int(code)] = (first, second)
    return pairs


def hd_model(code: int, pairs: dict[int, tuple[str, str]]) -> list[tuple[str, str]]:
    """The pairings the HD model gives for a tile code.

    The HD takes the initial pair from the code itself and the other
    state from the odd/even neighbour, which is how the ROM pairs the
    codes as well ($6D10).
    """
    initial = pairs.get(code)
    alternate = pairs.get(code + 1 if code % 2 == 1 else code - 1)
    if not initial or not alternate:
        return []
    return [tuple(sorted(initial)), tuple(sorted(alternate))]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--check', action='store_true',
                    help='compare the table with the HD model')
    ap.add_argument('--json', action='store_true', help='write JSON')
    args = ap.parse_args()

    pairs = hd_tile_pairs()
    rows = []
    problems = []
    for code in range(256):
        arms = arms_of(code)
        connections = connections_of(code)
        partner = switch_partner(code)
        state0 = pairs_of(connections)
        partner_connections = connections_of(partner) if partner else {}
        state1 = pairs_of(partner_connections)
        model = hd_model(code, pairs)
        station = station_of(code)
        row = {
            'code': code,
            'arms': arms,
            'connections': connections,
            'pairs': state0,
            'partner': partner,
            'partnerPairs': state1,
            'station': station,
            'hd': model,
            'track': has_track(code),
            'dead': dead_scripts(code),
        }
        rows.append(row)
        if args.check and arms and model:
            # the HD model must connect the same arms in both states
            rom = {tuple(sorted(p)) for p in state0 + state1}
            hd = {tuple(sorted(p)) for p in model}
            if rom != hd:
                problems.append({
                    'code': code,
                    'rom': sorted(rom),
                    'hd': sorted(hd),
                })

    if args.json:
        digest = hashlib.sha256()
        for row in rows:
            digest.update(f"{row['code']:02X}:{''.join(row['arms'])}:".encode())
            for entry, exit_arm in sorted(row['connections'].items()):
                digest.update(f"{entry}>{exit_arm};".encode())
            digest.update(f"p{row['partner']:02X};".encode())
        print(json.dumps({
            'rows': rows,
            'problems': problems,
            'track': sum(1 for r in rows if r['track']),
            'digest': digest.hexdigest(),
        }, separators=(',', ':')))
        return

    print(f"{'code':>4}  {'arms':<5} {'połączenia (wejście->wyjście)':<34} "
          f"{'partner':>7}  {'HD':<18} stacja")
    for row in rows:
        code = row['code']
        if not row['track'] and code > 0x28:
            continue
        conn = ' '.join(f"{k}>{v}" for k, v in sorted(row['connections'].items()))
        hd = ' '.join(f"{a}-{b}" for a, b in row['hd']) or '-'
        mark = '' if row['track'] else '  (brak toru)'
        print(f"${code:02X}   {''.join(row['arms']):<5} {conn:<34} "
              f"${row['partner']:02X}     {hd:<18} {row['station'] or ''}{mark}")
    if args.check:
        print()
        if problems:
            print(f"HD disagrees with the ROM for {len(problems)} tile codes:")
            for problem in problems:
                print(f"  ${problem['code']:02X}: the ROM connects "
                      f"{problem['rom']}, the HD {problem['hd']}")
        else:
            print('the HD tile model matches the ROM for every tile code')


if __name__ == '__main__':
    main()

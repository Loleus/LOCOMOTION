#!/usr/bin/env python3
"""Trace the real 6502 position of a train across every open tile entry.

``c64_tile_duration_oracle.py`` counts how many ticks a tile takes.  This
one records *where the train is on each of those ticks*, which is what
the HD engine actually has to reproduce: one original pixel per logic
tick, with the exact per-tick step of the tile script.

The original moves the sprite by one pixel per logic tick (``$7613``..``$7628``
walk the four direction bits of the script byte) and writes the animation
frame into ``$70,X`` (``$7631``).  A straight tile is 24 steps of one pixel,
a right-angle curve is 15 steps, and the curve mixes diagonal steps
(``$0C`` = right-down) with single-axis ones -- that mix is the visible
"diagonal" motion of the original and must appear in the HD trace, not
just the total number of ticks.

Usage:
  python3 tools/c64_tile_trace_oracle.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU

MEMORY = (Path(__file__).resolve().parent / 'unpacked_game.bin').read_bytes()


def trace(tile, entry):
    """Positions after each movement tick across one tile entry."""
    base = 0xC979 + (MEMORY[0x6D3A + tile * 2] | MEMORY[0x6D3B + tile * 2] << 8)
    pointer = MEMORY[base + entry] | MEMORY[base + entry + 1] << 8
    if not pointer:
        return None

    cpu = CPU(MEMORY)
    cpu.mem[1] = 0x36
    for slot in range(7):
        cpu.mem[0x6C26 + slot] = 0
    cpu.mem[0x6C26] = 2
    cpu.mem[0xA0] = pointer & 255
    cpu.mem[0xA1] = pointer >> 8
    cpu.mem[0x781D] = 80
    cpu.mem[0x781E] = 80

    positions = []
    for _ in range(40):
        current = cpu.mem[0xA0] | cpu.mem[0xA1] << 8
        if cpu.mem[current] == 0xFF:
            break
        cpu.SP = 0xFF
        cpu.push(1)
        cpu.push(0xFF)
        cpu.PC = 0x750E
        for _ in range(2000):
            if cpu.PC == 0x200:
                break
            cpu.step()
        else:
            raise RuntimeError('movement did not return')
        # $781D is x, $781E is y; $70 receives the script's delay byte.
        positions.append({
            'x': cpu.mem[0x781D],
            'y': cpu.mem[0x781E],
            'frame': cpu.mem[0x70],
        })
    else:
        raise RuntimeError(f'tile {tile} entry {entry}: no $FF exit')
    return positions


def main():
    rows = []
    for tile in range(1, 25):
        for entry in range(0, 8, 2):
            positions = trace(tile, entry)
            if positions is None:
                continue
            dx = positions[-1]['x'] - 80
            dy = positions[-1]['y'] - 80
            steps = []
            px, py = 80, 80
            for p in positions:
                steps.append((p['x'] - px, p['y'] - py))
                px, py = p['x'], p['y']
            rows.append({
                'tile': tile,
                'entry': entry,
                'ticks': len(positions),
                # Net displacement: one axis for a straight tile, both for a curve.
                'dx': dx,
                'dy': dy,
                # Manhattan distance the sprite actually walked.
                'manhattan': sum(abs(sx) + abs(sy) for sx, sy in steps),
                # Number of ticks that moved on both axes at once (diagonal).
                'diagonalTicks': sum(1 for sx, sy in steps if sx and sy),
                # No tick may move more than one pixel on either axis.
                'maxStep': max(max(abs(sx), abs(sy)) for sx, sy in steps),
                'frames': sorted({p['frame'] for p in positions}),
                # Exact per-tick $70 values, including authored repeated frames;
                # render parity depends on order as well as the set of bitmaps.
                'frameSequence': [p['frame'] for p in positions],
                'steps': [list(step) for step in steps],
            })

    # The original never jumps: one pixel per axis per tick at most.
    for row in rows:
        if row['maxStep'] > 1:
            raise SystemExit(f"tile {row['tile']} entry {row['entry']}: "
                             f"jumped {row['maxStep']} px in one tick")

    print(json.dumps(rows, separators=(',', ':')))


if __name__ == '__main__':
    main()

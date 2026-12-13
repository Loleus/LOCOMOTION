#!/usr/bin/env python3
"""Audit the original C64 sprite top-left anchor against A1 route geometry.

The original sprite X/Y are VIC coordinates. The bitmap viewport begins at
hardware X=24/Y=50; subtracting that gives sprite top-left on the 320x200
raster. This runs the original $6AE5 spawn and one northbound $750E move.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from c64_startup_order import call, prepare
from c64_train_sprite_oracle import all_source_frames

LEVELS = json.loads((ROOT / 'game/src/data/levels.json').read_text())
A1 = next(board for board in LEVELS['boards'] if board['name'] == 'A1')

# Pin the source arithmetic that writes the VIC coordinates at $6B25/$6B2A.
MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
expected = bytes.fromhex('BD 68 C7 18 69 04 85 6A BD D0 C7 18 69 FF 85 6B')
if MEMORY[0x6B03:0x6B13] != expected:
    raise SystemExit('$6AE5 source station-to-sprite coordinate calculation changed')


def spawn(origin: int):
    cpu = prepare(1, 1, 0x1B)
    cpu.mem[0x6C22] = 0  # destination A, so the glyph's first row has two active pixels
    cpu.X = origin
    call(cpu, 0x6AE5)
    return cpu


# Native PAL 320x200 bitmap viewport begins at VIC sprite coordinate (24,50).
viewport_x, viewport_y = 24, 50
for index, (sx, sy) in enumerate(A1['stations']):
    cpu = spawn(index)
    source_origin = (cpu.mem[0x781D] - viewport_x, cpu.mem[0x781E] - viewport_y)
    route_point = (round(sx * 24), round(sy * 24))
    expected_origin = (route_point[0] - 8, route_point[1] - 13)
    if source_origin != expected_origin:
        raise AssertionError(
            f"A1 station {chr(65+index)} source sprite origin {source_origin} != {expected_origin}")

# A1 B->A is the northbound straight segment. After 80 source hold ticks,
# the next $750E moves exactly one pixel north, while sprite frame stays $20.
train = spawn(1)
for _ in range(81):
    call(train, 0x750E)
if train.mem[0x70] != 0x20:
    raise AssertionError(f'expected original northbound sprite frame $20, got ${train.mem[0x70]:02X}')
origin = (train.mem[0x781D] - viewport_x, train.mem[0x781E] - viewport_y)
route_after_step = (60, 107)
if origin != (route_after_step[0] - 8, route_after_step[1] - 13):
    raise AssertionError(f'northbound sprite origin {origin} is not tied to the moved route point')
if train.mem[0x0E45] != 0x0C:
    raise AssertionError('destination A first sprite glyph row is not the original $0C')

frames = all_source_frames()
for frame_id, sprite in frames.items():
    points = []
    for y in range(21):
        for x in range(24):
            code = (sprite[y * 3 + x // 8] >> (6 - 2 * ((x % 8) // 2))) & 3
            if code:
                points.append((x + 0.5, y + 0.5))
    cx = sum(x for x, _ in points) / len(points)
    cy = sum(y for _, y in points) / len(points)
    if abs(cx - 8) >= 1 or abs(cy - 13) >= 1:
        raise AssertionError(f'frame ${frame_id:02X} is not authored around fixed (8,13) anchor: {(cx, cy)}')

print('C64 source anchor data: all A1 station births and B->A northbound step match route point (-8,-13);')
print('  all 20 source heading frames keep their body centroid within 1px of fixed (8,13).')
print('  B->A sprite RAM contains destination-A row $0C at byte-3/row-1; this RAM-only audit does not rasterize it (the companion renderer/VIC audit checks the top-row pixels).')

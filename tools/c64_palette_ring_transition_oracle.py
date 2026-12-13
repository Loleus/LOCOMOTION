#!/usr/bin/env python3
"""Check the original campaign level initializer preserves $6B93-$6B9F.

The value ring is seeded with a valid rotation before each transition. The
original $69D8/$6A29/$7856/$7321 level-start routines then run on the same CPU;
no emulator reset or fresh program image is used between levels.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from c64_campaign_startup_oracle import MEMORY, Raster, apply_level, payloads

RING = bytes([0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0D, 0x0E, 0x0F])
data = payloads()
cpu = Raster(MEMORY)
cpu.mem[1] = 0x36
rows = []
for level in range(108):
    group, within = divmod(level, 9)
    apply_level(cpu, group, within, data[group])
    if level == 107:
        break
    # A real $6AE5 spawn rotates this ring by one; any offset is a valid
    # reachable ring state, so exercise every offset over the 107 transitions.
    offset = level % len(RING)
    before = RING[offset:] + RING[:offset]
    cpu.mem[0x6B93:0x6BA0] = before
    next_level = level + 1
    next_group, next_within = divmod(next_level, 9)
    apply_level(cpu, next_group, next_within, data[next_group])
    after = bytes(cpu.mem[0x6B93:0x6BA0])
    if after != before:
        raise SystemExit(f'level {level + 1}->{next_level + 1} reset the robot ring: {after.hex()}')
    rows.append({'from': level + 1, 'to': next_level + 1, 'offset': offset, 'ring': after.hex()})
print(json.dumps(rows, separators=(',', ':')))

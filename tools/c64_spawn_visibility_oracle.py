#!/usr/bin/env python3
"""Trace real IRQ births until each new C64 train's body frame appears.

The birth runs through $6BAF/$6AE5 in the normal IRQ. The following frames
continue through the real handler, including its independently gated $750E
logic step. Controlled seed 1 is used for representative dividers 2 and 3;
no raster distribution or general campaign probability is claimed.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from c64_startup_order import call_irq, prepare

rows = []
for level in (1, 2, 3):
    cpu = prepare(level, 1, 0x1B)
    divider = cpu.mem[0x6C17]
    prior = list(cpu.mem[0x6C26:0x6C2D])
    birth = None
    for frame in range(1, 1200):
        call_irq(cpu)
        current = list(cpu.mem[0x6C26:0x6C2D])
        born_slot = next((slot for slot, (a, b) in enumerate(zip(prior, current)) if a == 1 and b == 2), None)
        if born_slot is not None:
            birth = {'videoFrame': frame, 'slot': born_slot, 'animation': cpu.mem[0x70 + born_slot]}
            break
        prior = current
    if birth is None:
        raise RuntimeError(f'level {level}: controlled seed produced no birth')
    if birth['animation'] != 0x34:
        raise AssertionError(f"level {level}: birth frame should be blank $34, got ${birth['animation']:02X}")

    first_body = None
    after = []
    for elapsed in range(1, divider + 2):
        call_irq(cpu)
        animation = cpu.mem[0x70 + birth['slot']]
        after.append(animation)
        if animation != 0x34:
            first_body = {'videoFramesAfterBirth': elapsed, 'animation': animation}
            break
    if first_body is None or first_body['animation'] == 0x34:
        raise AssertionError(f'level {level}: blank frame did not advance to a body frame: {after}')
    if first_body['animation'] != 0x20:
        raise AssertionError(f"level {level}: first route body should be $20, got ${first_body['animation']:02X}")
    rows.append({'level': level, 'divider': divider, 'birth': birth, 'firstBody': first_body, 'frames': after})

print(json.dumps(rows, separators=(',', ':')))

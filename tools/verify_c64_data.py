#!/usr/bin/env python3
"""Independently depack DATA A–L with the game's loader and compare campaign.

No game files or PRGs are modified. A nonzero exit means that the decoded
parameters differ from the current game. Uses the repository's captured
runtime; checks A against that snapshot and verifies that every decoded byte
was actually written by the depacker, not copied from the old snapshot.
"""
import json
from pathlib import Path
from depack4 import run

ROOT = Path(__file__).resolve().parent.parent
START, SIZE = 0x7B00, 0x1C8  # 3*80-byte boards + 9*24-byte records
campaign = json.loads((ROOT / 'game/src/data/levels.json').read_text())
boards = {board['name']: board for board in campaign['boards']}
levels = campaign['levels']
reference = (ROOT / 'tools/unpacked_game.bin').read_bytes()
spawn_table = [10, 8, 6, 4, 2, 0]
tick_table = [6, 5, 4, 3, 2, 1, 0]
diffs = []
for i, letter in enumerate('ABCDEFGHIJKL'):
    cpu, payload, load, end, below, steps, ok, note = run(str(ROOT / f'asm/LOCOMOTION DATA{letter}.PRG'), False)
    if not ok:
        raise RuntimeError(f'DATA{letter} depacking failed at {steps} steps: {note}')
    written = {address for _, address, _ in cpu.wlog}
    missing = [hex(a) for a in range(START, START + SIZE) if a not in written]
    if missing:
        raise AssertionError(f'DATA{letter}: output not fully written: {missing}')
    if letter == 'A' and cpu.mem[START:START + SIZE] != reference[START:START + SIZE]:
        raise AssertionError('DATAA output differs from the captured game memory')
    # Names in the web game are ordered for presentation; the DATA chunks
    # may have a different order. Match the actual 80 tiles, not the label.
    names = []
    for chunk in range(3):
        actual = list(cpu.mem[START+80*chunk:START+80*(chunk+1)])
        matches = [f'{letter}{n}' for n in range(1, 4)
                   if actual == [cell for row in boards[f'{letter}{n}']['tiles'] for cell in row]]
        if not matches:
            diffs.append(f'DATA{letter} chunk {chunk}: tiles not found')
        names.append(matches)
    for index in range(9):
        base = 0x7BF0 + 24 * index
        word = [int.from_bytes(cpu.mem[base+2*k:base+2*k+2], 'big') for k in range(8)]
        level = levels[9*i + index]
        w0, orders, per_order, crashes, traffic_idx, cap, tick_idx, speed_idx = word
        if not (0 <= w0 <= 2 and 0 <= traffic_idx < len(spawn_table) and 0 <= tick_idx < len(tick_table)):
            raise AssertionError(f"{level['name']}: invalid record {word}")
        expected = {
            'orders': orders,
            'time': 20 + orders * per_order,
            'crashes': crashes,
            'traffic': max(.2, spawn_table[traffic_idx] / 10),
            'spawnInterval': spawn_table[traffic_idx],
            'maxRobots': cap,
            'tick': tick_table[tick_idx] / 100,
            'speed': .45 + .15 * speed_idx,
        }
        if level['board'] not in names[w0]:
            diffs.append(f"{level['name']} board: original chunk={w0}, game={level['board']}, matches={names[w0]}")
        for key, value in expected.items():
            observed = level[key]
            same = abs(observed-value) < 1e-9 if isinstance(value, (int,float)) else observed == value
            if not same:
                diffs.append(f"{level['name']} {key}: original={value}, game={observed} (raw={word})")
    print(f'DATA{letter}: {steps} emulator steps, {SIZE} output bytes written')
print(f'Checked 36 boards, 108 level records; {len(diffs)} differences:')
for diff in diffs:
    print('  '+diff)
if diffs:
    raise SystemExit(1)

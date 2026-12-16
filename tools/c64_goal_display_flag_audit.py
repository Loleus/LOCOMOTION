#!/usr/bin/env python3
"""Audit the original campaign's ZIEL-ANZEIGE flag and sprite effect.

For every historical level this checks that parameter byte +$0F in its
24-byte-stride record is copied to runtime flag $3E by the original initializer.
It then runs a controlled source-level comparison on adjacent levels 78/79:
$6AE5 creates a destination glyph in the live train sprite, and repeated
$750E updates show whether the original $753A/$754D cleanup clears it.
This is a 6502 memory trace, not a cycle-exact VIC raster capture.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from c64_startup_order import call, depack, prepare  # noqa: E402

PARAMETER_BASE = 0x7BF0
PARAMETER_STRIDE = 0x18
PARAMETER_DESTINATION_OFFSET = 0x0F
RUNTIME_FLAG = 0x3E
GLYPH_ADDRESSES = (0x0E45, 0x0E48, 0x0E4B, 0x0E4E, 0x0E51, 0x0E54)
EXPECTED_DISABLED_LEVELS = (79, 80, 81, 88, 89, 90, 97, 98, 99, 107)


def campaign_flags() -> list[dict[str, int]]:
    rows = []
    blobs: dict[int, bytearray] = {}
    for level in range(1, 109):
        group, local_level = divmod(level - 1, 9)
        if group not in blobs:
            blobs[group] = depack(group)
        blob = blobs[group]
        parameter_address = PARAMETER_BASE + PARAMETER_STRIDE * local_level
        stored = blob[parameter_address + PARAMETER_DESTINATION_OFFSET]
        cpu = prepare(level, 1, 0, blob)
        runtime = cpu.mem[RUNTIME_FLAG]
        if stored != runtime:
            raise AssertionError(
                f'level {level}: bank byte ${stored:02X} != runtime $3E=${runtime:02X}')
        rows.append({'level': level, 'parameterAddress': parameter_address,
                     'storedValue': stored, 'runtimeFlag': runtime})
    disabled = tuple(row['level'] for row in rows if row['storedValue'] == 0)
    if disabled != EXPECTED_DISABLED_LEVELS:
        raise AssertionError(f'unexpected disabled-level set: {disabled}')
    if any(row['storedValue'] not in (0, 1) for row in rows):
        raise AssertionError('found non-boolean ZIEL-ANZEIGE bank value')
    return rows


def trace_level(level: int) -> dict[str, object]:
    group = (level - 1) // 9
    blob = depack(group)
    cpu = prepare(level, 1, 0, blob)
    runtime_flag = cpu.mem[RUNTIME_FLAG]

    # A deterministic source invocation: one train, destination A, slot 0.
    cpu.mem[0x6C22] = 0
    for slot in range(7):
        cpu.mem[0x6C26 + slot] = 1
    cpu.X = 0
    call(cpu, 0x6AE5)
    initial = bytes(cpu.mem[address] for address in GLYPH_ADDRESSES)
    if not any(initial):
        raise AssertionError(f'level {level}: $6AE5 failed to write destination glyph')

    first_change = None
    first_clear = None
    for update in range(1, 161):
        call(cpu, 0x750E)
        glyph = bytes(cpu.mem[address] for address in GLYPH_ADDRESSES)
        if glyph != initial and first_change is None:
            first_change = update
        if not any(glyph):
            first_clear = update
            break

    if runtime_flag == 0 and first_clear is None:
        raise AssertionError(f'level {level}: flag AUS did not clear live sprite bytes')
    if runtime_flag == 1 and first_clear is not None:
        raise AssertionError(f'level {level}: flag AN unexpectedly cleared live sprite bytes')
    return {
        'level': level,
        'runtimeFlag3E': runtime_flag,
        'glyphAddresses': [f'${address:04X}' for address in GLYPH_ADDRESSES],
        'glyphBytesAtBirth': initial.hex(' ').upper(),
        'firstGlyphChangeAtUpdate': first_change,
        'firstClearAtUpdate': first_clear,
        'glyphBytesAfterTrace': bytes(cpu.mem[address] for address in GLYPH_ADDRESSES).hex(' ').upper(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--trace-level', type=int, action='append',
                        help='also trace one level (repeatable; default: 78 and 79)')
    args = parser.parse_args()
    rows = campaign_flags()
    levels = args.trace_level if args.trace_level is not None else [78, 79]
    traces = [trace_level(level) for level in levels]
    print(json.dumps({
        'campaignLevels': len(rows),
        'parameterLayout': '$7BF0 + $18 * level-within-bank + $0F',
        'runtimeFlag': '$3E',
        'enabledLevels': sum(row['storedValue'] == 1 for row in rows),
        'disabledLevels': [row['level'] for row in rows if row['storedValue'] == 0],
        'recordToRuntimeMatches': True,
        'traces': traces,
        'interpretation': (
            'the original writes the destination glyph at train birth; when $3E is 0, '
            'the original cleanup clears its six sprite bytes, while $3E=1 preserves them'
        ),
    }, indent=2))


if __name__ == '__main__':
    main()

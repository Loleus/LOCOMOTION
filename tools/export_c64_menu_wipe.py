#!/usr/bin/env python3
"""Export the verified 23-frame FLT main-menu wipe for the browser player.

The bytes are copied verbatim from the 24x21 sprite patterns at $C000 in the
FLT post-depack snapshot. The browser expands seven sprites over five raster
bands exactly as the audited state-1 IRQ layout; mode 2 inverts the pattern to
start with a black cover and reveal the menu. This does not claim a full boot
or transfer these FLT frames to PRG [I].

Usage: python3 tools/export_c64_menu_wipe.py [--check]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MEMORY_PATH = ROOT / 'tools' / 'unpacked_game.bin'
OUTPUT = ROOT / 'game' / 'src' / 'data' / 'c64MenuWipe.json'
FRAME_BASE = 0xC000
FRAME_SLOT = 64
FRAME_COUNT = 23


def export() -> bytes:
    memory = MEMORY_PATH.read_bytes()
    if len(memory) != 0x10000:
        raise ValueError('expected 64KB FLT post-depack snapshot')
    assert memory[0x8079:0x807D] == bytes.fromhex('8f 80 e2 80')
    assert memory[0x812D:0x8130] == bytes.fromhex('20 74 85')
    assert memory[0x8574:0x857F] == bytes.fromhex('a2 02 20 5e 9a a9 3b 8d 26 86 60')
    frames = [
        list(memory[FRAME_BASE + i * FRAME_SLOT:FRAME_BASE + i * FRAME_SLOT + 63])
        for i in range(FRAME_COUNT)
    ]
    coverage = [sum(value.bit_count() for value in frame) for frame in frames]
    assert coverage[0] == 0 and coverage[-1] == 504
    assert coverage == sorted(coverage), coverage
    assert memory[0x954C:0x955C] == bytes.fromhex(
        '18 32 48 32 78 32 a8 32 d8 32 08 32 38 32 64 64'
    )
    assert memory[0x86B6:0x86BA] == bytes.fromhex('5c 86 b0 da')
    data = {
        'source': 'tools/unpacked_game.bin; FLT post-depack; original $C000 sprite bytes',
        'mode': 2,
        'patternSize': [24, 21],
        'spriteScale': [2, 2],
        'columns': 7,
        'rasterBands': [0, 42, 84, 126, 168],
        'pixelsPerFrame': coverage,
        'ticks': FRAME_COUNT,
        'frames': frames,
    }
    return (json.dumps(data, separators=(',', ':')) + '\n').encode()


def main() -> int:
    expected = export()
    check = '--check' in sys.argv[1:]
    if check:
        if not OUTPUT.exists() or OUTPUT.read_bytes() != expected:
            print(f'Stale C64 menu wipe export: {OUTPUT.relative_to(ROOT)}', file=sys.stderr)
            print('Run python3 tools/export_c64_menu_wipe.py', file=sys.stderr)
            return 1
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_bytes(expected)
    print('C64 menu wipe export ok: 23 source frames, 7 sprites x 5 PAL raster bands')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

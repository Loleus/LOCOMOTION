#!/usr/bin/env python3
"""Export the six original 8x8 C64 character sets from the depacked SHAPES files.

The source bytes at $5800-$5FFF contain the original character/symbol glyphs.
Each SHAPES set belongs to a pair of campaign games (1=A/B .. 6=K/L).

Usage: python3 tools/export_c64_fonts.py [--check]
"""
from __future__ import annotations

import json
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = ROOT / 'tools' / 'deparsed'
DATA_PATH = ROOT / 'game' / 'src' / 'data' / 'c64Fonts.json'
ATLAS_DIR = ROOT / 'game' / 'public' / 'gfx' / 'c64' / 'fonts'
START = 0x5800
COUNT = 256
GLYPH_BYTES = 8
ATLAS_SIDE = 16 * 8


def png_chunk(kind: bytes, payload: bytes) -> bytes:
    body = kind + payload
    return struct.pack('>I', len(payload)) + body + struct.pack('>I', zlib.crc32(body) & 0xffffffff)


def encode_atlas(glyphs: list[list[int]]) -> bytes:
    # Transparent background with opaque warm-white source pixels; 16x16 cells,
    # native 8x8 C64 resolution (128x128 total), no smoothing or resampling.
    raw = bytearray()
    for y in range(ATLAS_SIDE):
        raw.append(0)  # PNG filter: None
        glyph_y, row = divmod(y, 8)
        for x in range(ATLAS_SIDE):
            glyph_x, col = divmod(x, 8)
            code = glyph_y * 16 + glyph_x
            on = bool(glyphs[code][row] & (0x80 >> col))
            raw.extend((245, 210, 120, 255) if on else (0, 0, 0, 0))
    header = struct.pack('>IIBBBBB', ATLAS_SIDE, ATLAS_SIDE, 8, 6, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n'
            + png_chunk(b'IHDR', header)
            + png_chunk(b'IDAT', zlib.compress(bytes(raw), 9))
            + png_chunk(b'IEND', b''))


def outputs() -> dict[Path, bytes]:
    sets = []
    files: dict[Path, bytes] = {}
    for set_number in range(1, 7):
        source = SOURCE_DIR / f'SHAPES{set_number}_____MPIC.bin'
        memory = source.read_bytes()
        if len(memory) != 0x10000:
            raise SystemExit(f'{source.relative_to(ROOT)} must be a 64KB RAM image')
        block = memory[START:START + COUNT * GLYPH_BYTES]
        glyphs = [list(block[i * 8:(i + 1) * 8]) for i in range(COUNT)]
        sets.append({
            'id': set_number,
            'games': [chr(ord('A') + 2 * (set_number - 1)), chr(ord('B') + 2 * (set_number - 1))],
            'glyphs': glyphs,
        })
        files[ATLAS_DIR / f'charset-{set_number}.png'] = encode_atlas(glyphs)
    data = {
        'source': 'tools/deparsed/SHAPES1..6_____MPIC.bin; original RAM $5800-$5FFF',
        'glyphSize': [8, 8],
        'charsetCount': 6,
        'glyphCount': COUNT,
        'sets': sets,
    }
    files[DATA_PATH] = (json.dumps(data, separators=(',', ':')) + '\n').encode()
    return files


def main() -> int:
    check = '--check' in sys.argv[1:]
    stale = []
    for path, expected in outputs().items():
        if check:
            if not path.exists() or path.read_bytes() != expected:
                stale.append(str(path.relative_to(ROOT)))
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(expected)
    if stale:
        print('Stale C64 font exports: ' + ', '.join(stale), file=sys.stderr)
        print('Run python3 tools/export_c64_fonts.py', file=sys.stderr)
        return 1
    print('C64 source fonts ok: six 256-glyph 8x8 charsets from $5800-$5FFF')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

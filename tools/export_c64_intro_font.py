#!/usr/bin/env python3
"""Extract the game's 8x24 intro/title font from its original 6502 glyph blitter.

The active text path is $8867 -> $9699. $9699 doubles the converted character
index and reads a 16-bit glyph pointer from $97BB. The blitter copies three
8-byte slices, 320 bytes apart ($0140), into successive 8x8 bitmap cells.
This exports those *source bytes*; it does not sample a rendered screen.

Usage: python3 tools/export_c64_intro_font.py [--check]
"""
from __future__ import annotations

import json
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MEMORY_PATH = ROOT / 'tools' / 'unpacked_game.bin'
JSON_PATH = ROOT / 'game' / 'src' / 'data' / 'c64IntroFont.json'
PNG_PATH = ROOT / 'game' / 'public' / 'gfx' / 'c64' / 'fonts' / 'intro-title-24px.png'
POINTER_TABLE = 0x97BB
POINTER_COUNT = 62
ROW_STRIDE = 0x140
GLYPH_WIDTH = 8
GLYPH_HEIGHT = 24
ATLAS_COLUMNS = 16

# The original string preprocessor at $98EC maps ASCII A-Z to 0-25 and 0-9
# to 26-35. The punctuation lookup at $994B/$9959 supplies the remaining
# printed mappings. Other pointer-table entries are preserved as raw glyphs.
TEXT_CODES: dict[int, str] = {i: chr(ord('A') + i) for i in range(26)}
TEXT_CODES.update({26 + i: str(i) for i in range(10)})
TEXT_CODES.update({
    42: ':', 43: '-', 44: '.', 45: ';', 46: ',', 47: '?',
    48: '/', 49: '!', 56: '>', 57: '<',
})
PUNCTUATION_SOURCE = 0x994B
PUNCTUATION_CODE_TABLE = 0x9959
PUNCTUATION_COUNT = 14


def png_chunk(kind: bytes, payload: bytes) -> bytes:
    body = kind + payload
    return struct.pack('>I', len(payload)) + body + struct.pack('>I', zlib.crc32(body) & 0xFFFFFFFF)


def extract(memory: bytes) -> tuple[list[dict], dict[str, object]]:
    if len(memory) != 0x10000:
        raise ValueError('expected the original 64KB unpacked C64 memory image')
    # Pin the instruction sequences that establish the pointer-table and
    # three-row copy convention, so a different binary cannot be mislabeled.
    assert memory[0x8867:0x886A] == bytes.fromhex('20 a3 97')  # JSR $97A3
    assert memory[0x9699:0x96A5] == bytes.fromhex('0a aa bd bb 97 85 a2 bd bc 97 85 a3')
    assert memory[0x9710:0x971C] == bytes.fromhex('a0 00 b1 a2 91 a0 c8 c0 08 d0 f7 60')
    assert memory[0x971F:0x972B] == bytes.fromhex('a0 00 b1 a6 91 a4 c8 c0 08 d0 f7 60')
    assert memory[0x972E:0x9739] == bytes.fromhex('a0 00 b1 b6 91 b4 c8 c0 08 d0 f7')

    pointers = [
        memory[POINTER_TABLE + i * 2] | (memory[POINTER_TABLE + i * 2 + 1] << 8)
        for i in range(POINTER_COUNT)
    ]
    assert pointers[:40] == list(range(0x1000, 0x1140, 8))
    assert pointers[40:] == list(range(0x13C0, 0x1470, 8))

    glyphs: list[dict] = []
    for code, address in enumerate(pointers):
        rows = [
            memory[address + (y // 8) * ROW_STRIDE + (y & 7)]
            for y in range(GLYPH_HEIGHT)
        ]
        glyphs.append({
            'code': code,
            'text': TEXT_CODES.get(code),
            'source': [address, address + ROW_STRIDE, address + 2 * ROW_STRIDE],
            'rows': rows,
        })

    punctuation = [
        {'ascii': chr(memory[PUNCTUATION_SOURCE + i]), 'translatedByte': memory[PUNCTUATION_CODE_TABLE + i]}
        for i in range(PUNCTUATION_COUNT)
    ]
    assert punctuation == [
        {'ascii': '.', 'translatedByte': 44}, {'ascii': '*', 'translatedByte': 200},
        {'ascii': '^', 'translatedByte': 130}, {'ascii': '\\', 'translatedByte': 131},
        {'ascii': '+', 'translatedByte': 120}, {'ascii': '?', 'translatedByte': 47},
        {'ascii': ':', 'translatedByte': 42}, {'ascii': '-', 'translatedByte': 43},
        {'ascii': ';', 'translatedByte': 45}, {'ascii': ',', 'translatedByte': 46},
        {'ascii': '/', 'translatedByte': 48}, {'ascii': '!', 'translatedByte': 49},
        {'ascii': '<', 'translatedByte': 57}, {'ascii': '>', 'translatedByte': 56},
    ]
    metadata: dict[str, object] = {
        'source': 'tools/unpacked_game.bin; active text blitter $8867/$9699; pointer table $97BB',
        'glyphSize': [GLYPH_WIDTH, GLYPH_HEIGHT],
        'glyphCount': len(glyphs),
        'sourceRowStride': ROW_STRIDE,
        'sourceRowsPerGlyph': 3,
        'textCodes': {str(code): text for code, text in sorted(TEXT_CODES.items())},
        'punctuationSource': '$994B/$9959',
        'punctuationTranslations': punctuation,
        'glyphs': glyphs,
    }
    return glyphs, metadata


def encode_atlas(glyphs: list[dict]) -> bytes:
    rows = (len(glyphs) + ATLAS_COLUMNS - 1) // ATLAS_COLUMNS
    width = ATLAS_COLUMNS * GLYPH_WIDTH
    height = rows * GLYPH_HEIGHT
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        cell_y, glyph_y = divmod(y, GLYPH_HEIGHT)
        for x in range(width):
            cell_x, glyph_x = divmod(x, GLYPH_WIDTH)
            code = cell_y * ATLAS_COLUMNS + cell_x
            on = code < len(glyphs) and bool(glyphs[code]['rows'][glyph_y] & (0x80 >> glyph_x))
            raw.extend((255, 255, 255, 255) if on else (0, 0, 0, 0))
    header = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n'
            + png_chunk(b'IHDR', header)
            + png_chunk(b'IDAT', zlib.compress(bytes(raw), 9))
            + png_chunk(b'IEND', b''))


def outputs() -> dict[Path, bytes]:
    glyphs, metadata = extract(MEMORY_PATH.read_bytes())
    return {
        JSON_PATH: (json.dumps(metadata, separators=(',', ':')) + '\n').encode(),
        PNG_PATH: encode_atlas(glyphs),
    }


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
        print('Stale source intro font exports: ' + ', '.join(stale), file=sys.stderr)
        print('Run python3 tools/export_c64_intro_font.py', file=sys.stderr)
        return 1
    print('Original C64 intro font ok: 62 glyph records, 8x24, directly indexed at $97BB')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

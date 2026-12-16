#!/usr/bin/env python3
"""Recover the two original intro bitmap cards and a wordmark crop.

Every output pixel comes from original RLE bitmap data and the matching
screen/color tables in unpacked_game.bin, never a screenshot. Multicolor is
strongly indicated by the distinct Color RAM planes; the loader's exact D016
hand-off is still being checked, so these renders remain candidates and are
not wired into the game's menu.

Usage: python3 tools/export_c64_title_card_wordmark.py [--check]
"""
from __future__ import annotations

import json
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MEMORY = ROOT / 'tools' / 'unpacked_game.bin'
OUTPUT_DIR = ROOT / 'game' / 'public' / 'gfx' / 'c64' / 'intro'
WORDMARK = ROOT / 'game' / 'public' / 'gfx' / 'c64' / 'title-card-wordmark-source.png'
METADATA = ROOT / 'game' / 'src' / 'data' / 'c64TitleCardSource.json'

RLE_MARKER = 0x19
BITMAP_SIZE = 8000
# The checked-in post-input snapshot was captured after the game had touched
# this title stream: it changed the final run at $D123/$D124 from 06 80 to FF FF.
# tools/c64_flt_prestige_source_compare.py reproduces the loader and verifies
# the original pair directly from the FLT PRG before the later snapshot drift.
PRESTIGE_SOURCE_REPAIRS = {0xD123: 0x06, 0xD124: 0x80}
BITMAP_BASE = 0x2000
SCREEN_BASE = 0x0400
COLOR_RAM_BASE = 0xD800

# Crop measured in the decoded second title-card bitmap, not from a screenshot.
CROP = (20, 3, 302, 44)  # left, top, right-exclusive, bottom-exclusive

# Shared source-raster palette used by the repository; RGB values are a display
# profile, not a claim of exact analog PAL voltages.
PALETTE = [
    (0, 0, 0), (255, 255, 255), (136, 57, 50), (115, 228, 238),
    (191, 87, 191), (101, 205, 101), (87, 89, 228), (226, 226, 86),
    (221, 136, 49), (142, 89, 46), (237, 123, 98), (91, 91, 91),
    (170, 170, 170), (173, 255, 173), (117, 221, 255), (226, 226, 226),
]


def png_chunk(kind: bytes, data: bytes) -> bytes:
    payload = kind + data
    return (struct.pack('>I', len(data)) + payload
            + struct.pack('>I', zlib.crc32(payload) & 0xFFFFFFFF))


def decode_rle(memory: bytes, start: int) -> tuple[bytes, int]:
    out = bytearray()
    cursor = start
    while len(out) < BITMAP_SIZE:
        if cursor >= len(memory):
            raise ValueError(f'RLE stream at ${start:04X} ended before 8000 bytes')
        value = memory[cursor]
        cursor += 1
        if value == RLE_MARKER:
            if cursor + 1 >= len(memory):
                raise ValueError('truncated $19 count/value pair')
            count = memory[cursor] or 256
            value = memory[cursor + 1]
            cursor += 2
            out.extend(bytes((value,)) * min(count, BITMAP_SIZE - len(out)))
        else:
            out.append(value)
    return bytes(out), cursor


def verify_source(memory: bytes) -> None:
    # First intro bitmap: source pointer $D000, destination $2000, planes F0/F4.
    assert memory[0x9E34:0x9E42] == bytes.fromhex(
        'a9 00 85 da a9 d0 85 db 20 88 9f 20 a8 9e'
    )
    assert memory[0x9EA8:0x9EC8] == bytes.fromhex(
        'a2 00 bd 00 f0 9d 00 04 bd 00 f1 9d 00 05 '
        'bd 00 f2 9d 00 06 bd 00 f3 9d 00 07 bd 00 f4 9d 00 d8'
    )
    # Last intro bitmap: source pointer $D800, destination $2000, planes F8/FC.
    assert memory[0x9E59:0x9E67] == bytes.fromhex(
        'a9 00 85 da a9 d8 85 db 20 88 9f 20 de 9e'
    )
    assert memory[0x9EDE:0x9F10] == bytes.fromhex(
        'a2 00 bd 00 f8 9d 00 04 bd 00 f9 9d 00 05 '
        'bd 00 fa 9d 00 06 bd 00 fb 9d 00 07 '
        'bd 00 fc 9d 00 d8 bd 00 fd 9d 00 d9 '
        'bd 00 fe 9d 00 da bd 00 ff 9d 00 db'
    )
    assert memory[0x9F10:0x9F14] == bytes.fromhex('e8 d0 cd 60')
    # VIC bitmap/screen bases; $D021 is cleared by the raster sync routine.
    assert memory[0x85F8:0x8602] == bytes.fromhex('a9 18 8d 18 d0 a9 c8 8d 16 d0')
    assert memory[0x85C9:0x85D4] == bytes.fromhex(
        'a9 00 8d 11 d0 8d 20 d0 8d 21 d0'
    )


def multicolor_indices(memory: bytes, bitmap: bytes, screen_source: int,
                       color_source: int) -> list[int]:
    pixels: list[int] = []
    for y in range(200):
        cell_row, row_in_cell = divmod(y, 8)
        for x in range(320):
            cell_col, col_in_cell = divmod(x, 8)
            byte = bitmap[cell_row * 320 + cell_col * 8 + row_in_cell]
            screen = memory[screen_source + cell_row * 40 + cell_col]
            color_ram = memory[color_source + cell_row * 40 + cell_col] & 0x0F
            pair = (byte >> (6 - (col_in_cell // 2) * 2)) & 0x03
            pixels.append((0, screen >> 4, screen & 0x0F, color_ram)[pair])
    return pixels


def encode_png(width: int, height: int, raw: bytes, color_type: int) -> bytes:
    header = struct.pack('>IIBBBBB', width, height, 8, color_type, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', header)
            + png_chunk(b'IDAT', zlib.compress(raw, 9))
            + png_chunk(b'IEND', b''))


def render_rgb(indices: list[int], crop: tuple[int, int, int, int] | None = None,
               transparent_background: bool = False) -> bytes:
    left, top, right, bottom = crop or (0, 0, 320, 200)
    raw = bytearray()
    for y in range(top, bottom):
        raw.append(0)  # PNG filter None
        for x in range(left, right):
            index = indices[y * 320 + x]
            rgb = PALETTE[index]
            if transparent_background:
                raw.extend((*rgb, 0 if index == 0 else 255))
            else:
                raw.extend((*rgb, 255))
    return bytes(raw)


def outputs() -> dict[Path, bytes]:
    raw_memory = MEMORY.read_bytes()
    if len(raw_memory) != 0x10000:
        raise ValueError('expected original 64KB unpacked memory')
    verify_source(raw_memory)
    if raw_memory[0xD123:0xD125] != bytes.fromhex('ff ff'):
        raise ValueError('unexpected later-snapshot PRESTIGE bytes at $D123/$D124')
    memory = bytearray(raw_memory)
    for address, value in PRESTIGE_SOURCE_REPAIRS.items():
        memory[address] = value
    first_bitmap, first_end = decode_rle(memory, 0xD000)
    last_bitmap, last_end = decode_rle(memory, 0xD800)
    if (first_end, last_end) != (0xD7DF, 0xEBAF):
        raise ValueError(f'unexpected RLE ends: ${first_end:04X}, ${last_end:04X}')

    first_pixels = multicolor_indices(memory, first_bitmap, 0xF000, 0xF400)
    last_pixels = multicolor_indices(memory, last_bitmap, 0xF800, 0xFC00)
    crop = CROP
    metadata: dict[str, object] = {
        'source': 'tools/unpacked_game.bin plus $D123/$D124 recovered from seeded FLT PRG load trace; no screenshot input',
        'renderInterpretation': 'multicolor bitmap candidate; the loaded-state RLE run at $D123/$D124 is verified separately from the later snapshot',
        'prestigeRleRepair': {
            'snapshotBytes': {'$D123': '$FF', '$D124': '$FF'},
            'loadedStateBytes': {'$D123': '$06', '$D124': '$80'},
            'trace': 'tools/c64_flt_prestige_source_compare.py; seeded SPACE at first $0FE0 wait, 8,000,000 instruction continuation',
            'effect': 'changes a 255-byte $FF run into a 6-byte $80 run; stream ends exactly at $D7DF after 8000 output bytes',
        },
        'bitmapLayout': '320x200 C64 bitmap; byte offset = cellRow*320 + cellColumn*8 + rowInCell',
        'paletteRgb': [list(color) for color in PALETTE],
        'frames': [
            {
                'name': 'intro-logo-source-candidate.png',
                'bitmapRle': '$D000', 'rleEndExclusive': f'${first_end:04X}',
                'expandedAddress': '$2000', 'expandedBytes': BITMAP_SIZE,
                'screenRamSource': '$F000-$F3FF', 'colorRamSource': '$F400-$F7FF',
                'screenDest': '$0400-$07FF', 'colorDest': '$D800-$DBFF',
            },
            {
                'name': 'intro-final-screen-source-candidate.png',
                'bitmapRle': '$D800', 'rleEndExclusive': f'${last_end:04X}',
                'expandedAddress': '$2000', 'expandedBytes': BITMAP_SIZE,
                'screenRamSource': '$F800-$FBFF', 'colorRamSource': '$FC00-$FFFF',
                'screenDest': '$0400-$07FF', 'colorDest': '$D800-$DBFF',
            },
        ],
        'vic': {'screenBase': '$0400', 'bitmapBase': '$2000', 'd018': '$18', 'backgroundD021': '$00'},
        'wordmarkCrop': list(crop),
        'wordmarkOutput': 'game/public/gfx/c64/title-card-wordmark-source.png',
    }
    return {
        OUTPUT_DIR / 'intro-logo-source-candidate.png': encode_png(
            320, 200, render_rgb(first_pixels), 6
        ),
        OUTPUT_DIR / 'intro-final-screen-source-candidate.png': encode_png(
            320, 200, render_rgb(last_pixels), 6
        ),
        WORDMARK: encode_png(
            crop[2] - crop[0], crop[3] - crop[1],
            render_rgb(last_pixels, crop, True), 6
        ),
        METADATA: (json.dumps(metadata, separators=(',', ':')) + '\n').encode(),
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
        print('Stale binary intro-card exports: ' + ', '.join(stale), file=sys.stderr)
        print('Run python3 tools/export_c64_title_card_wordmark.py', file=sys.stderr)
        return 1
    print('Binary intro cards ok: $D000/$D800 RLE -> $2000, mapped by F0/F4 and F8/FC')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

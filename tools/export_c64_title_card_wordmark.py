#!/usr/bin/env python3
"""Recover the boot title-card wordmark from original bitmap/RAM tables.

This is a *candidate crop*, not a replacement for menu-title-logo.png: the
original menu's exact VIC mode/palette hand-off is still being verified. Unlike
the old menu logo crop, every output pixel here comes from the game's RLE
bitmap and its screen/color tables in unpacked_game.bin, never a screenshot.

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
OUTPUT = ROOT / 'game' / 'public' / 'gfx' / 'c64' / 'title-card-wordmark-source.png'
METADATA = ROOT / 'game' / 'src' / 'data' / 'c64TitleCardSource.json'

# Crop is measured in the source bitmap pixels after decoding the $D800 title
# card. It isolates the top wordmark band, but remains explicitly a candidate.
CROP = (20, 3, 302, 44)  # left, top, right-exclusive, bottom-exclusive
RLE_START = 0xD800
RLE_MARKER = 0x19
BITMAP_BASE = 0x2000
BITMAP_SIZE = 8000
SCREEN_BASE = 0xF800
COLOR_BASE = 0xFC00

# Shared palette used by the repository's C64 source-raster extraction tools.
# These RGB values are a profile, not a claim of exact analog PAL measurement.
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


def decode_rle(memory: bytes) -> tuple[bytes, int]:
    out = bytearray()
    cursor = RLE_START
    while len(out) < BITMAP_SIZE:
        if cursor >= len(memory):
            raise ValueError('RLE stream ended before the bitmap was complete')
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


def source_pixels(memory: bytes, bitmap: bytes) -> tuple[list[int], dict[str, object]]:
    # Verify the actual second-card call path and its copied screen/color pages.
    assert memory[0x9E61:0x9E64] == bytes.fromhex('20 88 9f')  # JSR $9F88
    assert memory[0x9E64:0x9E67] == bytes.fromhex('20 de 9e')  # JSR $9EDE
    assert memory[0x9EDE:0x9EE6] == bytes.fromhex('a2 00 bd 00 f8 9d 00 04')
    assert memory[0x9EE0:0x9EE6] == bytes.fromhex('bd 00 f8 9d 00 04')
    assert memory[0x9EF8:0x9F10] == bytes.fromhex(
        'bd 00 fc 9d 00 d8 bd 00 fd 9d 00 d9 bd 00 fe 9d 00 da bd 00 ff 9d 00 db'
    )
    assert memory[0x85F8:0x8602] == bytes.fromhex('a9 18 8d 18 d0 a9 c8 8d 16 d0')
    assert len(bitmap) == BITMAP_SIZE

    pixels: list[int] = []
    for y in range(200):
        cell_row, row_in_cell = divmod(y, 8)
        for x in range(320):
            cell_col, col_in_cell = divmod(x, 8)
            byte = bitmap[cell_row * 320 + cell_col * 8 + row_in_cell]
            screen = memory[SCREEN_BASE + cell_row * 40 + cell_col]
            color_ram = memory[COLOR_BASE + cell_row * 40 + cell_col] & 0x0F
            # Candidate interpretation: multicolor bitmap, with D021 black.
            # $9E42 loads a zero-page value into D016 and the unpacked snapshot
            # lacks the original loader's initialized zero-page state, so this
            # interpretation is not asserted as the uniquely correct VIC mode.
            pair = (byte >> (6 - (col_in_cell // 2) * 2)) & 0x03
            color = (0, screen >> 4, screen & 0x0F, color_ram)[pair]
            pixels.append(color)

    metadata: dict[str, object] = {
        'source': 'tools/unpacked_game.bin; direct original 6502/RAM data, no screenshot input',
        'bitmap': {
            'rleAddress': '$D800', 'rleMarker': '$19', 'expandedAddress': '$2000',
            'expandedBytes': BITMAP_SIZE, 'rleEndExclusive': f'${decode_rle(memory)[1]:04X}',
        },
        'screenRamSource': '$F800-$FBFF copied to $0400-$07FF by $9EDE',
        'colorRamSource': '$FC00-$FFFF copied to $D800-$DBFF by $9EDE',
        'vic': {'screenBase': '$0400', 'bitmapBase': '$2000', 'd018': '$18'},
        'renderInterpretation': 'multicolor bitmap candidate; D016 hand-off requires loader-state verification',
        'rgbPalette': [list(c) for c in PALETTE],
        'crop': list(CROP),
        'output': 'title-card-wordmark-source.png',
    }
    return pixels, metadata


def outputs() -> dict[Path, bytes]:
    memory = MEMORY.read_bytes()
    if len(memory) != 0x10000:
        raise ValueError('expected the original 64KB unpacked RAM image')
    bitmap, rle_end = decode_rle(memory)
    if rle_end != 0xEBAF:
        raise ValueError(f'unexpected $D800 RLE end ${rle_end:04X}; expected $EBAF')
    pixels, metadata = source_pixels(memory, bitmap)
    left, top, right, bottom = CROP
    width, height = right - left, bottom - top
    raw = bytearray()
    for y in range(top, bottom):
        raw.append(0)  # PNG filter None
        for x in range(left, right):
            index = pixels[y * 320 + x]
            rgb = PALETTE[index]
            # Black is the card's shared D021 background; transparency keeps
            # the recovered letter/ornament pixels composable over the menu.
            raw.extend((*rgb, 0 if index == 0 else 255))
    header = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    png = (b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', header)
           + png_chunk(b'IDAT', zlib.compress(bytes(raw), 9))
           + png_chunk(b'IEND', b''))
    metadata['bitmap']['rleEndExclusive'] = f'${rle_end:04X}'
    return {
        OUTPUT: png,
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
        print('Stale binary title-card exports: ' + ', '.join(stale), file=sys.stderr)
        print('Run python3 tools/export_c64_title_card_wordmark.py', file=sys.stderr)
        return 1
    print('Binary title-card source ok: $D800 RLE -> $2000, mapped by $F800/$FC00')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

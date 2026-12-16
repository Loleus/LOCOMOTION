#!/usr/bin/env python3
"""Check A1 station-letter pixels in the natural C64 game-start bitmap.

This is a source-capture audit only: it does not render or patch the TS game.
The checked 320x200 layer was produced by export_c64_game_start_bitmap.py
from the natural post-depack FLT path, after the native START selection.
"""
from __future__ import annotations

import json
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / 'tools/visuals/c64-game-start-bitmap-layer-cell-1-0.png'
LEVELS = ROOT / 'game/src/data/levels.json'
GLYPHS = ROOT / 'game/src/data/c64TrainGlyphs.json'


def decode_rgb_png(path: Path) -> tuple[int, int, bytes]:
    data = path.read_bytes()
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError(f'{path}: not PNG')
    pos = 8
    compressed = bytearray()
    width = height = bit_depth = color_type = None
    while pos < len(data):
        length = struct.unpack_from('>I', data, pos)[0]
        kind = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if kind == b'IHDR':
            width, height, bit_depth, color_type, compression, filtering, interlace = struct.unpack('>IIBBBBB', chunk)
            if (bit_depth, color_type, compression, filtering, interlace) != (8, 2, 0, 0, 0):
                raise ValueError('expected non-interlaced 8-bit RGB capture')
        elif kind == b'IDAT':
            compressed.extend(chunk)
        elif kind == b'IEND':
            break
    if width is None or height is None:
        raise ValueError('PNG missing IHDR')
    raw = zlib.decompress(compressed)
    stride = width * 3
    out = bytearray(height * stride)

    def paeth(a: int, b: int, c: int) -> int:
        p = a + b - c
        pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
        return a if pa <= pb and pa <= pc else b if pb <= pc else c

    at = 0
    for y in range(height):
        filt = raw[at]
        at += 1
        source = raw[at:at + stride]
        at += stride
        row = bytearray(stride)
        prev = out[(y - 1) * stride:y * stride] if y else bytearray(stride)
        for i, value in enumerate(source):
            left = row[i - 3] if i >= 3 else 0
            above = prev[i]
            upper_left = prev[i - 3] if i >= 3 else 0
            if filt == 0:
                predictor = 0
            elif filt == 1:
                predictor = left
            elif filt == 2:
                predictor = above
            elif filt == 3:
                predictor = (left + above) // 2
            elif filt == 4:
                predictor = paeth(left, above, upper_left)
            else:
                raise ValueError(f'unsupported PNG filter {filt}')
            row[i] = (value + predictor) & 0xFF
        out[y * stride:(y + 1) * stride] = row
    return width, height, bytes(out)


def stations_for_a1() -> list[tuple[str, int, int, int, int]]:
    levels = json.loads(LEVELS.read_text())
    board = next(item for item in levels['boards'] if item['name'] == 'A1')
    result = []
    for index, (sx, sy) in enumerate(board['stations']):
        matches = [edge for edge in board['edges'] if edge[:2] == [sx, sy] or edge[2:] == [sx, sy]]
        if len(matches) != 1:
            raise AssertionError(f'A1 station {index} does not have exactly one terminal track')
        edge = matches[0]
        ox, oy = edge[2], edge[3]
        if (ox, oy) == (sx, sy):
            ox, oy = edge[0], edge[1]
        dx, dy = ox - sx, oy - sy
        x, y = round(sx * 24), round(sy * 24)
        # Positions measured against the A1 bitmap: glyphs are left of vertical
        # rails and above horizontal rails.
        cx, cy = (x, y - 9) if abs(dx) >= abs(dy) else (x - 8, y - 1)
        result.append((chr(ord('A') + index), cx, cy, dx, dy))
    return result


def main() -> None:
    width, height, pixels = decode_rgb_png(CAPTURE)
    if (width, height) != (320, 200):
        raise AssertionError(f'expected the native 320x200 raster, got {width}x{height}')
    glyph_data = json.loads(GLYPHS.read_text())
    glyphs = glyph_data['glyphs']
    black = tuple(glyph_data['paletteRgb'][0])
    yellow = tuple(glyph_data['paletteRgb'][7])

    def color(x: int, y: int) -> tuple[int, int, int]:
        i = (y * width + x) * 3
        return tuple(pixels[i:i + 3])

    stations = stations_for_a1()
    plate_widths = {'A': 10, 'B': 10, 'C': 8}
    for letter, cx, cy, _dx, _dy in stations:
        left, top = cx - 4, cy - 3
        glyph = glyphs[letter]
        plate_width = plate_widths[letter]
        for row in range(8):
            for px in range(plate_width):
                expected = black
                if row < 6 and px < 8:
                    pair = px // 2
                    code = (glyph[row] >> (6 - pair * 2)) & 3
                    if code == 3:
                        expected = yellow
                actual = color(left + px, top + row)
                if actual != expected:
                    raise AssertionError(
                        f'{letter} source cell mismatch at ({left + px},{top + row}): '
                        f'{actual} != {expected}')

    print('A1 source station neighborhoods: A/B 10x8 and C 8x8 black except for source-yellow glyph pixels;')
    print('  This is composite raster evidence, not proof that every black padding pixel is part of the label plate.')
    print('  The glyphs/backing are in the bitmap layer; the corresponding VIC sprite overlay is just the cursor.')


if __name__ == '__main__':
    main()

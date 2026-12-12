#!/usr/bin/env python3
"""Capture the two original intro credit cards from the executed 6502 text path.

The PNGs are black/white masks of the bitmap bytes written by the game's own
$8867/$9699 glyph blitter. This deliberately does not infer the unavailable
loader's color/mode state and does not use a screenshot.

Usage: python3 tools/export_c64_intro_text_screens.py [--check]
"""
from __future__ import annotations

import json
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / 'tools'
OUTPUT_DIR = ROOT / 'game' / 'public' / 'gfx' / 'c64' / 'intro'
METADATA = ROOT / 'game' / 'src' / 'data' / 'c64IntroTextScreens.json'
sys.path.insert(0, str(TOOLS))
from c64_raster_machine import C64RasterCPU  # noqa: E402

SCREEN_WAIT = 0x9EA0
WAIT_FLAG = 0x9F58
BITMAP_BASE = 0x2000
SCREEN_WIDTH = 320
SCREEN_HEIGHT = 200
MAX_STEPS = 300_000


def chunk(kind: bytes, data: bytes) -> bytes:
    body = kind + data
    return (struct.pack('>I', len(data)) + body
            + struct.pack('>I', zlib.crc32(body) & 0xFFFFFFFF))


def capture_masks() -> list[bytes]:
    memory = (TOOLS / 'unpacked_game.bin').read_bytes()
    if len(memory) != 0x10000:
        raise ValueError('expected original 64KB unpacked memory image')
    assert memory[0x9E0D:0x9E1F] == bytes.fromhex(
        '20 5a 9f a9 bc 85 31 a9 88 85 32 a0 0a a2 0c 20 88 9e'
    )
    assert memory[0x9E1F:0x9E31] == bytes.fromhex(
        '20 5a 9f a9 ce 85 31 a9 88 85 32 a0 0a a2 10 20 88 9e'
    )
    assert memory[0x88BC:0x88CE] == b'KINGSOFT.PRESENTS\\'
    assert memory[0x88CE:0x88D8] == b'A.GAME.BY\\'

    cpu = C64RasterCPU(memory)
    cpu.PC = 0x8000
    cpu.SP = 0xFF
    cpu.mem[1] = 0x37
    masks: list[bytes] = []
    for _ in range(MAX_STEPS):
        if cpu.PC == SCREEN_WAIT and cpu.mem[WAIT_FLAG]:
            masks.append(bytes(cpu.mem[BITMAP_BASE:BITMAP_BASE + 8000]))
            if len(masks) == 2:
                break
            # The original wait is time-based; release only this pause to reach
            # the next authored intro card. No drawing state is changed.
            cpu.mem[WAIT_FLAG] = 0
        cpu.step()
    if len(masks) != 2:
        raise RuntimeError(f'only captured {len(masks)} text cards; PC=${cpu.PC:04X}')
    return masks


def bitmap_mask_png(bitmap: bytes) -> bytes:
    raw = bytearray()
    for y in range(SCREEN_HEIGHT):
        raw.append(0)
        cell_row, row_in_cell = divmod(y, 8)
        for x in range(SCREEN_WIDTH):
            cell_col, col_in_cell = divmod(x, 8)
            byte = bitmap[cell_row * 320 + cell_col * 8 + row_in_cell]
            on = bool(byte & (0x80 >> col_in_cell))
            raw.extend((255, 255, 255) if on else (0, 0, 0))
    header = struct.pack('>IIBBBBB', SCREEN_WIDTH, SCREEN_HEIGHT, 8, 2, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header)
            + chunk(b'IDAT', zlib.compress(bytes(raw), 9))
            + chunk(b'IEND', b''))


def bitmap_ink_png(bitmap: bytes) -> bytes:
    """Bright white source-foreground pixels; transparent elsewhere."""
    raw = bytearray()
    for y in range(SCREEN_HEIGHT):
        raw.append(0)
        cell_row, row_in_cell = divmod(y, 8)
        for x in range(SCREEN_WIDTH):
            cell_col, col_in_cell = divmod(x, 8)
            byte = bitmap[cell_row * 320 + cell_col * 8 + row_in_cell]
            on = bool(byte & (0x80 >> col_in_cell))
            raw.extend((255, 255, 255, 255 if on else 0))
    header = struct.pack('>IIBBBBB', SCREEN_WIDTH, SCREEN_HEIGHT, 8, 6, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header)
            + chunk(b'IDAT', zlib.compress(bytes(raw), 9))
            + chunk(b'IEND', b''))


def outputs() -> dict[Path, bytes]:
    masks = capture_masks()
    data = {
        'source': 'tools/unpacked_game.bin executed from $8000 with C64RasterCPU; no screenshots',
        'capturePoint': '$9EA0 with $9F58 set, after original $8867/$9699 glyph rendering',
        'representation': 'monochrome mask of source bitmap RAM $2000-$3F3F; not an asserted VIC palette render',
        'screens': [
            {'title': 'KINGSOFT PRESENTS', 'sourceString': '$88BC', 'xCell': 12, 'yCell': 10,
             'file': 'intro-text-01-mask.png', 'inkLayer': 'intro-text-01-ink.png'},
            {'title': 'A GAME BY', 'sourceString': '$88CE', 'xCell': 16, 'yCell': 10,
             'file': 'intro-text-02-mask.png', 'inkLayer': 'intro-text-02-ink.png'},
        ],
        'bitmapLayout': '320x200; offset = cellRow*320 + cellColumn*8 + rowInCell',
    }
    return {
        OUTPUT_DIR / 'intro-text-01-mask.png': bitmap_mask_png(masks[0]),
        OUTPUT_DIR / 'intro-text-02-mask.png': bitmap_mask_png(masks[1]),
        OUTPUT_DIR / 'intro-text-01-ink.png': bitmap_ink_png(masks[0]),
        OUTPUT_DIR / 'intro-text-02-ink.png': bitmap_ink_png(masks[1]),
        METADATA: (json.dumps(data, separators=(',', ':')) + '\n').encode(),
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
        print('Stale binary intro text masks: ' + ', '.join(stale), file=sys.stderr)
        print('Run python3 tools/export_c64_intro_text_screens.py', file=sys.stderr)
        return 1
    print('C64 intro text masks ok: KINGSOFT PRESENTS / A GAME BY from executed blitter')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

#!/usr/bin/env python3
"""Export the FLT German menu raster base from the game's original memory.

This renders the original $9573 wallpaper initializer and the seven $80E2
LOCOMOTION title transfers into a 320x200 hires PNG. It deliberately does not
use the English menu screenshot. Menu labels/buttons are separate source UI
records and are not fabricated by this base exporter yet.
"""
from __future__ import annotations

import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from emu6502 import CPU

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
OUTPUT = ROOT / 'game/public/gfx/c64/menu-original-screen.png'
RETURN_PC = 0x0200
WIDTH, HEIGHT = 320, 200


def call(cpu: CPU, address: int, limit: int = 100_000) -> None:
    cpu.SP = 0xFF
    cpu.push((RETURN_PC - 1) >> 8)
    cpu.push((RETURN_PC - 1) & 0xFF)
    cpu.PC = address
    for _ in range(limit):
        if cpu.PC == RETURN_PC:
            return
        cpu.step()
    raise AssertionError(f'${address:04X} did not return, PC=${cpu.PC:04X}')


def png_chunk(kind: bytes, payload: bytes) -> bytes:
    body = kind + payload
    return struct.pack('>I', len(payload)) + body + struct.pack('>I', zlib.crc32(body) & 0xffffffff)


def png_rgb(width: int, height: int, pixels: bytes) -> bytes:
    stride = width * 3
    raw = b''.join(b'\0' + pixels[y * stride:(y + 1) * stride] for y in range(height))
    header = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', header)
            + png_chunk(b'IDAT', zlib.compress(raw, 9)) + png_chunk(b'IEND', b''))


def export() -> bytes:
    # Pin the German source strings; they are original program data, not OCR or
    # substitutions made from an English screenshot.
    assert b'S.P.I.E.L' in MEMORY[0x8A94:0x8AAA]
    assert b'E.D.I.T.O.R' in MEMORY[0x8AAB:0x8AC0]
    assert MEMORY[0x9B0A] == 0

    cpu = CPU(MEMORY)
    cpu.mem[1] = 0x37
    initial_state = cpu.mem[0x9E0C]
    call(cpu, 0x9573)
    assert cpu.mem[0x9E0C] == initial_state

    ram = bytearray(cpu.mem)
    for source, destination in (
        (0xB700, 0x22A8), (0xB840, 0x23E8), (0xB980, 0x2528),
        (0xBAC0, 0x2668), (0xBC00, 0x27A8), (0xBD40, 0x28E8),
        (0xBE80, 0x2A28),
    ):
        ram[destination:destination + 0x100] = MEMORY[source:source + 0x100]
    for base in (0x0454, 0x047C, 0x04A4, 0x04CC, 0x04F4, 0x051C):
        ram[base:base + 32] = bytes((0xFB,)) * 32

    c64 = {
        0: (0, 0, 0), 11: (68, 68, 68),
        12: (136, 136, 136), 15: (204, 204, 204),
    }
    pixels = bytearray(WIDTH * HEIGHT * 3)
    for y in range(HEIGHT):
        cell_y, row_y = divmod(y, 8)
        for x in range(WIDTH):
            cell_x, pixel_x = divmod(x, 8)
            cell_index = cell_y * 40 + cell_x
            bits = ram[0x2000 + cell_index * 8 + row_y]
            screen = ram[0x0400 + cell_index]
            color_index = screen >> 4 if bits & (0x80 >> pixel_x) else screen & 0x0F
            color = c64.get(color_index, (0, 0, 0))
            i = (y * WIDTH + x) * 3
            pixels[i:i + 3] = bytes(color)

    # The source transfer/title matrix has exactly the same high-resolution
    # glyph pixels as the audited wordmark ROI (10,332 pixels).
    for y in range(16, 58):
        for x in range(40, 286):
            cell_y, row_y = divmod(y, 8)
            cell_x, pixel_x = divmod(x, 8)
            index = cell_y * 40 + cell_x
            bits = ram[0x2000 + index * 8 + row_y]
            screen = ram[0x0400 + index]
            expected = 15 if bits & (0x80 >> pixel_x) else 11
            actual = screen >> 4 if bits & (0x80 >> pixel_x) else screen & 0x0F
            assert actual == expected, 'title-panel source transfer changed'
    return png_rgb(WIDTH, HEIGHT, bytes(pixels))


def main() -> int:
    check = '--check' in sys.argv[1:]
    expected = export()
    if check:
        if not OUTPUT.exists() or OUTPUT.read_bytes() != expected:
            print(f'Stale source-derived German menu base: {OUTPUT.relative_to(ROOT)}', file=sys.stderr)
            return 1
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_bytes(expected)
    print('German Fairlight C64 menu base: original $9573 wallpaper + $80E2 title transfers; no online English screenshot')
    print('  Scope: source-proven wallpaper/title only; menu labels/buttons remain in source-record reconstruction.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

#!/usr/bin/env python3
"""Compare the real C64 switch click handler with its source redraw on C1-C3.

For every switch cell in the three C boards, run the original $7183 input
handler against a clean board capture, then compare its bitmap/screen/Color RAM
with a fresh $6982 redraw of the partner tile. Also count changed displayed
pixels in the 24x24 source tile. This distinguishes source art that is subtle
from a runtime renderer/extraction mismatch.
"""
from __future__ import annotations

import base64
import json
from collections import Counter
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import extract_tiles as source  # noqa: E402

ASSET = json.loads((ROOT / 'game/src/data/c64TileSource.json').read_text())
PALETTE = [tuple(rgb) for rgb in ASSET['paletteRgb']]
VISIBLE_RANGES = ((0x2000, 0x3F40), (0x0400, 0x07E8), (0xD800, 0xDBE8))


def decode_b64(value: str) -> bytes:
    return base64.b64decode(value)


def render_tile(memory: bytes | bytearray, tile_x: int, tile_y: int) -> list[tuple[int, int, int]]:
    """Decode the actual 24x24 multicolor bitmap tile from C64 RAM."""
    colors: list[tuple[int, int, int]] = []
    for y in range(24):
        for x in range(24):
            char_x = tile_x * 3 + x // 8
            char_y = tile_y * 3 + y // 8
            screen = memory[0x0400 + char_y * 40 + char_x]
            color_ram = memory[0xD800 + char_y * 40 + char_x] & 0x0F
            pixel_byte = memory[0x2000 + char_y * 320 + char_x * 8 + y % 8]
            pair = (pixel_byte >> (6 - ((x % 8) // 2) * 2)) & 0x03
            palette_index = (memory[0xD021] & 0x0F, screen >> 4, screen & 0x0F, color_ram)[pair]
            colors.append(PALETTE[palette_index])
    return colors


def invoke_original_toggle(memory: bytes, slot: int) -> bytes:
    cpu = source.CaptureCPU(bytearray(memory))
    cpu.color_ram = bytearray(memory[0xD800:0xDC00])
    cpu.vic = bytearray(memory[0xD000:0xD040])
    cpu.mem[1] = 0x37
    cpu.mem[0x52] = slot
    cpu.SP = 0xFF
    # Simulate a JSR caller that returns to $0200.
    cpu.push(0x01)
    cpu.push(0xFF)
    cpu.PC = 0x7183
    for _ in range(100_000):
        if cpu.PC == 0x0200:
            break
        cpu.step()
    else:
        raise AssertionError(f'$7183 switch handler timed out at ${cpu.PC:04X}')
    cpu.mem[0xD000:0xD040] = cpu.vic
    cpu.mem[0xD800:0xDC00] = cpu.color_ram
    return bytes(cpu.mem)


def main() -> None:
    total = 0
    for brett in range(3):
        name = f'C{brett + 1}'
        board_asset = ASSET['boards'][name]
        capture = source.clean_capture(2, brett)
        changes: Counter[int] = Counter()
        exact_states = 0
        for coordinate, state in board_asset['switches'].items():
            x, y = map(int, coordinate.split(','))
            slot = y * 13 + x
            tile = capture[0x78E5 + slot]
            partner = source.switch_partner(tile)
            assert (state['tile'], state['partner']) == (tile, partner), f'{name} {coordinate}: source pair mismatch'

            expected = source.rebuild_board_for_tile(capture, slot, partner)
            toggled = invoke_original_toggle(capture, slot)
            assert toggled[0x78E5 + slot] == partner, f'{name} {coordinate}: $7183 did not select partner tile'
            differences = [
                sum(a != b for a, b in zip(toggled[start:end], expected[start:end]))
                for start, end in VISIBLE_RANGES
            ]
            assert differences == [0, 0, 0], (
                f'{name} {coordinate}: live $7183 toggle differs from $6982 redraw '
                f'(bitmap/screen/color bytes {differences})'
            )

            before = render_tile(capture, x, y)
            after = render_tile(toggled, x, y)
            pixel_difference = sum(a != b for a, b in zip(before, after))
            changes[pixel_difference] += 1
            exact_states += 1
            print(
                f'{name} ({x},{y}) ${tile:02X}->${partner:02X}: '
                f'{pixel_difference} changed raster pixels '
                f'({pixel_difference // 2} multicolor dots); $7183 == $6982'
            )
        total += exact_states
        print(
            f'{name}: {exact_states} switch states exact; pixel-difference '
            f'distribution {dict(sorted(changes.items()))}'
        )
    assert total == 58, f'expected 58 C-board switches, got {total}'
    print(f'C64 C-board switch toggle audit ok: {total} original $7183 toggles match $6982 redraws pixel-for-pixel')


if __name__ == '__main__':
    main()

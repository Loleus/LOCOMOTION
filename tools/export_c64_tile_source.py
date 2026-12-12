#!/usr/bin/env python3
"""Export C64 tile bytes and per-board VIC color-RAM state without raster approximations.

Tile art is copied byte-for-byte from the decompressed SHAPES1..6 memory image,
using the source pointers populated by the original $7403 table builder. The
13x8 tile grid and 9 character-cell palettes for each board are captured after
the original $6909/$6982 board builder runs. `--check` verifies the committed
browser asset is exactly reproducible from those inputs.
"""
from __future__ import annotations

import argparse
import base64
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import extract_tiles as source  # noqa: E402

OUT = ROOT / 'game/src/data/c64TileSource.json'


def source_pointer(memory: bytes, tile: int) -> int:
    low = memory[0xCDAD + tile]
    high = (memory[0xCE15 + tile] + 0x20) & 0xFF
    return low | (high << 8)


def build_asset() -> dict:
    # The source tables are filled by $7403 during the genuine board build.
    reference = source.clean_capture(0, 0)
    shapes: dict[str, str] = {}
    for shape_id in range(1, 7):
        shape_memory = (ROOT / 'tools/deparsed' / f'SHAPES{shape_id}_____MPIC.bin').read_bytes()
        packed_tiles = bytearray()
        for tile in range(80):
            if tile == 0:
                # $6998 initializes the runtime's empty tile as three $FF strips.
                raw = bytes([0xFF] * 72)
            else:
                ptr = source_pointer(reference, tile)
                raw = b''.join(
                    shape_memory[ptr + band * 0x140:ptr + band * 0x140 + 24]
                    for band in range(3)
                )
            if len(raw) != 72:
                raise ValueError(f'SHAPES{shape_id} tile ${tile:02X}: expected 72 bytes, got {len(raw)}')
            packed_tiles.extend(raw)
        shapes[str(shape_id)] = base64.b64encode(packed_tiles).decode('ascii')

    boards: dict[str, dict] = {}
    for game_index in range(12):
        letter = chr(ord('A') + game_index)
        for brett in range(3):
            memory = source.clean_capture(game_index, brett)
            shape_id = source.charset_for_board(game_index, brett, memory)
            shown_brett = 4 - (brett + 1) if letter in ('A', 'J') else brett + 1
            name = f'{letter}{shown_brett}'
            tile_map = []
            packed_colors = bytearray()
            switch_states: dict[str, dict] = {}
            for row in range(8):
                tile_row = []
                for column in range(13):
                    slot = 13 * row + column
                    tile_code = memory[0x78E5 + slot]
                    tile_row.append(tile_code)
                    colors = source.screen_cell_colors(memory, row, column)
                    packed_colors.extend(channel for cell in colors for channel in cell)
                    partner = source.switch_partner(tile_code)
                    if partner is not None:
                        # Re-run the actual C64 board builder for this partner
                        # tile. Switching changes the cell's screen/color RAM
                        # palette as well as its bitmap glyph.
                        alternate = source.rebuild_board_for_tile(memory, slot, partner)
                        alternate_colors = source.screen_cell_colors(alternate, row, column)
                        packed_alternate = bytes(channel for cell in alternate_colors for channel in cell)
                        switch_states[f'{column},{row}'] = {
                            'tile': tile_code,
                            'partner': partner,
                            'cellColorsB64': base64.b64encode(packed_alternate).decode('ascii'),
                        }
                tile_map.append(tile_row)
            boards[name] = {
                'shape': shape_id,
                'tiles': tile_map,
                # 8x13x9x4 source palette indices, packed as bytes.
                'cellColorsB64': base64.b64encode(packed_colors).decode('ascii'),
                'switches': switch_states,
            }

    return {
        'format': 'locomotion-c64-tile-source-v1',
        'geometry': {
            'tileWidth': 24,
            'tileHeight': 24,
            'bytesPerTile': 72,
            'tileRows': 8,
            'playfieldColumns': 10,
            'visibleColumns': 13,
            'visibleWidth': 312,
            'visibleHeight': 192,
            'charactersPerTile': 3,
            'bytesPerCharacterRow': 8,
            'characterBandStride': 0x140,
        },
        'paletteRgb': [list(rgb) for rgb in source.PAL],
        'shapes': shapes,
        'boards': boards,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='fail if the committed asset is stale')
    args = parser.parse_args()
    encoded = json.dumps(build_asset(), separators=(',', ':')) + '\n'
    if args.check:
        if not OUT.exists() or OUT.read_text() != encoded:
            print(f'{OUT.relative_to(ROOT)} is missing or stale; run python3 tools/export_c64_tile_source.py')
            return 1
        print('C64 tile bytes and all board character-cell palettes match the original source captures')
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(encoded)
    print(f'Exported exact C64 tile bytes and 36 board palettes to {OUT.relative_to(ROOT)}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

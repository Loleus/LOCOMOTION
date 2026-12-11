#!/usr/bin/env python3
"""Export the train/station glyph and VIC palette from the original C64 image.

The glyph bytes are read by c64_train_glyph_oracle.py from $C678/$6AE5 in
unpacked_game.bin. Palette RGB values are from the source C64 capture palette
used by extract_tiles.py. The sprite placement is pinned to the $6B85/$6B8C
source tables: byte 2 (rightmost byte), starting on sprite row 1.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from c64_train_glyph_oracle import letters, palette  # noqa: E402
from extract_tiles import PAL  # noqa: E402

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
source_offset = MEMORY[0x6B8C] | (MEMORY[0x6B85] << 8)
if source_offset != 0x0E45:
    raise SystemExit(f'first $6AE5 glyph destination changed: ${source_offset:04X}')
# $C875 places sprite slot 0's frame at $0E40; $6AE5 starts at +5 = row 1,
# byte 2 of a 3-byte multicolor sprite row.
placement = {'byteColumn': 2, 'rowOffset': 1, 'bytesPerRow': 3}
if source_offset - 0x0E40 != placement['rowOffset'] * placement['bytesPerRow'] + placement['byteColumn']:
    raise SystemExit('source glyph pointer no longer maps to sprite row 1, byte 2')
if len(PAL) != 16 or len(palette) != 13 or set(letters) != set('ABCDEFGHIJKL'):
    raise SystemExit('source glyph/palette table shape changed')
asset = {
    'glyphs': letters,
    'paletteIndices': palette,
    'paletteRgb': [list(rgb) for rgb in PAL],
    'glyphPlacement': placement,
    'source': 'tools/unpacked_game.bin ($C678 glyphs, $6AE5 writer, $6B85/$6B8C pointers)',
}
out = ROOT / 'game/src/data/c64TrainGlyphs.json'
text = json.dumps(asset, separators=(',', ':')) + '\n'
if '--check' in sys.argv:
    if not out.exists() or out.read_text() != text:
        raise SystemExit(f'{out.relative_to(ROOT)} is stale; run python3 tools/export_c64_train_glyphs.py')
    print('C64 train glyph/palette asset matches original program bytes')
else:
    out.write_text(text)
    print(f'wrote {out.relative_to(ROOT)} from original program bytes')

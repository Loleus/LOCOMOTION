#!/usr/bin/env python3
"""Recover the A-L destination glyphs from the original C64 character table.

$6AE5 reads 8 bytes at $C678 + 8*destination, complements each visible row,
and writes it into the central byte of the VIC sprite. The browser renderer
uses this same inverted 8x6 pixel glyph; it does not substitute an HD robot.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
from extract_tiles import PAL

# Pin the actual $6AE5 machine instructions that implement the transfer.
expected = {
    0x6B5C: bytes.fromhex('BD 78 C6'),  # LDA $C678,X
    0x6B5F: bytes.fromhex('49 FF'),     # EOR #$FF
    0x6B61: bytes.fromhex('91 5C'),     # STA ($5C),Y
}
for address, opcode in expected.items():
    if MEMORY[address:address + len(opcode)] != opcode:
        raise SystemExit(f'${address:04X}: source sprite-glyph routine changed')

letters = {}
for index, letter in enumerate('ABCDEFGHIJKL'):
    source = MEMORY[0xC678 + index * 8:0xC678 + (index + 1) * 8]
    if source[6:] != b'\xff\xff':
        raise SystemExit(f'{letter}: expected two blank rows in source glyph')
    # The source uses inverted charset bits; the VIC sprite stores the inverse.
    letters[letter] = [value ^ 0xFF for value in source[:6]]

palette = list(MEMORY[0x6B93:0x6BA0])
if palette != [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15]:
    raise SystemExit('C64 station sprite palette table at $6B93 changed')

if '--json' in sys.argv:
    print(json.dumps({'glyphs': letters, 'palette': palette, 'paletteRgb': PAL}, separators=(',', ':')))
else:
    print('C64 train glyphs A-L recovered from $C678 via $6AE5')

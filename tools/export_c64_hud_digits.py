#!/usr/bin/env python3
"""Export the original C64 HUD glyph tables and pin their drawing routines.

The white orders use ten-row masks at $C614, addressed by the $C600/$C60A
pointer tables and assembled by $7643. The timer at $72EB reads five rows per
digit from $C719 + digit*8; the collision count at $7302 uses that table and
its $C71D tail in separate four-row passes.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()

EXPECTED = {
    0x72F3: bytes.fromhex('BD 19 C7'),  # LDA $C719,X
    0x72F6: bytes.fromhex('09 55'),     # ORA #$55
    0x72F8: bytes.fromhex('99 82 42'),  # STA $4282,Y
    0x730A: bytes.fromhex('BD 1D C7'),  # LDA $C71D,X
    0x730D: bytes.fromhex('09 AA'),     # ORA #$AA
    0x7312: bytes.fromhex('BD 19 C7'),  # LDA $C719,X
    0x7315: bytes.fromhex('09 55'),     # ORA #$55
    0x767D: bytes.fromhex('B9 00 C6'),  # LDA $C600,Y: order-glyph pointer low byte
    0x7682: bytes.fromhex('B9 0A C6'),  # LDA $C60A,Y: order-glyph pointer high byte
    0x7708: bytes.fromhex('B9 00 C6'),  # LDA $C600,Y: second order digit
    0x7747: bytes.fromhex('49 FF'),     # EOR #$FF: order glyph mask polarity
}
for address, expected in EXPECTED.items():
    if MEMORY[address:address + len(expected)] != expected:
        raise SystemExit(f'${address:04X}: original HUD digit routine changed')

# Each record is eight bytes; $72EB draws the first five as timer digits and
# $7302 uses the $C71D tail plus the same $C719 mask for collision digits.
digits = [list(MEMORY[0xC719 + digit * 8:0xC719 + digit * 8 + 8]) for digit in range(10)]
if len(digits) != 10 or any(len(glyph) != 8 for glyph in digits):
    raise SystemExit('invalid C64 HUD digit table at $C719')

# The large white orders use a different ten-row mask table. $7643 indexes
# $C614 in ten-byte steps through the low/high lookup tables at $C600/$C60A.
order_offsets = list(MEMORY[0xC600:0xC60A])
order_high_bytes = list(MEMORY[0xC60A:0xC614])
expected_offsets = [0x14 + digit * 10 for digit in range(10)]
if order_offsets != expected_offsets or order_high_bytes != [0xC6] * 10:
    raise SystemExit('order pointer tables at $C600/$C60A no longer address $C614 records')
order_masks = [list(MEMORY[0xC614 + digit * 10:0xC614 + digit * 10 + 10]) for digit in range(10)]
if len(order_masks) != 10 or any(len(glyph) != 10 for glyph in order_masks):
    raise SystemExit('invalid C64 order glyph table at $C614')

payload = {
    'source': 'tools/unpacked_game.bin ($7643/$C600-$C678, $72EB/$7302/$C719/$C71D)',
    'timerRows': 5,
    'rowsPerGlyph': 8,
    'glyphs': digits,
    'orderRows': 10,
    'orderMasks': order_masks,
}
text = json.dumps(payload, separators=(',', ':')) + '\n'
out = ROOT / 'game/src/data/c64HudDigits.json'
if '--check' in sys.argv:
    if not out.exists() or out.read_text() != text:
        raise SystemExit('C64 HUD digit asset is stale; run python3 tools/export_c64_hud_digits.py')
    print('C64 HUD order/timer digit assets match original $C614/$C719 source tables')
else:
    out.write_text(text)
    print(f'wrote {out.relative_to(ROOT)} from source $C614/$C719')

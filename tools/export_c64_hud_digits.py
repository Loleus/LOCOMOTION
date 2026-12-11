#!/usr/bin/env python3
"""Export the ten original C64 HUD digit glyphs and pin their drawing routine.

The original timer renderer at $72EB reads five rows per digit from
$C719 + digit*8, sets the multicolor background bits with ORA #$55, and writes
the result to its sprite buffer. The crash-count renderer at $7302 uses the
same digit records in two four-row passes ($C719 and $C71D).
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
}
for address, expected in EXPECTED.items():
    if MEMORY[address:address + len(expected)] != expected:
        raise SystemExit(f'${address:04X}: original HUD digit routine changed')

# Each record is eight bytes; $72EB draws the first five as the timer digit.
digits = [list(MEMORY[0xC719 + digit * 8:0xC719 + digit * 8 + 8]) for digit in range(10)]
if len(digits) != 10 or any(len(glyph) != 8 for glyph in digits):
    raise SystemExit('invalid C64 HUD digit table at $C719')

payload = {
    'source': 'tools/unpacked_game.bin ($72EB/$7302, $C719/$C71D)',
    'timerRows': 5,
    'rowsPerGlyph': 8,
    'glyphs': digits,
}
text = json.dumps(payload, separators=(',', ':')) + '\n'
out = ROOT / 'game/src/data/c64HudDigits.json'
if '--check' in sys.argv:
    if not out.exists() or out.read_text() != text:
        raise SystemExit('C64 HUD digit asset is stale; run python3 tools/export_c64_hud_digits.py')
    print('C64 HUD digit glyphs match original $C719/$72EB source')
else:
    out.write_text(text)
    print(f'wrote {out.relative_to(ROOT)} from source $C719')

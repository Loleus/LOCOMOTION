#!/usr/bin/env python3
"""Recover the real train body through the original C64 frame builder.

A train is not just its destination glyph. $71AF selects each active slot's
sprite source and delegates to $C875; frame $20 selects the 24x21 body at
$0800, while $6AE5 separately writes the destination glyph into the sprite's
rightmost byte. The sprite body is identical for all 108 campaign levels.
"""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from c64_startup_order import call, call_irq, depack, prepare

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()

# Pin the original slot loop, body transfer, and independent goal-letter write.
expected = {
    0x71AF: bytes.fromhex('A2 00 A4 70 20 75 C8'),
    0xC875: bytes.fromhex('BD 67 C8 85 5E BD 6E C8 85 5F'),
    0x6B5C: bytes.fromhex('BD 78 C6 49 FF 91 5C'),
}
for address, opcode in expected.items():
    if MEMORY[address:address + len(opcode)] != opcode:
        raise SystemExit(f'${address:04X}: original train sprite routine changed')
if MEMORY[0xC817 + 0x20] != 0x00 or MEMORY[0xC82F + 0x20] != 0x08:
    raise SystemExit('$20 sprite frame no longer selects original body at $0800')


def source_body(level, blob):
    cpu = prepare(level, 1, 0x1B, blob=blob)
    cpu.mem[0x6C22] = 0
    cpu.X = 0
    call(cpu, 0x6AE5)  # independent destination-A glyph
    cpu.mem[0x70] = 0x20  # source frame that the original selects for the train body
    call(cpu, 0x71AF)  # real seven-slot VIC sprite builder -> $C875
    sprite = bytearray(cpu.mem[0xE40:0xE40 + 63])
    # $6AE5 owns byte 2 of each row. Keep only the source body so the renderer
    # can place the destination letter independently at the upper-right.
    for row in range(21):
        sprite[row * 3 + 2] = 0
    return bytes(sprite)


def runtime_spawn_body():
    """Confirm the selected $20 frame is what a natural A1 spawn draws."""
    cpu = prepare(1, 1, 0x1B)
    cpu.mem[1] = 0x37
    for _ in range(600):
        call_irq(cpu)
        if cpu.mem[0x6C26] == 2 and cpu.mem[0x70] == 0x20:
            break
    else:
        raise SystemExit('original A1 startup did not select its visible $20 train frame')
    call(cpu, 0x71AF)
    sprite = bytearray(cpu.mem[0xE40:0xE40 + 63])
    for row in range(21):
        sprite[row * 3 + 2] = 0
    return bytes(sprite)


def all_level_sprites():
    outputs = {}
    for group in range(12):
        blob = depack(group)
        for within_group in range(9):
            level = group * 9 + within_group + 1
            outputs[level] = source_body(level, blob)
    unique = {sprite for sprite in outputs.values()}
    if len(outputs) != 108 or len(unique) != 1 or any(len(item) != 63 for item in unique):
        raise SystemExit('original $71AF train body changed between campaign levels')
    common_sprite = next(iter(unique))
    if runtime_spawn_body() != common_sprite:
        raise SystemExit('natural A1 train materialization differs from the extracted $20 body')
    return outputs, common_sprite


if __name__ == '__main__':
    levels, sprite = all_level_sprites()
    if '--json' in sys.argv:
        print(json.dumps(list(sprite), separators=(',', ':')))
    else:
        digest = hashlib.sha256(sprite).hexdigest()[:16]
        print(f'C64 train sprite parity ok: one $0800 body across {len(levels)} levels ({digest})')

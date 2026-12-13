#!/usr/bin/env python3
"""Capture the first train born in a natural C64 SPIEL -> START run.

Unlike the controlled $6AE5 startup/training oracles, this follows the source
menu and raster/IRQ handoff, then waits for the game's own $6BAF -> $6AE5 birth
path. It does not seed a train slot, station, destination, or sprite. The capture
is a static 320x200 VIC bitmap/sprite composite from the post-depack FLT trace,
not a full power-on/PRG [I] boot or cycle-exact raster emulation.
"""
from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

from export_c64_followup_menu_screens import (  # noqa: E402
    JoystickTraceCPU,
    run_irq_ticks,
    wait_for,
)
from export_c64_german_menu_base import (  # noqa: E402
    png_rgb,
    render_source_bitmap_pixels,
    run_to_natural_menu,
)
from export_c64_game_start_bitmap import (  # noqa: E402
    composite_bitmap_and_sprites,
    render_source_sprite_pixels,
    rgba_png,
)

BITMAP_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train-bitmap.png'
SPRITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train-sprites.png'
COMPOSITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train.png'
GAME_CHOOSER_WAIT = 0x8164
START_HITBOX = 0x18
GAME_STATE = 6
FIRST_BIRTH_PC = 0x6AE5
MAX_INSTRUCTIONS_TO_BIRTH = 14_000_000
IRQS_AFTER_BIRTH = 8


class BirthTraceCPU(JoystickTraceCPU):
    def __init__(self, memory: bytes | bytearray):
        super().__init__(memory)
        self.birth_events: list[dict[str, int]] = []

    def step(self) -> None:
        if self.PC == FIRST_BIRTH_PC:
            self.birth_events.append({
                'irq': self.irq_count,
                'cycles': self.cycles,
                'x': self.X,
                'destination': self.mem[0x6C22],
                'slotStatesBeforeBirth': bytes(self.mem[0x6C26:0x6C2D]),
            })
        super().step()


def run_capture(check: bool = False) -> dict[str, object]:
    cpu, startup_steps, main_wipe_steps, menu_irqs = run_to_natural_menu(BirthTraceCPU)
    assert cpu.PC == 0x8130 and cpu.mem[0x9E0C] == 1

    # Natural main-menu path: SPIEL, then the source START hitbox.
    run_irq_ticks(cpu, 0xF7, 45)  # RIGHT
    run_irq_ticks(cpu, 0xFD, 37)  # DOWN to SPIEL
    run_irq_ticks(cpu, 0xEF, 1)   # FIRE
    run_irq_ticks(cpu, 0xFF, 3)   # release
    wait_for(cpu,
             lambda: cpu.PC == GAME_CHOOSER_WAIT and cpu.mem[0x9E0C] == 2
                     and cpu.mem[0x879A] == 0xFF,
             'SPIEL-AUSWAHL input wait', 2_000_000)

    chooser_wipe_irq = cpu.irq_count
    chooser_wipe_steps = wait_for(
        cpu,
        lambda: cpu.PC == GAME_CHOOSER_WAIT and cpu.mem[0x9A97] == 0
                and cpu.mem[0x9A98] == 23 and cpu.irq_count > chooser_wipe_irq,
        'SPIEL-AUSWAHL source wipe completion', 1_000_000,
    )
    run_irq_ticks(cpu, 0xFB, 40)  # LEFT onto START
    assert (cpu.mem[0x955A], cpu.mem[0x955B]) == (110, 174)
    run_irq_ticks(cpu, 0xEF, 1)
    assert cpu.mem[0x939A] == START_HITBOX
    run_irq_ticks(cpu, 0xFF, 3)
    assert cpu.mem[0x879A] == START_HITBOX and cpu.mem[0x9E0C] == GAME_STATE

    start_irq = cpu.irq_count
    startup_slots = bytes(cpu.mem[0x6C26:0x6C2D])
    for instructions in range(MAX_INSTRUCTIONS_TO_BIRTH):
        if cpu.birth_events:
            break
        cpu.step()
    else:
        raise RuntimeError(
            f'no natural $6AE5 train birth within {MAX_INSTRUCTIONS_TO_BIRTH:,} instructions; '
            f'PC=${cpu.PC:04X}, state=${cpu.mem[0x9E0C]:02X}, '
            f'slots={bytes(cpu.mem[0x6C26:0x6C2D]).hex(" ")}')

    birth = cpu.birth_events[0]
    assert cpu.mem[0x9E0C] == GAME_STATE
    # The original materializer claims a real slot, then the source IRQ copies
    # the original frame bytes to VIC RAM and updates live sprite registers.
    post_birth_irq = cpu.irq_count
    target_irq = post_birth_irq + IRQS_AFTER_BIRTH
    while cpu.irq_count < target_irq:
        cpu.step()
    active_slots = [i for i, state in enumerate(cpu.mem[0x6C26:0x6C2D]) if state == 2]
    assert active_slots, 'source $6AE5 did not leave a materialized train slot'

    bitmap = render_source_bitmap_pixels(cpu)
    sprites = render_source_sprite_pixels(cpu)
    composite = composite_bitmap_and_sprites(bitmap, sprites)
    outputs = (
        (BITMAP_OUTPUT, png_rgb(320, 200, bitmap)),
        (SPRITE_OUTPUT, rgba_png(320, 200, sprites)),
        (COMPOSITE_OUTPUT, png_rgb(320, 200, composite)),
    )
    if check:
        for path, data in outputs:
            if not path.exists() or path.read_bytes() != data:
                raise AssertionError(f'stale natural first-train capture: {path.relative_to(ROOT)}')
    else:
        for path, data in outputs:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)

    active_sprite_pixels = sum(sprites[offset + 3] != 0
                               for offset in range(0, len(sprites), 4))
    sprite_slot_rasters = {}
    for slot in range(8):
        layer = render_source_sprite_pixels(cpu, {slot})
        points = [(offset // 4 % 320, offset // 4 // 320)
                  for offset in range(0, len(layer), 4) if layer[offset + 3]]
        sprite_slot_rasters[str(slot)] = {
            'opaquePixels': len(points),
            'bbox': ([min(x for x, _ in points), min(y for _, y in points),
                     max(x for x, _ in points), max(y for _, y in points)]
                     if points else None),
        }
    return {
        'sourcePath': 'natural post-depack FLT menu -> SPIEL -> START -> game IRQ',
        'startHitbox': f'${START_HITBOX:02X}',
        'gameState': cpu.mem[0x9E0C],
        'startupInstructions': startup_steps,
        'mainMenuWipeInstructions': main_wipe_steps,
        'gameChooserWipeInstructions': chooser_wipe_steps,
        'instructionsUntilFirstSourceBirth': instructions + 1,
        'irqsFromStartSelectionToBirth': birth['irq'] - start_irq,
        'firstBirthPC': f'${FIRST_BIRTH_PC:04X}',
        'destinationIndexAtBirth': birth['destination'],
        'sourceSlotStatesAtGameEntry': startup_slots.hex(' '),
        'sourceSlotStatesBeforeBirth': birth['slotStatesBeforeBirth'].hex(' '),
        'sourceSlotStatesAtCapture': bytes(cpu.mem[0x6C26:0x6C2D]).hex(' '),
        'activeTrainSlotsAtCapture': active_slots,
        'irqsAfterBirthAtCapture': cpu.irq_count - birth['irq'],
        'liveSpriteEnabled': f'${cpu.vic[0x15]:02X}',
        'liveSpriteX': cpu.vic[0],
        'liveSpriteY': cpu.vic[1],
        'opaqueSpritePixels': active_sprite_pixels,
        'spriteSlotRasters': sprite_slot_rasters,
        'bitmapLayer': str(BITMAP_OUTPUT.relative_to(ROOT)),
        'spriteLayer': str(SPRITE_OUTPUT.relative_to(ROOT)),
        'composite': str(COMPOSITE_OUTPUT.relative_to(ROOT)),
        'note': 'The original source $6AE5 birth path ran naturally; renderer samples the current VIC bitmap and sprite RAM. No train, slot, destination, or sprite data were seeded by this probe.',
    }


def main() -> int:
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='compare all three PNGs byte-for-byte')
    args = parser.parse_args()
    print(json.dumps(run_capture(args.check), indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

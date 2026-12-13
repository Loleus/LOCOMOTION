#!/usr/bin/env python3
"""Naturally reach and capture the C64 editor's parameter screen.

Starts from the post-depack FLT snapshot, chooses EDITOR, then selects the
PARAMETER action with joystick/FIRE input. DATAA is supplied only at the KERNAL
LOAD boundary so the original loader/depacker runs; the screenshot is a trace
of that controlled payload, not a claim about any historical M-X file.
"""
from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

from c64_editor_bank_branch_probe import (  # noqa: E402
    BANK_START,
    EditorProbeCPU,
    MENU_SELECTION,
    MENU_STATE,
)
from export_c64_followup_menu_screens import run_irq_ticks, wait_for  # noqa: E402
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

PARAMETER_ACTION = 0x0D
PARAMETER_INPUT_WAIT = 0x83C0
PARAMETER_SETTLE_INSTRUCTIONS = 2_000_000
PARAMETER_SCREEN = ROOT / 'tools/visuals/c64-editor-parameter-screen.png'
BITMAP_LAYER = ROOT / 'tools/visuals/c64-editor-parameter-bitmap.png'
SPRITE_LAYER = ROOT / 'tools/visuals/c64-editor-parameter-sprites.png'


def main() -> int:
    prg = (ROOT / 'asm' / 'LOCOMOTION DATAA.PRG').read_bytes()
    load_address = prg[0] | (prg[1] << 8)
    if load_address != BANK_START:
        raise AssertionError(f'DATAA PRG starts at ${load_address:04X}, expected $7B00')
    cpu, startup_steps, initial_wipe_steps, _ = run_to_natural_menu(
        lambda memory: EditorProbeCPU(memory, (load_address, prg[2:])))

    # Natural main-menu selection: RIGHT, DOWN to EDITOR, FIRE, release.
    run_irq_ticks(cpu, 0xF7, 45)
    run_irq_ticks(cpu, 0xFD, 58)
    run_irq_ticks(cpu, 0xEF, 1)
    run_irq_ticks(cpu, 0xFF, 3)
    wait_for(cpu,
             lambda: cpu.PC == 0x8231 and cpu.mem[MENU_STATE] == 4
                     and cpu.mem[MENU_SELECTION] == 0xFF,
             'editor-choice menu input wait', 2_000_000)

    # Reach the PARAMETER hitbox using source cursor motion and hit testing.
    run_irq_ticks(cpu, 0xFB, 54)  # LEFT
    run_irq_ticks(cpu, 0xFE, 43)  # UP to the button row
    run_irq_ticks(cpu, 0xF7, 80)  # RIGHT across the editor menu
    cursor = (cpu.mem[0x955A], cpu.mem[0x955B])
    run_irq_ticks(cpu, 0xEF, 2)   # FIRE
    assert cpu.mem[0x939A] == PARAMETER_ACTION, (
        f'expected PARAMETER hitbox ${PARAMETER_ACTION:02X}, '
        f'got ${cpu.mem[0x939A]:02X} at cursor {cursor}')
    run_irq_ticks(cpu, 0xFF, 3)   # release commits the source selection
    assert cpu.mem[MENU_SELECTION] == PARAMETER_ACTION

    # Let the source action load/depack, draw the parameter screen, and reach
    # its own input loop. This is later than the menu-state change alone.
    for instructions in range(3_000_000):
        if (cpu.PC == PARAMETER_INPUT_WAIT and cpu.mem[MENU_STATE] == 5
                and cpu.mem[MENU_SELECTION] == 0xFF and cpu.vic[0x11] & 0x20):
            break
        cpu.step()
    else:
        raise RuntimeError(
            f'parameter input wait not reached; PC=${cpu.PC:04X}, '
            f'state=${cpu.mem[MENU_STATE]:02X}, selection=${cpu.mem[MENU_SELECTION]:02X}')

    # The source redraw settles over continued IRQ/input cycles; avoid sampling
    # the interim partial panel immediately after the first input wait.
    for _ in range(PARAMETER_SETTLE_INSTRUCTIONS):
        cpu.step()
    bitmap = render_source_bitmap_pixels(cpu)
    sprites = render_source_sprite_pixels(cpu)
    composite = composite_bitmap_and_sprites(bitmap, sprites)
    PARAMETER_SCREEN.parent.mkdir(parents=True, exist_ok=True)
    PARAMETER_SCREEN.write_bytes(png_rgb(320, 200, composite))
    BITMAP_LAYER.write_bytes(png_rgb(320, 200, bitmap))
    SPRITE_LAYER.write_bytes(rgba_png(320, 200, sprites))
    opaque_sprite_pixels = sum(sprites[i + 3] != 0 for i in range(0, len(sprites), 4))

    print(json.dumps({
        'naturalSelection': 'EDITOR -> PARAMETER',
        'selectedAction': f'${PARAMETER_ACTION:02X}',
        'hitCandidateClearedAfterRelease': cpu.mem[0x939A] == 0xFF,
        'cursorCoordinates': list(cursor),
        'parameterState': f'${cpu.mem[MENU_STATE]:02X}',
        'inputWaitAddress': f'${PARAMETER_INPUT_WAIT:04X}',
        'pcAtCapture': f'${cpu.PC:04X}',
        'vicMode': {
            'D011': f'${cpu.vic[0x11]:02X}',
            'D016': f'${cpu.vic[0x16]:02X}',
            'D018': f'${cpu.vic[0x18]:02X}',
        },
        'settleInstructions': PARAMETER_SETTLE_INSTRUCTIONS,
        'startupInstructions': startup_steps,
        'initialMenuWipeInstructions': initial_wipe_steps,
        'instructionsAfterParameterClick': instructions + 1,
        'kernelLoadIntercepts': cpu.disk_loads,
        'testPayload': 'LOCOMOTION DATAA.PRG supplied at KERNAL LOAD boundary',
        'opaqueSpritePixels': opaque_sprite_pixels,
        'composite': str(PARAMETER_SCREEN.relative_to(ROOT)),
        'bitmapLayer': str(BITMAP_LAYER.relative_to(ROOT)),
        'spriteLayer': str(SPRITE_LAYER.relative_to(ROOT)),
    }, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

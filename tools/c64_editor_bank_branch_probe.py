#!/usr/bin/env python3
"""Controlled probe of the C64 editor's first action and DATA-bank loading.

The run naturally boots the post-depack FLT snapshot and uses joystick input
to select EDITOR, move to BRETT EDITOR and press FIRE. It then follows the
original action branch through the bank loader into the editor loop.

By default the raster harness's KERNAL calls remain RTS stubs. With
--dataa-for-m, the KERNAL LOAD boundary is serviced using the original
compressed DATAA.PRG payload while the source $CFA0/$B500 load/depack code runs.
This supplies bytes at the LOAD boundary only to exercise the original
loader/depacker; it does not claim anything about historical M-bank contents.
The optional --export-empty-board flag captures the original VIC bitmap and
sprite composite at the first editor input-loop entry, before any cell changes;
separate bitmap and transparent sprite layers are saved for audit.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

from export_c64_followup_menu_screens import (  # noqa: E402
    JoystickTraceCPU,
    MENU_SELECTION,
    MENU_STATE,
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

EDITOR_MENU_WAIT = 0x8231
EDITOR_ACTION_BRETT = 0x0C
KERNAL_LOAD = 0xFFD5
BANK_START = 0x7B00
EMPTY_BOARD_PNG = ROOT / 'game/public/gfx/c64/editor-empty-board.png'
EMPTY_BOARD_BITMAP_PNG = ROOT / 'tools/visuals/c64-editor-empty-board-bitmap.png'
EMPTY_BOARD_SPRITES_PNG = ROOT / 'tools/visuals/c64-editor-empty-board-sprites.png'


class EditorProbeCPU(JoystickTraceCPU):
    def __init__(self, memory: bytes | bytearray, load_image: tuple[int, bytes] | None):
        super().__init__(memory)
        self.load_image = load_image
        self.disk_loads = 0

    def step(self) -> None:
        if self.PC == KERNAL_LOAD and self.load_image is not None:
            load_address, payload = self.load_image
            end = load_address + len(payload)
            self.mem[load_address:end] = payload
            self.mem[0xAE] = end & 0xFF
            self.mem[0xAF] = end >> 8
            self.A = 0  # KERNAL LOAD success
            self.C = 0
            lo = self.pop()
            hi = self.pop()
            self.PC = (((hi << 8) | lo) + 1) & 0xFFFF
            self.disk_loads += 1
            return
        super().step()


def run(dataa_for_m: bool, fire_first_cell: bool, export_empty_board: bool,
        max_instructions: int) -> dict[str, object]:
    load_image = None
    if dataa_for_m:
        prg = (ROOT / 'asm' / 'LOCOMOTION DATAA.PRG').read_bytes()
        load_address = prg[0] | (prg[1] << 8)
        if load_address != BANK_START:
            raise AssertionError(f'DATAA PRG starts at ${load_address:04X}, expected $7B00')
        load_image = (load_address, prg[2:])

    cpu, boot_steps, initial_wipe, _ = run_to_natural_menu(
        lambda memory: EditorProbeCPU(memory, load_image))
    run_irq_ticks(cpu, 0xF7, 45)  # RIGHT from the main menu's source cursor
    run_irq_ticks(cpu, 0xFD, 58)  # DOWN to EDITOR
    run_irq_ticks(cpu, 0xEF, 1)   # FIRE
    run_irq_ticks(cpu, 0xFF, 3)   # release
    wait_for(cpu,
             lambda: cpu.PC == EDITOR_MENU_WAIT and cpu.mem[MENU_STATE] == 4
                     and cpu.mem[MENU_SELECTION] == 0xFF,
             'natural editor menu', 2_000_000)

    # Reach BRETT EDITOR through the original cursor movement, hit-test, FIRE,
    # and release path. These timings are deterministic for this PAL trace.
    run_irq_ticks(cpu, 0xFB, 54)  # LEFT from the inherited cursor position
    run_irq_ticks(cpu, 0xFE, 43)  # UP into the first editor-button hitbox
    assert (cpu.mem[0x955A], cpu.mem[0x955B]) == (0x80, 0x82), (
        f'unexpected editor cursor point: ${cpu.mem[0x955A]:02X}/${cpu.mem[0x955B]:02X}')
    run_irq_ticks(cpu, 0xEF, 2)  # FIRE sets the source hit candidate
    assert cpu.mem[0x939A] == EDITOR_ACTION_BRETT, (
        f'expected BRETT EDITOR hitbox ${EDITOR_ACTION_BRETT:02X}, got ${cpu.mem[0x939A]:02X}')
    run_irq_ticks(cpu, 0xFF, 3)  # release commits candidate to $879A
    assert cpu.mem[MENU_SELECTION] == EDITOR_ACTION_BRETT

    path_hits: list[tuple[int, int]] = []
    for instruction in range(max_instructions):
        if cpu.PC in (0x8267, 0x82FA, 0x9D6E, 0xCFA0,
                      KERNAL_LOAD, 0xB500, 0xCFC2,
                      0x6800, 0x6909, 0x6982, 0x6852, 0x9162, 0x8EBA):
            path_hits.append((instruction, cpu.PC))
        cpu.step()
        if cpu.PC in (0x9162, 0x8EBA):
            break
        if (dataa_for_m and cpu.PC == 0x6852
                and cpu.mem[0x20] == 1 and cpu.disk_loads):
            break

    empty_board_capture = None
    if export_empty_board:
        if cpu.PC != 0x6852 or cpu.mem[0x20] != 1:
            raise RuntimeError('empty-board capture requires the source editor loop; use --dataa-for-m')
        bitmap = render_source_bitmap_pixels(cpu)
        sprites = render_source_sprite_pixels(cpu)
        composite = composite_bitmap_and_sprites(bitmap, sprites)
        EMPTY_BOARD_PNG.parent.mkdir(parents=True, exist_ok=True)
        EMPTY_BOARD_BITMAP_PNG.parent.mkdir(parents=True, exist_ok=True)
        EMPTY_BOARD_PNG.write_bytes(png_rgb(320, 200, composite))
        EMPTY_BOARD_BITMAP_PNG.write_bytes(png_rgb(320, 200, bitmap))
        EMPTY_BOARD_SPRITES_PNG.write_bytes(rgba_png(320, 200, sprites))
        empty_board_capture = str(EMPTY_BOARD_PNG.relative_to(ROOT))

    fire_result = None
    if fire_first_cell:
        if cpu.PC != 0x6852 or cpu.mem[0x20] != 1:
            raise RuntimeError('FIRE probe requires the source editor loop at $6852; use --dataa-for-m')
        map_before = bytes(cpu.mem[0x78E5:0x78E5 + 13 * 8])
        bank_before = bytes(cpu.mem[0x7B00:0x7BF0])
        bitmap_before = bytes(cpu.mem[0x2000:0x4000])
        run_irq_ticks(cpu, 0x6F, 1)  # source edit FIRE combination at cell (0,0)
        for action_instruction in range(100_000):
            cpu.step()
            if cpu.PC == 0x6852 and action_instruction > 0:
                break
        else:
            raise RuntimeError(f'editor FIRE did not return to $6852; PC=${cpu.PC:04X}')
        map_after = bytes(cpu.mem[0x78E5:0x78E5 + 13 * 8])
        bank_after = bytes(cpu.mem[0x7B00:0x7BF0])
        bitmap_after = bytes(cpu.mem[0x2000:0x4000])
        fire_result = {
            'sourceCell': [0, 0],
            'mapChanges': [{'index': i, 'from': f'${before:02X}', 'to': f'${after:02X}'}
                           for i, (before, after) in enumerate(zip(map_before, map_after))
                           if before != after],
            'bankMapChanges': [{'offset': i, 'from': f'${before:02X}', 'to': f'${after:02X}'}
                               for i, (before, after) in enumerate(zip(bank_before, bank_after))
                               if before != after],
            'bitmapBytesChanged': sum(before != after
                                      for before, after in zip(bitmap_before, bitmap_after)),
            'editorSelection': f'${cpu.mem[0x52]:02X}',
        }
        run_irq_ticks(cpu, 0xFF, 3)  # release FIRE after the original handler consumed it

    return {
        'dataaPayloadSubstitutedForM': dataa_for_m,
        'fireFirstCellProbe': fire_result,
        'emptyBoardCapture': empty_board_capture,
        'startupInstructions': boot_steps,
        'initialMenuWipeInstructions': initial_wipe,
        'kernelLoadIntercepts': cpu.disk_loads,
        'instructionsAfterAction': instruction + 1,
        'pathHits': [{'instruction': step, 'pc': f'${pc:04X}'}
                     for step, pc in path_hits],
        'finalPC': f'${cpu.PC:04X}',
        'finalOpcode': f'${cpu.rd(cpu.PC):02X}',
        'menuState': f'${cpu.mem[MENU_STATE]:02X}',
        'editorMode': f'${cpu.mem[0x20]:02X}',
        'loadStatusLatch': f'${cpu.mem[0x9E0B]:02X}',
        'irqCount': cpu.irq_count,
        'bankPrefix': bytes(cpu.mem[BANK_START:BANK_START + 16]).hex(' '),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dataa-for-m', action='store_true',
                        help='supply compressed DATAA bytes at KERNAL LOAD to exercise the original loader/depacker')
    parser.add_argument('--fire-first-cell', action='store_true',
                        help='after reaching the editor loop, perform one source FIRE action at cell (0,0); requires --dataa-for-m')
    parser.add_argument('--export-empty-board', action='store_true',
                        help='save the original VIC bitmap at first editor-loop entry; requires --dataa-for-m')
    parser.add_argument('--max-instructions', type=int, default=2_000_000)
    args = parser.parse_args()
    if args.max_instructions <= 0:
        parser.error('--max-instructions must be positive')
    if args.fire_first_cell and not args.dataa_for_m:
        parser.error('--fire-first-cell requires --dataa-for-m')
    if args.export_empty_board and not args.dataa_for_m:
        parser.error('--export-empty-board requires --dataa-for-m')
    print(json.dumps(run(args.dataa_for_m, args.fire_first_cell,
                         args.export_empty_board, args.max_instructions), indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

#!/usr/bin/env python3
"""Controlled probe of the C64 editor's first action and DATA-bank loading.

The run naturally boots the post-depack FLT snapshot and reaches the German
EDITOR main menu using joystick input. It then seeds the already-observed
selection result $879A=$0C (BRETT EDITOR) to isolate that branch; this is not a
natural click capture.

By default the raster harness's KERNAL calls remain RTS stubs. With
--dataa-for-m, the KERNAL LOAD boundary is serviced using the original
compressed DATAA.PRG payload while the source $CFA0/$B500 load/depack code runs.
This is a controlled stand-in for unavailable DATAM, not a claim about the
historical M-bank contents. Neither mode produces an editor screenshot.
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
from export_c64_german_menu_base import run_to_natural_menu  # noqa: E402

EDITOR_MENU_WAIT = 0x8231
EDITOR_ACTION_BRETT = 0x0C
KERNAL_LOAD = 0xFFD5
BANK_START = 0x7B00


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


def run(dataa_for_m: bool, max_instructions: int) -> dict[str, object]:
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

    # Selection is deliberately seeded here; only the prior screen transition
    # and initial editor menu are reached through natural source execution.
    cpu.mem[MENU_SELECTION] = EDITOR_ACTION_BRETT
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

    return {
        'dataaPayloadSubstitutedForM': dataa_for_m,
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
                        help='substitute the compressed DATAA PRG for unavailable DATAM at KERNAL LOAD')
    parser.add_argument('--max-instructions', type=int, default=2_000_000)
    args = parser.parse_args()
    if args.max_instructions <= 0:
        parser.error('--max-instructions must be positive')
    print(json.dumps(run(args.dataa_for_m, args.max_instructions), indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

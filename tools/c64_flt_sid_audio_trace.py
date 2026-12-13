#!/usr/bin/env python3
"""Trace SID writes during natural post-depack Fairlight FLT startup/menu.

Reuses the original path in export_c64_german_menu_base.py, including the
source text cards, PRESTIGE/LOCOMOTION images, final menu and IRQ sprite wipe.
It records SID writes only; this does not synthesize audio or prove the PRG [I]
path/inter-board music.
"""
from __future__ import annotations

import collections
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import export_c64_german_menu_base as menu


class SIDMenuTraceCPU(menu.MenuTraceCPU):
    def __init__(self, memory):
        super().__init__(memory)
        self.sid_writes: list[tuple[int, int, int, int, int]] = []

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        value &= 0xFF
        if self.io_visible() and 0xD400 <= address <= 0xD418:
            self.sid_writes.append((self.PC, address, value, self.cycles, self.irq_count))
        super().wr(address, value)


def main() -> None:
    cpu, boot_steps, wipe_steps, irq_count = menu.run_to_natural_menu(SIDMenuTraceCPU)
    by_register = collections.Counter(address for _, address, _, _, _ in cpu.sid_writes)
    by_pc = collections.Counter(pc for pc, _, _, _, _ in cpu.sid_writes)
    output = {
        "source": "post-depack Fairlight FLT from tools/unpacked_game.bin",
        "bootInstructionsToMenu": boot_steps,
        "wipeInstructions": wipe_steps,
        "rasterIRQs": irq_count,
        "audioDriverIRQEntryCalls": cpu.pc_hits.get(0xA4CE, 0),
        "sidWriteCount": len(cpu.sid_writes),
        "sidWritesByRegister": {f"${a:04X}": n for a, n in sorted(by_register.items())},
        "sidWritesByPC": {f"${pc:04X}": n for pc, n in sorted(by_pc.items())},
        "firstSidWrites": [
            {"pc": f"${pc:04X}", "register": f"${address:04X}", "value": value,
             "cycles": cycles, "irq": irq}
            for pc, address, value, cycles, irq in cpu.sid_writes[:32]
        ],
        "note": "SID writes are observed in the natural FLT menu path; no SID synthesis, cycle-exact VIC DMA, or PRG [I] claim.",
    }
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()

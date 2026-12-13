#!/usr/bin/env python3
"""Trace the original SID players on the natural post-depack Fairlight path.

Default: source text cards, PRESTIGE/LOCOMOTION images, final menu and wipe.
With --start-game: continue through joystick SPIEL -> START into board state 6
and sample five million more source instructions, including the IRQ handoff.
This records writes only; it does not synthesize audio or prove PRG [I].
"""
from __future__ import annotations

import argparse
import collections
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import export_c64_german_menu_base as menu
import export_c64_followup_menu_screens as followup


TRACE_PCS = {
    0x8628: "FLT IRQ",
    0x6DBE: "game IRQ vector entry",
    0x6DC0: "game IRQ body",
    0xA4CE: "FLT SID player",
    0x6912: "game SID setup call",
    0x7D00: "game SID driver init",
    0x7D03: "game SID driver tick",
}


class SIDMenuTraceCPU(followup.JoystickTraceCPU):
    def __init__(self, memory):
        super().__init__(memory)
        self.sid_writes: list[tuple[int, int, int, int, int]] = []
        self.vector_writes: list[tuple[int, int, int, int, int, int]] = []
        self.trace_hits: list[tuple[int, int, int, int]] = []

    def step(self) -> None:
        if self.PC in TRACE_PCS:
            self.trace_hits.append((self.irq_count, self.PC, self.frame, self.raster))
        super().step()

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        value &= 0xFF
        if self.io_visible() and 0xD400 <= address <= 0xD418:
            self.sid_writes.append((self.PC, address, value, self.cycles, self.irq_count))
        if address in (0xFFFE, 0xFFFF):
            self.vector_writes.append((self.PC, address, value, self.irq_count, self.frame, self.raster))
        super().wr(address, value)


def run_natural_start(cpu: SIDMenuTraceCPU) -> dict:
    """Follow the original joystick/menu path through the board-state IRQ handoff."""
    assert cpu.PC == menu.MENU_WAIT and cpu.mem[0x9E0C] == 1
    followup.run_irq_ticks(cpu, 0xF7, 45)  # main menu RIGHT
    followup.run_irq_ticks(cpu, 0xFD, 37)  # onto SPIEL
    followup.run_irq_ticks(cpu, 0xEF, 1)   # FIRE
    followup.run_irq_ticks(cpu, 0xFF, 3)   # release
    followup.wait_for(
        cpu,
        lambda: cpu.PC == 0x8164 and cpu.mem[0x9E0C] == 2 and cpu.mem[0x879A] == 0xFF,
        "SPIEL-AUSWAHL input wait", 2_000_000)
    wipe_irq = cpu.irq_count
    followup.wait_for(
        cpu,
        lambda: cpu.PC == 0x8164 and cpu.mem[0x9A97] == 0
        and cpu.mem[0x9A98] == 23 and cpu.irq_count > wipe_irq,
        "SPIEL-AUSWAHL source wipe", 1_000_000)

    followup.run_irq_ticks(cpu, 0xFB, 40)  # LEFT onto START
    assert (cpu.mem[0x955A], cpu.mem[0x955B]) == (110, 174)
    followup.run_irq_ticks(cpu, 0xEF, 1)
    assert cpu.mem[0x939A] == 0x18
    followup.run_irq_ticks(cpu, 0xFF, 3)
    assert cpu.mem[0x879A] == 0x18 and cpu.mem[0x9E0C] == 6
    start_irq = cpu.irq_count
    before_start = {pc: cpu.pc_hits.get(pc, 0) for pc in TRACE_PCS}

    post_start_steps = 5_000_000
    for _ in range(post_start_steps):
        cpu.step()
    assert cpu.PC == 0x7730 and cpu.mem[0x9E0C] == 6, (
        f"source board-state sample moved: PC=${cpu.PC:04X}, state=${cpu.mem[0x9E0C]:02X}")

    post_hits = [hit for hit in cpu.trace_hits if hit[0] > start_irq]
    post_counts = collections.Counter(pc for _, pc, _, _ in post_hits)
    vector_writes = [
        {"pc": f"${pc:04X}", "address": f"${address:04X}", "value": value,
         "irq": irq, "frame": frame, "raster": raster}
        for pc, address, value, irq, frame, raster in cpu.vector_writes
        if irq >= start_irq
    ]
    last_music = max((hit for hit in post_hits if hit[1] == 0xA4CE), default=None)
    last_flt_irq = max((hit for hit in post_hits if hit[1] == 0x8628), default=None)
    first_game_irq = min((hit for hit in post_hits if hit[1] == 0x6DBE), default=None)
    first_game_body = min((hit for hit in post_hits if hit[1] == 0x6DC0), default=None)
    setup_call = next((hit for hit in post_hits if hit[1] == 0x6912), None)
    driver_init = next((hit for hit in post_hits if hit[1] == 0x7D00), None)
    assert last_music and driver_init and first_game_irq and first_game_body and last_flt_irq
    assert last_music[0] == driver_init[0] == last_flt_irq[0]
    assert last_music[0] < first_game_irq[0]
    low_vector = next((item for item in vector_writes
                       if item["address"] == "$FFFE" and item["value"] == 0xBE), None)
    high_vector = next((item for item in vector_writes
                        if item["address"] == "$FFFF" and item["value"] == 0x6D), None)
    assert low_vector and high_vector
    assert low_vector["irq"] == high_vector["irq"] == last_music[0]
    assert last_music[3] < low_vector["raster"] == high_vector["raster"] < driver_init[3]
    final_irq_vector = cpu.mem[0xFFFE] | (cpu.mem[0xFFFF] << 8)
    assert final_irq_vector == 0x6DBE
    assert first_game_irq[0] == low_vector["irq"] + 1
    assert first_game_body[0] == first_game_irq[0]
    assert not any(pc == 0xA4CE and irq >= first_game_irq[0]
                   for irq, pc, _, _ in post_hits), "FLT SID player still ran after gameplay IRQ handoff"

    return {
        "startSelectionIRQ": start_irq,
        "postStartInstructions": post_start_steps,
        "samplePC": f"${cpu.PC:04X}",
        "sampleState": cpu.mem[0x9E0C],
        "postStartIRQCount": cpu.irq_count - start_irq,
        "postStartCalls": {TRACE_PCS[pc]: post_counts.get(pc, 0) for pc in TRACE_PCS},
        "lastFLTSIDPlayer": {"irq": last_music[0], "frame": last_music[2], "raster": last_music[3]},
        "gameDriverInit": {"irq": driver_init[0], "frame": driver_init[2], "raster": driver_init[3]},
        "gameSetupCall": ({"irq": setup_call[0], "frame": setup_call[2], "raster": setup_call[3]}
                           if setup_call else None),
        "firstGameplayIRQ": {"vector": "$6DBE", "irq": first_game_irq[0],
                             "frame": first_game_irq[2], "raster": first_game_irq[3]},
        "firstGameplayIRQBody": {"pc": "$6DC0", "irq": first_game_body[0],
                                 "frame": first_game_body[2], "raster": first_game_body[3]},
        "fltMusicContinuesAfterStartIRQs": post_counts.get(0xA4CE, 0),
        "gameSIDDriverTicksAfterHandoff": sum(
            1 for irq, pc, _, _ in post_hits if pc == 0x7D03 and irq >= first_game_irq[0]),
        "irqVectorWritesAfterStart": vector_writes,
        "finalIRQVector": f"${cpu.mem[0xFFFE] | (cpu.mem[0xFFFF] << 8):04X}",
        "callCountsBeforeStart": {TRACE_PCS[pc]: before_start[pc] for pc in TRACE_PCS},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start-game", action="store_true",
                        help="continue from the natural menu through SPIEL/START and the board-state IRQ handoff")
    args = parser.parse_args()
    cpu, boot_steps, wipe_steps, irq_count = menu.run_to_natural_menu(SIDMenuTraceCPU)
    start_trace = run_natural_start(cpu) if args.start_game else None
    by_register = collections.Counter(address for _, address, _, _, _ in cpu.sid_writes)
    by_pc = collections.Counter(pc for pc, _, _, _, _ in cpu.sid_writes)
    output = {
        "source": "post-depack Fairlight FLT from tools/unpacked_game.bin",
        "bootInstructionsToMenu": boot_steps,
        "wipeInstructions": wipe_steps,
        "rasterIRQs": cpu.irq_count if args.start_game else irq_count,
        "audioDriverIRQEntryCalls": cpu.pc_hits.get(0xA4CE, 0),
        "sidWriteCount": len(cpu.sid_writes),
        "sidWritesByRegister": {f"${a:04X}": n for a, n in sorted(by_register.items())},
        "sidWritesByPC": {f"${pc:04X}": n for pc, n in sorted(by_pc.items())},
        "firstSidWrites": [
            {"pc": f"${pc:04X}", "register": f"${address:04X}", "value": value,
             "cycles": cycles, "irq": irq}
            for pc, address, value, cycles, irq in cpu.sid_writes[:32]
        ],
        "naturalStartTrace": start_trace,
        "note": "SID writes are observed, not synthesized. The optional natural START path is post-depack FLT, not PRG [I] or cycle-exact VIC/SID output.",
    }
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()

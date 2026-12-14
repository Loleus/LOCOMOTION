#!/usr/bin/env python3
"""Trace source train updates at 6510 instruction-cycle resolution.

This is a controlled A1 source run (B -> A, northbound), not the user's exact
browser scene. It executes the original $6DC0 IRQ handler on the PAL raster
machine and timestamps writes to source position/frame RAM, active sprite RAM,
and VIC position registers. Writes are assigned to the nominal final cycle of their 6502 store
instruction by instruction-length accounting; the CPU core does not execute
individual bus phases or delay stores for VIC DMA. The diagnostic CPU also
omits badline steals and pixel fetches, so these are estimated CPU-side store
timestamps, not cycle-exact displayed pixels.
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import c64_startup_order as startup
from c64_raster_machine import C64RasterCPU
from extract_tiles import clean_capture
import json

TRAIN_FRAMES = json.loads((ROOT / "game/src/data/c64TrainFrames.json").read_text())

MAIN_LOOP = 0x02F0
IRQ_VECTOR = 0x6DBE
IRQ_ENTRY = 0x6DC0
FIRST_LINE = 0xE9
SPRITE_BASE = 0x0E40


def tracked(address: int) -> bool:
    return (address in (0x0070, 0x781D, 0x781E)
            or SPRITE_BASE <= address < SPRITE_BASE + 63
            or (0xD000 <= address <= 0xD01F and address != 0xD019))


class TrainCycleCPU(C64RasterCPU):
    def __init__(self, memory: bytes | bytearray):
        super().__init__(memory)
        self.capture_writes = False
        self.current_pc = -1
        self.pending_writes: list[tuple[int, int, int, int]] = []
        self.write_trace: list[dict[str, int]] = []
        self.irq_trace: list[dict[str, int]] = []
        self.milestones: list[dict[str, object]] = []

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        value &= 0xFF
        if self.capture_writes and tracked(address):
            old = (self.vic[address - 0xD000] if 0xD000 <= address <= 0xD03F
                   else self.mem[address])
            if old != value:
                self.pending_writes.append((address, value, self.current_pc, old))
        super().wr(address, value)

    def _interrupt(self) -> None:
        self.irq_trace.append({
            "irq": self.irq_count + 1,
            "cycle": self.cycles,
            "frame": self.cycles // (self.cycles_per_line * self.lines_per_frame),
            "line": self.raster,
            "cycleInLine": self.cycles % self.cycles_per_line,
            "pc": self.PC,
        })
        super()._interrupt()

    def step(self) -> None:
        self.current_pc = self.PC
        start_cycle = self.cycles
        self.pending_writes.clear()
        super().step()
        if self.capture_writes and self.pending_writes:
            # 6502 stores perform their write on the instruction's final bus
            # cycle. The CPU model executes semantics before advancing time;
            # shift the observation to that final cycle for the timeline.
            bus_cycle = max(start_cycle, self.cycles - 1)
            absolute_line, cycle_in_line = divmod(bus_cycle, self.cycles_per_line)
            frame, line = divmod(absolute_line, self.lines_per_frame)
            for address, value, pc, old in self.pending_writes:
                self.write_trace.append({
                    "cycle": bus_cycle,
                    "frame": frame,
                    "line": line,
                    "cycleInLine": cycle_in_line,
                    "pc": pc,
                    "address": address,
                    "value": value,
                    "old": old,
                    "irq": self.irq_count,
                })


def build_cpu() -> TrainCycleCPU:
    prepared = startup.prepare(1, 1, 0x1B)
    capture = clean_capture(0, 2)  # original A1 display pages
    cpu = TrainCycleCPU(prepared.mem)
    cpu.mem[1] = 0x35
    cpu.mem[0x0400:0x07F8] = capture[0x0400:0x07F8]
    cpu.mem[0x2000:0x3F40] = capture[0x2000:0x3F40]
    cpu.vic[:] = capture[0xD000:0xD040]
    cpu.color_ram[:] = bytes(value & 0x0F for value in capture[0xD800:0xDC00])

    # Use the original birth and sprite-builder routines; no sprite bytes,
    # VIC coordinates, or frame IDs are injected by this audit.
    cpu.mem[0x6C22] = 0  # destination A
    cpu.X = 1             # source station B
    startup.call(cpu, 0x6AE5)
    if cpu.mem[0x6C26] != 2 or cpu.mem[0x70] != 0x34:
        raise AssertionError("original $6AE5 did not create the blank B->A train in slot 0")
    startup.call(cpu, 0x71AF)
    startup.call(cpu, 0x727E)
    if cpu.mem[0x07F8] != 0x39:
        raise AssertionError("source sprite builder did not install slot-0 pointer $39")

    cpu.mem[MAIN_LOOP:MAIN_LOOP + 3] = bytes((0x4C, MAIN_LOOP & 0xFF, MAIN_LOOP >> 8))
    cpu.mem[0xFFFE:0x10000] = bytes((IRQ_VECTOR & 0xFF, IRQ_VECTOR >> 8))
    cpu.vic[0x11] = 0x3B
    cpu.vic[0x12] = 0xEA
    cpu.vic[0x1A] = 0x01
    cpu.vic[0x19] = 0
    cpu.raster = FIRST_LINE
    cpu.cycles = FIRST_LINE * cpu.cycles_per_line
    cpu.PC = MAIN_LOOP
    cpu.SP = 0xFF
    cpu.I = 0
    cpu.capture_writes = True
    return cpu


def visible_state(cpu: TrainCycleCPU) -> tuple[int, int, int, int, int, bytes]:
    return (cpu.mem[0x70], cpu.mem[0x781D], cpu.mem[0x781E], cpu.vic[0], cpu.vic[1],
            bytes(cpu.mem[SPRITE_BASE:SPRITE_BASE + 63]))


def run_until_first_north_step(cpu: TrainCycleCPU, max_irqs: int = 400) -> None:
    initial_y = cpu.mem[0x781E]
    previous_state = visible_state(cpu)
    for _ in range(max_irqs):
        previous_irq = cpu.irq_count
        cpu.write_trace.clear()
        cpu.irq_trace.clear()
        for _instruction in range(100_000):
            cpu.step()
            if cpu.irq_count > previous_irq and cpu.PC == MAIN_LOOP:
                break
        else:
            raise RuntimeError(f"IRQ did not return to main loop; PC=${cpu.PC:04X}")
        state = visible_state(cpu)
        if state != previous_state:
            cpu.milestones.append({
                "irq": cpu.irq_trace[0],
                "before": previous_state,
                "after": state,
                "writes": list(cpu.write_trace),
            })
        previous_state = state
        if cpu.mem[0x781E] != initial_y and cpu.vic[1] == cpu.mem[0x781E]:
            return
    raise RuntimeError(f"source train Y did not move and project within {max_irqs} IRQs")


def body_frame_matches(cpu: TrainCycleCPU, frame_id: int) -> bool:
    frame = TRAIN_FRAMES[f"{frame_id:02x}"]
    active = bytes(cpu.mem[SPRITE_BASE + row * 3 + column]
                   for row in range(21) for column in (0, 1))
    expected = bytes(frame[row * 3 + column]
                     for row in range(21) for column in (0, 1))
    return active == expected


def run_until_first_turn_projection(cpu: TrainCycleCPU, max_irqs: int = 500) -> None:
    initial_frame = cpu.mem[0x70]
    target_frame: int | None = None
    for _ in range(max_irqs):
        before = visible_state(cpu)
        previous_irq = cpu.irq_count
        cpu.write_trace.clear()
        cpu.irq_trace.clear()
        for _instruction in range(100_000):
            cpu.step()
            if cpu.irq_count > previous_irq and cpu.PC == MAIN_LOOP:
                break
        else:
            raise RuntimeError(f"IRQ did not return to main loop; PC=${cpu.PC:04X}")
        after = visible_state(cpu)
        frame_changed = after[0] != initial_frame
        body_matches = body_frame_matches(cpu, after[0])
        xy_projected = (after[1], after[2]) == (after[3], after[4])
        if target_frame is None and frame_changed:
            target_frame = after[0]
            cpu.milestones.append({
                "kind": "frame-table update",
                "irq": cpu.irq_trace[0],
                "before": before,
                "after": after,
                "writes": list(cpu.write_trace),
            })
        elif target_frame is not None:
            cpu.milestones.append({
                "kind": "next-IRQ projection",
                "irq": cpu.irq_trace[0],
                "before": before,
                "after": after,
                "writes": list(cpu.write_trace),
            })
            if body_matches and xy_projected:
                return
    raise RuntimeError(f"turn frame and coordinates did not reach VIC-visible state in {max_irqs} IRQs")


def show_event(event: dict[str, int]) -> str:
    address = event["address"]
    name = {0x70: "$70 frame", 0x781D: "$781D source X", 0x781E: "$781E source Y",
            0xD000: "$D000 VIC X", 0xD001: "$D001 VIC Y"}.get(address,
                f"${address:04X} sprite RAM")
    if 0xD000 <= address <= 0xD03F:
        name = f"VIC register ${address:04X}"
    return (f"IRQ {event['irq']}  PAL frame {event['frame']} "
            f"line {event['line']:03d} cycle {event['cycleInLine']:02d}: "
            f"PC=${event['pc']:04X} {name} ${event['old']:02X}->${event['value']:02X}")


def main() -> None:
    cpu = build_cpu()
    initial_y = cpu.mem[0x781E]
    run_until_first_north_step(cpu)
    first_step_y = cpu.mem[0x781E]
    run_until_first_turn_projection(cpu)
    print("Controlled original A1 B->A source movement; native $6DC0 IRQ, PAL cycle clock.")
    print(f"First northward source step: Y {initial_y} -> {first_step_y}; "
          f"the later turn sequence ends at frame ${cpu.mem[0x70]:02X}, "
          f"source/VIC XY=({cpu.mem[0x781D]},{cpu.mem[0x781E]}).")
    for milestone in cpu.milestones:
        irq = milestone["irq"]
        before = milestone["before"]
        after = milestone["after"]
        print(f"\n{milestone.get('kind', 'source/visible state change')} in IRQ {irq['irq']} (entry PAL frame {irq['frame']}, "
              f"line {irq['line']}, cycle {irq['cycleInLine']}):")
        print(f"State: frame ${before[0]:02X}, source XY=({before[1]},{before[2]}), "
              f"VIC XY=({before[3]},{before[4]}) -> frame ${after[0]:02X}, "
              f"source XY=({after[1]},{after[2]}), VIC XY=({after[3]},{after[4]}).")
        for event in milestone["writes"]:
            print(show_event(event))
        sprite_events = [event for event in milestone["writes"]
                         if SPRITE_BASE <= event["address"] < SPRITE_BASE + 63]
        if sprite_events:
            print(f"Changed sprite bytes: {len(sprite_events)}; "
                  f"first at {sprite_events[0]['line']:03d}:{sprite_events[0]['cycleInLine']:02d}, "
                  f"last at {sprite_events[-1]['line']:03d}:{sprite_events[-1]['cycleInLine']:02d}.")
    print("Timestamps are estimated nominal CPU store cycles from instruction "
          "length, not observed bus phases. The sprite's displayed top raster is "
          "VIC Y-50. No VIC DMA, badline steals, or pixel fetch are modeled, so "
          "this is not a cycle-exact pixel capture.")


if __name__ == "__main__":
    main()

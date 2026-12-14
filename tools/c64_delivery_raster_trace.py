#!/usr/bin/env python3
"""Instruction-timed original A1 B→A delivery inside the real raster IRQ.

The train follows a controlled source route to the final destination marker;
then the actual $6DC0 IRQ is entered from the $EA raster compare. The trace
records routine-entry instruction starts, not individual bus write phases.
C64RasterCPU does not model VIC DMA/badline steals or pixel fetch, so this is
an IRQ/raster-phase audit, not cycle-exact video output.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import c64_startup_order as startup
from c64_raster_machine import C64RasterCPU

# Controlled route used by c64_a1_trip_oracle.py; states are configured with
# the original $7183 input handler, never by writing tile codes directly.
ROUTE = [(2, 4), (2, 3), (1, 3), (1, 4), (0, 4), (0, 5), (1, 5),
         (2, 5), (3, 5), (4, 5), (5, 5), (6, 5), (7, 5), (8, 5),
         (9, 5), (9, 4), (9, 3), (9, 2), (9, 1), (9, 0)]
PAIRINGS = {
    1: "EW", 2: "NS", 3: "NS", 4: "ES", 5: "NS", 6: "SW",
    7: "NS", 8: "NE", 9: "NS", 10: "NW", 11: "EW", 12: "SW",
    13: "EW", 14: "NW", 15: "EW", 16: "ES", 17: "EW", 18: "NE",
}
WATCH = {
    0x7283: "sprite_builder",
    0x6BAF: "warning_materialize",
    0x6AE5: "train_create",
    0x6AB3: "schedule",
    0x750E: "move",
    0x7559: "deliver",
    0x70CF: "collision_scan",
    0x7053: "crash_cleanup",
    0x6E34: "rti",
}


class RasterTraceCPU(C64RasterCPU):
    def __init__(self, memory: bytes | bytearray):
        super().__init__(memory)
        self.events: list[dict[str, int | str]] = []
        self.record = False

    def step(self) -> None:
        if self.record and self.PC in WATCH:
            self.events.append({
                "routine": WATCH[self.PC],
                "pc": self.PC,
                "line": self.raster,
                "cycle": self.cycles % self.cycles_per_line,
                "absoluteCycle": self.cycles,
            })
        super().step()


def direction(origin: tuple[int, int], point: tuple[int, int]) -> str:
    x, y = point
    if origin[0] > x:
        return "E"
    if origin[0] < x:
        return "W"
    if origin[1] > y:
        return "S"
    return "N"


def build_source_state(home: int = 1, destination: int = 0) -> tuple[RasterTraceCPU, int, int]:
    old_cpu = startup.TracedCPU
    startup.TracedCPU = RasterTraceCPU
    try:
        cpu = startup.prepare(1, 8, 27)
    finally:
        startup.TracedCPU = old_cpu

    for previous, point, following in zip(ROUTE, ROUTE[1:], ROUTE[2:]):
        x, y = point
        tile_index = y * 13 + x
        tile = cpu.mem[0x78E5 + tile_index]
        if tile not in PAIRINGS:
            continue
        needed = {direction(previous, point), direction(following, point)}
        if set(PAIRINGS[tile]) != needed:
            cpu.mem[0x52] = tile_index
            startup.call(cpu, 0x7183)
            tile = cpu.mem[0x78E5 + tile_index]
        if set(PAIRINGS.get(tile, "")) != needed:
            raise AssertionError(f"could not set source route at {(x, y)}: tile=${tile:02X}")

    cpu.mem[0x6C22] = destination
    cpu.X = home
    startup.call(cpu, 0x6AE5)
    slot = next((i for i in range(7) if cpu.mem[0x6C26 + i] == 2), -1)
    if slot < 0:
        raise AssertionError("source $6AE5 did not create B→A train")
    return cpu, slot, 0


def trace_delivery() -> dict:
    cpu, slot, destination = build_source_state()
    direct_ticks = 0
    for direct_ticks in range(1, 2501):
        pointer = cpu.mem[0xA0 + 4 * slot] | (cpu.mem[0xA1 + 4 * slot] << 8)
        tile = cpu.mem[0xA2 + 4 * slot]
        station = cpu.mem[0x6CA6 + tile]
        if cpu.mem[pointer] == 0xFE and station == destination:
            break
        startup.call(cpu, 0x750E)
    else:
        raise AssertionError("source B→A route never reached its destination marker")

    pending = {
        "directMoveTicks": direct_ticks - 1,
        "marker": cpu.mem[cpu.mem[0xA0 + 4 * slot] | (cpu.mem[0xA1 + 4 * slot] << 8)],
        "station": cpu.mem[0x6CA6 + cpu.mem[0xA2 + 4 * slot]],
        "destination": cpu.mem[0x6C2D + slot],
        "slotState": cpu.mem[0x6C26 + slot],
    }
    if pending["marker"] != 0xFE or pending["station"] != pending["destination"]:
        raise AssertionError(f"bad pre-delivery state: {pending}")

    # Enter the actual IRQ at its programmed line, with the logic divider
    # poised to execute the source $6AB3/$750E/$70CF chain this IRQ.
    cpu.mem[0x3F] = 1
    cpu.mem[0x3FC6] = 0
    cpu.mem[1] = 0x35
    cpu.mem[0xFFFE:0x10000] = bytes((0xBE, 0x6D))
    cpu.mem[0x02F0:0x02F3] = bytes((0x4C, 0xF0, 0x02))
    cpu.PC = 0x02F0
    cpu.A = 0
    cpu.C = 0
    cpu.I = 0
    cpu.vic[0x11] = 0x1B
    cpu.vic[0x12] = 0xEA
    cpu.vic[0x1A] = 0x01
    cpu.vic[0x19] = 0
    cpu.raster = 0xE9
    cpu.cycles = 0xE9 * cpu.cycles_per_line
    cpu.events.clear()
    cpu.record = True

    for _ in range(100_000):
        cpu.step()
        if cpu.irq_stack_checks:
            break
    else:
        raise AssertionError("original $6DC0 IRQ did not return")
    cpu.record = False

    ordered = [event["routine"] for event in cpu.events]
    for before, after in zip(("schedule", "move", "deliver", "collision_scan"),
                             ("move", "deliver", "collision_scan", "rti")):
        if ordered.index(before) >= ordered.index(after):
            raise AssertionError(f"unexpected source IRQ order: {ordered}")
    if cpu.irq_count != 1 or not cpu.irq_stack_checks[-1][2]:
        raise AssertionError("expected one balanced source raster IRQ")
    if cpu.mem[0x6C26 + slot] != 1 or cpu.mem[0x1B] != 1:
        raise AssertionError("source $7559 did not deliver and free the train")

    relevant = {"warning_materialize", "schedule", "move", "deliver", "collision_scan", "rti"}
    return {
        "pending": pending,
        "irqEntryLine": 0xEA,
        "irqEvents": [event for event in cpu.events if event["routine"] in relevant],
        "deliveryCount": cpu.mem[0x1B],
        "slotAfterIRQ": cpu.mem[0x6C26 + slot],
        "irqBalanced": cpu.irq_stack_checks[-1][2],
        "scope": "instruction-start raster model; no VIC DMA steals or pixel fetch",
    }


def trace_same_station_spawn_collision() -> dict:
    # A→A self-destination is source-legal. In this controlled route the train
    # passes station B before returning to its destination A.
    cpu, incoming, destination = build_source_state(home=0, destination=0)
    for direct_ticks in range(1, 2001):
        pointer = cpu.mem[0xA0 + 4 * incoming] | (cpu.mem[0xA1 + 4 * incoming] << 8)
        tile = cpu.mem[0xA2 + 4 * incoming]
        station = cpu.mem[0x6CA6 + tile]
        if cpu.mem[pointer] == 0xFE and station == 1 and station != destination:
            break
        startup.call(cpu, 0x750E)
    else:
        raise AssertionError("source A→A route did not reach the wrong-station B marker")

    pending = {
        "directMoveTicks": direct_ticks - 1,
        "marker": cpu.mem[cpu.mem[0xA0 + 4 * incoming] | (cpu.mem[0xA1 + 4 * incoming] << 8)],
        "station": cpu.mem[0x6CA6 + cpu.mem[0xA2 + 4 * incoming]],
        "destination": cpu.mem[0x6C2D + incoming],
        "incomingSlot": incoming,
    }
    if pending["marker"] != 0xFE or pending["station"] != 1 or pending["destination"] != 0:
        raise AssertionError(f"bad pre-collision station state: {pending}")

    # Expire one reserved warning for B inside this same real IRQ. The sprite
    # builder has already run before $6BAF; the newborn remains source-active
    # when $70CF executes later in this IRQ.
    cpu.mem[0x6C6B] = 1
    cpu.mem[0x6C24] = 1
    cpu.mem[0x6C22] = 0
    cpu.mem[0x3F] = 1
    cpu.mem[0x3FC6] = 0
    cpu.mem[1] = 0x35
    cpu.mem[0xFFFE:0x10000] = bytes((0xBE, 0x6D))
    cpu.mem[0x02F0:0x02F3] = bytes((0x4C, 0xF0, 0x02))
    cpu.PC = 0x02F0
    cpu.A = 0
    cpu.C = 0
    cpu.I = 0
    cpu.vic[0x11] = 0x1B
    cpu.vic[0x12] = 0xEA
    cpu.vic[0x1A] = 0x01
    cpu.vic[0x19] = 0
    cpu.raster = 0xE9
    cpu.cycles = 0xE9 * cpu.cycles_per_line
    cpu.events.clear()
    cpu.record = True

    for _ in range(100_000):
        cpu.step()
        if cpu.irq_stack_checks:
            break
    else:
        raise AssertionError("original spawn/collision IRQ did not return")
    cpu.record = False

    ordered = [event["routine"] for event in cpu.events]
    required = ("sprite_builder", "warning_materialize", "train_create", "schedule",
                "move", "collision_scan", "crash_cleanup", "rti")
    positions = [ordered.index(name) for name in required]
    if positions != sorted(positions):
        raise AssertionError(f"unexpected source spawn/collision IRQ order: {ordered}")
    states = list(cpu.mem[0x6C26:0x6C28])
    timers = list(cpu.mem[0x6C34:0x6C36])
    if states != [3, 3] or timers != [31, 31] or cpu.mem[0x6C25] != 0:
        raise AssertionError(f"newborn/incoming collision was not resolved by $70CF: {states}, {timers}")
    if cpu.irq_count != 1 or not cpu.irq_stack_checks[-1][2]:
        raise AssertionError("expected one balanced source raster IRQ")

    relevant = {"sprite_builder", "warning_materialize", "train_create", "schedule",
                "move", "collision_scan", "crash_cleanup", "rti"}
    return {
        "pending": pending,
        "irqEntryLine": 0xEA,
        "irqEvents": [event for event in cpu.events if event["routine"] in relevant],
        "statesAfterIRQ": states,
        "crashTimers": timers,
        "activeAfterIRQ": cpu.mem[0x6C25],
        "irqBalanced": cpu.irq_stack_checks[-1][2],
        "newbornSpriteProjectedBeforeCollision": False,
        "scope": "controlled source IRQ; instruction-start timing, no VIC DMA steals or pixel fetch",
    }


if __name__ == "__main__":
    print(json.dumps({
        "delivery": trace_delivery(),
        "sameStationSpawnCollision": trace_same_station_spawn_collision(),
    }, separators=(",", ":")))

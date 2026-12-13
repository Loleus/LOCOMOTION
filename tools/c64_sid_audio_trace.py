#!/usr/bin/env python3
"""Trace the original gameplay SID driver and its game-to-audio controls.

This is not a SID synthesizer. It executes the original 6502 routines and
records SID register writes plus writes to the driver's RAM mailbox. By
default it runs the source A1 setup and 600 PAL IRQs.

Usage: python3 tools/c64_sid_audio_trace.py --frames 600
"""
from __future__ import annotations

import argparse
import collections
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import c64_startup_order as startup

ROOT = Path(__file__).resolve().parent.parent
MEMORY = (ROOT / "tools/unpacked_game.bin").read_bytes()

# The one-byte SFX mailbox assignments in the actual game routines.
SFX_SOURCES = {
    0x6B6D: (4, "train materialized"),
    0x7168: (1, "collision"),
    0x719A: (3, "switch changed"),
    0x7578: (2, "correct station arrival"),
}

# Pin key source call-sites, not comments or re-created event logic.
EXPECTED = {
    0x6912: bytes.fromhex("20 00 7D"),             # initialize SID driver
    0x6DCB: bytes.fromhex("20 03 7D"),             # service audio in active IRQ
    0x6DD1: bytes.fromhex("8D 06 7D"),             # $6C24 -> loop state $7D06
    0x6DF2: bytes.fromhex("8D 08 7D"),             # normal speed -> audio clock
    0x6DFF: bytes.fromhex("8D 08 7D"),             # turbo speed -> audio clock
    0x6B6B: bytes.fromhex("A9 04 8D 07 7D"),       # spawn SFX index 4
    0x7166: bytes.fromhex("A9 01 8D 07 7D"),       # collision SFX index 1
    0x7198: bytes.fromhex("A2 03 8E 07 7D"),       # switch SFX index 3
    0x7576: bytes.fromhex("A9 02 8D 07 7D"),       # arrival SFX index 2
}


class SIDTraceCPU(startup.TracedCPU):
    def __init__(self, mem):
        super().__init__(mem)
        self.sid_writes: list[tuple[int, int, int]] = []
        self.driver_writes: list[tuple[int, int, int, int]] = []
        self.trace_frame = 0
        self.joystick = 0xFF

    def rd(self, address: int) -> int:
        if address == 0xDC00 and (self.mem[1] & 4) and (self.mem[1] & 3):
            return self.joystick
        return super().rd(address)

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        value &= 0xFF
        pc = (self.PC - 3) & 0xFFFF  # current source sites use absolute STA/STX
        io_visible = bool((self.mem[1] & 4) and (self.mem[1] & 3))
        if io_visible and 0xD400 <= address <= 0xD418:
            self.sid_writes.append((pc, address, value))
        if 0x7D06 <= address <= 0x7D13:
            self.driver_writes.append((self.trace_frame, pc, address, value))
        super().wr(address, value)


def call_controlled_irqs(cpu: SIDTraceCPU, value: int, count: int) -> None:
    cpu.joystick = value
    for _ in range(count):
        cpu.trace_frame += 1
        startup.call_irq(cpu)


def check_source() -> None:
    for address, opcodes in EXPECTED.items():
        if MEMORY[address:address + len(opcodes)] != opcodes:
            raise SystemExit(f"source at ${address:04X} differs from audited SID call-site")


def by_register(writes: list[tuple[int, int, int]]) -> dict[str, int]:
    counts = collections.Counter(address for _, address, _ in writes)
    return {f"${address:04X}": count for address, count in sorted(counts.items())}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--level", type=int, default=1, choices=range(1, 109))
    parser.add_argument("--seed", type=int, default=1, choices=range(256))
    parser.add_argument("--control", type=lambda value: int(value, 0), default=0x1B)
    parser.add_argument("--frames", type=int, default=600, choices=range(1, 10001),
                        help="neutral source IRQs after any controlled input")
    parser.add_argument("--switch-cell", metavar="X,Y",
                        help="move the original cursor and FIRE on this 10x8 cell before tracing neutral IRQs")
    args = parser.parse_args()
    switch_cell = None
    if args.switch_cell is not None:
        try:
            parts = [int(part) for part in args.switch_cell.split(",")]
            if len(parts) != 2 or not (0 <= parts[0] < 10 and 0 <= parts[1] < 8):
                raise ValueError
            switch_cell = (parts[0], parts[1])
        except ValueError:
            parser.error("--switch-cell must be X,Y within the 10x8 source board, e.g. 1,0")
    check_source()

    original_cpu = startup.TracedCPU
    startup.TracedCPU = SIDTraceCPU
    try:
        cpu = startup.prepare(args.level, args.seed, args.control)
    finally:
        startup.TracedCPU = original_cpu

    init_sid = list(cpu.sid_writes)
    cpu.sid_writes.clear()
    cpu.driver_writes.clear()
    count_states: collections.Counter[int] = collections.Counter()
    prelude_frames = 0
    switch_result = None
    if switch_cell is not None:
        x, y = switch_cell
        tile_address = 0x78E5 + 13 * y + x
        tile_before = cpu.mem[tile_address]
        call_controlled_irqs(cpu, 0xF7, 5 * x)  # source joystick RIGHT
        call_controlled_irqs(cpu, 0xFD, 5 * y)  # source joystick DOWN
        assert (cpu.mem[0x50], cpu.mem[0x51]) == (x, y), "source joystick missed requested cell"
        call_controlled_irqs(cpu, 0xEF, 1)      # source joystick FIRE press
        call_controlled_irqs(cpu, 0xFF, 2)      # source joystick FIRE release
        prelude_frames = cpu.trace_frame
        switch_result = {
            "cell": [x, y],
            "mapAddress": f"${tile_address:04X}",
            "tileBefore": tile_before,
            "tileAfter": cpu.mem[tile_address],
        }
    for _ in range(args.frames):
        cpu.trace_frame += 1
        startup.call_irq(cpu)
        count_states[cpu.mem[0x6C24]] += 1

    event_counts: collections.Counter[str] = collections.Counter()
    event_writes = []
    for frame, pc, address, value in cpu.driver_writes:
        if address != 0x7D07 or value == 0:
            continue
        source = SFX_SOURCES.get(pc)
        label = source[1] if source and source[0] == value else f"unclassified source ${pc:04X}, index {value}"
        event_counts[label] += 1
        event_writes.append({"frame": frame, "pc": f"${pc:04X}", "index": value, "label": label})

    output = {
        "source": "tools/unpacked_game.bin",
        "level": args.level,
        "seed": args.seed,
        "irqFrames": prelude_frames + args.frames,
        "controlledInputPreludeFrames": prelude_frames,
        "inputScenario": ("fire source switch cell %d,%d" % switch_cell
                          if switch_cell is not None else "neutral"),
        "switchAction": switch_result,
        "sidInitWrites": len(init_sid),
        "sidInitRegisters": by_register(init_sid),
        "sidGameplayWrites": len(cpu.sid_writes),
        "sidGameplayRegisters": by_register(cpu.sid_writes),
        "sidGameplayWriteSites": {
            f"${pc:04X}": count for pc, count in sorted(
                collections.Counter(pc for pc, _, _ in cpu.sid_writes).items())
        },
        "sfxRequests": dict(sorted(event_counts.items())),
        "sfxRequestWrites": event_writes,
        "reservedTrainCountByFrame": {
            str(count): frames for count, frames in sorted(count_states.items())
        },
        "audioClockStep": cpu.mem[0x7D08],
        "driverState": list(cpu.mem[0x7D06:0x7D14]),
        "note": "SID writes are traced; SID audio output, cycle-exact raster timing, menu/inter-board tracks, and sound effects are not synthesized.",
    }
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()

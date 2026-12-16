#!/usr/bin/env python3
"""The original turbo gate $6DF5, executed on the real 6502.

The IRQ handler decides whether to run a logic tick by falling into
DEC $3F or jumping over it.  The jump is taken only when BOTH

  $53 = $FF   the fire button is held  (set by $6E44 from $DC00)
  $37 = $FF   the last press opened the gate (set by $7183/$71A0)

so a switch change closes the gate ($37 = 0) and the turbo needs a fresh
press afterwards.

This oracle runs the real handler entry $6DBE for every combination of
the two flags and reports how many times the logic block $6E09 was
entered in a fixed number of frames.  The TypeScript TurboGate and
c64TurboMultiplier must reproduce the same decision.

Usage:
  python3 tools/c64_turbo_gate_oracle.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU
from c64_startup_order import call_irq as startup_irq, prepare as startup_prepare

ROOT = Path(__file__).resolve().parent.parent
MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()

IRQ = 0x6DBE
LOGIC = 0x6E09      # the divider reload, entered only when the gate is open


def call_irq(cpu):
    cpu.SP = 0xFF
    cpu.push(0x34)
    cpu.push(0x00)
    cpu.push(0x00)
    cpu.PC = IRQ
    for _ in range(400000):
        if cpu.PC == 0x0000:
            return
        cpu.step()
    raise RuntimeError('irq did not return')


def run(held, gate, divider, frames):
    """Count logic ticks for one (held, gate) pair."""
    # A real level initialisation, so the routines the handler calls before
    # the gate have live state (an empty board faults inside $7643).
    cpu = startup_prepare(1, 1, 0)
    cpu.mem[0x6C17] = divider
    cpu.mem[0x3F] = divider
    # $6E44 reads the fire bit from $DC00 bit 4 (AND #$10), which is active
    # low, and rewrites $53 every IRQ.  The emulator returns `keyval` for
    # $DC00/$DC01, so the button state must live there, not in $53.
    cpu.keyval = 0xEF if held else 0xFF
    cpu.mem[0x53] = 0x00
    cpu.mem[0x37] = 0xFF if gate else 0x00
    ticks = 0
    original = cpu.step

    def counted():
        if cpu.PC == LOGIC:
            nonlocal ticks
            ticks += 1
        original()

    cpu.step = counted
    for _ in range(frames):
        # $6E44 rewrites $53 from $DC00 every frame, so only the gate
        # ($37) is held across frames; the button comes from `keyval`.
        cpu.keyval = 0xEF if held else 0xFF
        cpu.mem[0x37] = 0xFF if gate else 0x00
        startup_irq(cpu)
    return ticks


def main():
    rows = []
    for divider in (6, 5, 4, 3, 2, 1):
        for held in (0, 1):
            for gate in (0, 1):
                frames = divider * 8
                ticks = run(held, gate, divider, frames)
                rows.append({
                    'divider': divider,
                    'held': bool(held),
                    'gate': bool(gate),
                    'frames': frames,
                    'logicTicks': ticks,
                    # A normal run needs `divider` frames per tick; an open
                    # gate gives one tick per frame.
                    'expectedNormal': frames // divider,
                    'expectedTurbo': frames,
                })

    # The gate is open only with both flags set.
    for row in rows:
        want = row['expectedTurbo'] if (row['held'] and row['gate']) else row['expectedNormal']
        if row['logicTicks'] != want:
            raise SystemExit(
                f"divider {row['divider']} held {row['held']} gate {row['gate']}: "
                f"{row['logicTicks']} ticks, expected {want}")

    print(json.dumps(rows, separators=(',', ':')))


if __name__ == '__main__':
    main()

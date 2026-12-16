#!/usr/bin/env python3
"""List the original on the instruction boundaries the 6502 really used.

A linear sweep of the program image is wrong: the image mixes code and
data, and a sweep happily decodes data as instructions.  This helper
runs the real 6502 over a scenario, records every instruction address it
executed and prints the requested region with the executed instructions
marked, so a listing is evidence about code and not a guess.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

import c64_startup_order  # noqa: E402
from c64_startup_order import TracedCPU, call, call_irq, depack, prepare  # noqa: E402
from dis6502 import OPS  # noqa: E402

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()


def listing(start, end, executed):
    out = []
    pc = start
    while pc <= end:
        op = MEMORY[pc]
        mark = '*' if pc in executed else ' '
        if op in OPS:
            mnemonic, length = OPS[op]
            if length == 3:
                operand = MEMORY[pc + 1] | (MEMORY[pc + 2] << 8)
                text = f'{mnemonic} ${operand:04X}'
            elif length == 2:
                operand = MEMORY[pc + 1]
                text = f'{mnemonic} ${operand:02X}'
            else:
                text = mnemonic
        else:
            length = 1
            text = f'.BYTE ${op:02X}'
        raw = MEMORY[pc:pc + length].hex(' ').ljust(9)
        out.append(f'{mark}{pc:04X}  {raw}  {text}')
        pc += length
    return out


def scenario_executed(level, frames, route):
    """Every instruction address the original executes in one scenario."""
    seen = set()

    class Mark(TracedCPU):
        def step(self):
            seen.add(self.PC)
            super().step()

    original = c64_startup_order.TracedCPU
    c64_startup_order.TracedCPU = Mark
    try:
        blob = depack((level - 1) // 9)
        cpu = prepare(level, 1, 0, blob)
        for _ in range(frames):
            call_irq(cpu)
        if route:
            from c64_route_buffer_audit import audit_route
            from c64_route_execution import DIR_HEADING, destination_for
            from c64_route_oracle import flat_map, spawn_script, station_direction
            from c64_route_export import route_of
            grid = [[cpu.mem[0x78E5 + row * 13 + col] for col in range(10)]
                    for row in range(8)]
            cells = flat_map(grid)
            for index, addr in enumerate(cpu.station_addrs):
                tile = cells[addr]
                heading = DIR_HEADING.get(station_direction(tile))
                r, steps, final = route_of(cells, addr, heading, spawn_script(tile))
                destination = destination_for(r, final, list(cpu.station_addrs), index)
                audit_route(cpu, index, destination)
    finally:
        c64_startup_order.TracedCPU = original
    return seen


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('start', type=lambda v: int(v, 16))
    ap.add_argument('end', type=lambda v: int(v, 16))
    ap.add_argument('--level', type=int, default=79)
    ap.add_argument('--frames', type=int, default=20)
    ap.add_argument('--route', action='store_true',
                    help='also materialise and move the trains of the level')
    args = ap.parse_args()
    executed = scenario_executed(args.level, args.frames, args.route)
    for line in listing(args.start, args.end, executed):
        print(line)


if __name__ == '__main__':
    main()

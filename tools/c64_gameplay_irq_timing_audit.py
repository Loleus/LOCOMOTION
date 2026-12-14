#!/usr/bin/env python3
"""Trace one initialized game's $6DC0 IRQ against the PAL raster.

Write events are timestamped at the start of their executing 6502 instruction;
the subset does not model the individual bus write cycle or VIC bus steals.
This is a controlled IRQ-handler trace, not a full game session or VIC render.
It prepares the source-derived level state with c64_startup_order, arms the
source IRQ vector at $6DBE, and lets the diagnostic machine reach the $EA
raster compare from line $E9 before following the real handler to RTI.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import c64_startup_order as startup
from c64_raster_machine import C64RasterCPU


class TimedIRQCPU(C64RasterCPU):
    """Keep timestamps and PCs for writes made during the diagnostic run."""

    def __init__(self, memory: bytes | bytearray):
        super().__init__(memory)
        self.current_pc: int | None = None
        self.irq_start_cycles: int | None = None
        self.events: list[tuple[int, int, int, int, int]] = []

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        if (0xD000 <= address <= 0xD03F or 0xD800 <= address <= 0xDBFF
                or 0x2000 <= address < 0x4000 or 0x0400 <= address < 0x0800):
            self.events.append((self.cycles, self.raster,
                                self.current_pc if self.current_pc is not None else -1,
                                address, value & 0xFF))
        super().wr(address, value)

    def _interrupt(self) -> None:
        super()._interrupt()
        if self.irq_start_cycles is None:
            self.irq_start_cycles = self.cycles

    def step(self) -> None:
        self.current_pc = self.PC
        super().step()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--level', type=int, default=1, choices=range(1, 109))
    parser.add_argument('--seed', type=int, default=1, choices=range(256))
    args = parser.parse_args()

    prepared = startup.prepare(args.level, args.seed, 0)
    cpu = TimedIRQCPU(prepared.mem)
    cpu.mem[1] = 0x35  # RAM under ROM, with I/O visible
    cpu.mem[0xFFFE:0x10000] = bytes((0xBE, 0x6D))  # IRQ vector -> $6DBE
    cpu.SP = 0xFF
    cpu.I = 0

    # A harmless synthetic mainline loop advances the clock to the programmed
    # raster compare. The actual $6DC0 handler and initialized game RAM are
    # executed unmodified; no screen is synthesized by this harness.
    cpu.mem[0x02F0:0x02F3] = bytes((0x4C, 0xF0, 0x02))  # JMP $02F0
    cpu.PC = 0x02F0
    cpu.vic[0x11] = 0x1B  # compare line is in the low 8-bit raster range
    cpu.vic[0x12] = 0xEA
    cpu.vic[0x1A] = 0x01  # enable raster IRQ
    cpu.vic[0x19] = 0
    cpu.raster = 0xE9
    cpu.cycles = 0xE9 * cpu.cycles_per_line

    for _ in range(100_000):
        cpu.step()
        if cpu.irq_stack_checks:
            break
    else:
        raise RuntimeError(f'$6DC0 did not return from IRQ; PC=${cpu.PC:04X}')

    if cpu.irq_count != 1 or cpu.irq_start_cycles is None:
        raise RuntimeError(f'expected one raster IRQ, got {cpu.irq_count}')
    if cpu.irq_entries != {0x02F0: 1}:
        raise RuntimeError(f'unexpected IRQ entry PCs: {cpu.irq_entries}')
    if not cpu.irq_stack_checks[-1][2]:
        raise RuntimeError(f'IRQ stack did not balance: {cpu.irq_stack_checks[-1]}')

    start = cpu.irq_start_cycles
    elapsed = cpu.cycles - start
    print(f'level={args.level} seed={args.seed} control=$00')
    print(f'IRQ entry: raster {start // cpu.cycles_per_line % cpu.lines_per_frame}, '
          f'cycle {start % cpu.cycles_per_line}; vector=$6DBE -> $6DC0')
    print(f'IRQ to RTI: {elapsed} PAL cycles '
          f'({elapsed / cpu.cycles_per_line:.2f} scanlines); '
          f'RTI stack balanced={cpu.irq_stack_checks[-1][2]}')
    for name, low, high in (
        ('bitmap/RAM $2000-$3FFF', 0x2000, 0x4000),
        ('screen RAM $0400-$07FF', 0x0400, 0x0800),
        ('VIC registers', 0xD000, 0xD040),
        ('color RAM', 0xD800, 0xDC00),
    ):
        writes = [event for event in cpu.events if low <= event[3] < high]
        print(f'{name}: {len(writes)} writes, '
              f'{len({event[3] for event in writes})} distinct addresses')
        for cycles, raster, pc, address, value in writes[:3]:
            print(f'  first: line {raster}, cycle {cycles % cpu.cycles_per_line}, '
                  f'PC=${pc:04X}, ${address:04X}=${value:02X}')

    for cycles, raster, pc, address, value in cpu.events:
        if address in (0xD012, 0xD019):
            label = 'IRQ acknowledge/status' if address == 0xD019 else 'next raster compare'
            print(f'{label}: line {raster}, cycle {cycles % cpu.cycles_per_line}, '
                  f'PC=${pc:04X}, ${address:04X}=${value:02X}')
    print('Final VIC: ' + ' '.join(
        f'${address:04X}=${cpu.vic[address - 0xD000]:02X}'
        for address in (0xD011, 0xD012, 0xD016, 0xD018, 0xD019, 0xD01A)))
    print('LIMIT: write timestamps mark instruction starts, not bus-write cycles. '
          'Diagnostic scanline model; no sprite DMA/badline steals, per-pixel VIC '
          'fetch, authentic mainline, or rendered-frame comparison.')


if __name__ == '__main__':
    main()

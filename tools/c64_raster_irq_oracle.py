#!/usr/bin/env python3
"""Regression for the real boot raster IRQ path with scanline-timed PAL VIC.

The checked-in lightweight CPU previously omitted RTI's I/D restore and the
6502 dummy write on INC/DEC RMW. The original `$8628` IRQ acknowledges D019
with `INC $D019`, so both semantics are required to avoid either one IRQ only
or a stuck raster IRQ level.
"""
from c64_raster_machine import capture_path

cpu = capture_path(instructions=1_000_000)

screen_writes = sum(count for address, count in cpu.writes.items() if 0x0400 <= address < 0x0800)
bitmap_writes = sum(count for address, count in cpu.writes.items() if 0x2000 <= address < 0x4000)
assert cpu.irq_count >= 140, f'expected recurring PAL raster IRQs, got {cpu.irq_count}'
assert cpu.irq_count <= 160, f'raster IRQ rate drifted: {cpu.irq_count}'
assert cpu.PC in (0x9E9D, 0x9EA0), f'boot should remain in source raster wait, PC=${cpu.PC:04X}'
assert cpu.mem[0x9F58] == 1, 'source wait flag must remain set while startup artwork is being drawn'
assert cpu.raster < cpu.lines_per_frame
assert cpu.frame >= 160, f'cycle counter did not advance PAL frames: {cpu.frame}'
assert screen_writes > 1500, f'IRQ did not draw the screen buffer: {screen_writes}'
assert bitmap_writes > 8000, f'boot did not initialize bitmap memory: {bitmap_writes}'
assert cpu.vic[0x19] == 0, 'INC $D019 must acknowledge the raster interrupt via its dummy write'
assert cpu.I == 0, 'RTI must restore the pre-interrupt interrupt-enable flag'
assert len(cpu.irq_stack_checks) == cpu.irq_count, 'every IRQ must reach RTI before the capture ends'
assert all(ok for _, _, ok in cpu.irq_stack_checks), 'the IRQ handler must restore the exact interrupted stack pointer'
assert all(expected == restored for expected, restored, _ in cpu.irq_stack_checks), 'IRQ entry/RTI stack balance changed'
assert cpu.unofficial_opcodes == {0x0C: 17}, f'unmodeled opcodes on this path: {cpu.unofficial_opcodes}'
print(f'PAL raster boot IRQ path ok: {cpu.irq_count} IRQs / {cpu.frame} frames; screen writes {screen_writes}, bitmap writes {bitmap_writes}; RTI, balanced stack and D019 ack verified')

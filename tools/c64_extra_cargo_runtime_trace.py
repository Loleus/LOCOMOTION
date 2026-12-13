#!/usr/bin/env python3
"""Forensic A1 runtime trace of VIC sprites and dynamic bitmap writes.

This controlled run seeds one original $6AE5 train at station B, then runs the
real IRQ handler for N frames. It reports what sprite slots and bitmap cells
change; it does not claim that one interval rules out a cargo overlay in every
level or state.
"""
from __future__ import annotations

import argparse
from collections import Counter
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import c64_startup_order as startup
import extract_tiles as tiles
import c64_vic_train_raster_audit as raster


class BitmapWriteCPU(raster.VICTraceCPU):
    """Original traced CPU plus the PC/address of each visible bitmap write."""

    def __init__(self, memory):
        super().__init__(memory)
        self.instruction_pc = 0
        self.bitmap_writes: list[tuple[int, int, int]] = []
        self.sprite_writes: list[tuple[int, int, int]] = []

    def step(self) -> None:
        self.instruction_pc = self.PC
        super().step()

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        if 0x2000 <= address < 0x3F40:
            self.bitmap_writes.append((self.instruction_pc, address, value & 0xFF))
        if 0x0E00 <= address < 0x1000:
            self.sprite_writes.append((self.instruction_pc, address, value & 0xFF))
        super().wr(address, value)


def run(frames: int) -> None:
    # Keep source traffic state from $6909, but supply the authentic A1 display
    # pages exactly as the static VIC audit does.
    old_cpu = startup.TracedCPU
    startup.TracedCPU = BitmapWriteCPU
    try:
        cpu = startup.prepare(1, 1, 0x1B)
    finally:
        startup.TracedCPU = old_cpu
    capture = tiles.clean_capture(0, 2)
    if cpu.mem[0x78E5:0x78E5 + 13 * 8] != capture[0x78E5:0x78E5 + 13 * 8]:
        raise AssertionError("source startup and clean A1 capture disagree on the tile map")
    cpu.mem[0x0400:0x07F8] = capture[0x0400:0x07F8]
    cpu.mem[0x2000:0x3F40] = capture[0x2000:0x3F40]
    cpu.vic[:] = capture[0xD000:0xD040]
    cpu.color_ram[:] = capture[0xD800:0xDC00]
    cpu.mem[1] = 0x37
    cpu.mem[0x6C22] = 0  # destination A
    cpu.X = 1            # origin B
    startup.call(cpu, 0x6AE5)
    if cpu.mem[0x6C26] != 2:
        raise AssertionError("source $6AE5 failed to materialize B→A train in slot 0")
    cpu.vic[0x11] = 0x3B  # source $6836 sets the 25-row bitmap display

    before_bitmap = bytes(cpu.mem[0x2000:0x3F40])
    cpu.bitmap_writes.clear()
    for _ in range(frames):
        startup.call_irq(cpu)
    raster.sync_original_vic(cpu)

    changed = [i for i, (old, new) in enumerate(zip(
        before_bitmap, cpu.mem[0x2000:0x3F40])) if old != new]
    changed_cells = sorted({index // 8 for index in changed})
    bitmap_writer_pcs = sorted({pc for pc, _, _ in cpu.bitmap_writes})
    sprite_writer_counts = Counter(pc for pc, _, _ in cpu.sprite_writes)
    body_writer_pcs = [pc for pc in sprite_writer_counts if 0xC875 <= pc <= 0xC96E]
    glyph_writes = sprite_writer_counts.get(0x6B61, 0)
    other_sprite_writes = {pc: count for pc, count in sprite_writer_counts.items()
                           if pc not in body_writer_pcs and pc != 0x6B61}

    print(f"A1 source IRQ frames: {frames}; slot states $6C26-$6C2C: "
          f"{list(cpu.mem[0x6C26:0x6C2D])}")
    print(f"changed bitmap bytes: {len(changed)}; 8x8 cells (row,col): "
          f"{[(cell // 40, cell % 40) for cell in changed_cells]}")
    print(f"bitmap write instruction PCs: {[f'${pc:04X}' for pc in bitmap_writer_pcs]}")
    print(f"sprite-RAM writes: {sum(sprite_writer_counts.values())}; "
          f"{len(body_writer_pcs)} unrolled body-store PCs in $C875 routine; "
          f"$6B61 glyph writes={glyph_writes}; other writer PCs={other_sprite_writes}")
    pointer_base = raster.sprite_pointer_base(cpu)
    for sprite in range(8):
        if not cpu.vic[0x15] & (1 << sprite):
            continue
        pointer = cpu.mem[pointer_base + 0x3F8 + sprite]
        x = cpu.vic[sprite * 2] | (((cpu.vic[0x10] >> sprite) & 1) << 8)
        y = cpu.vic[sprite * 2 + 1]
        decoded, bbox = raster.rasterize_sprite(cpu, sprite)
        opaque = sum(pixel != 255 for pixel in decoded)
        print(f"sprite {sprite}: pointer=${pointer:02X}, pos=({x},{y}), "
              f"bbox={bbox}, opaque={opaque}")
    print("Scope: controlled A1 interval only; absence here does not rule out "
          "a cargo overlay in another source state or path.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--frames", type=int, default=1200,
                        help="number of original IRQ calls (default: 1200)")
    args = parser.parse_args()
    if args.frames < 0:
        parser.error("--frames must be non-negative")
    run(args.frames)


if __name__ == "__main__":
    main()

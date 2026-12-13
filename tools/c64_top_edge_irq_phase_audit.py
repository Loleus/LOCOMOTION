#!/usr/bin/env python3
"""Trace the original C64 sprite/VIC handoff at A1's top-edge station.

This controlled probe calls only the ordinary source $6AE5 birth routine at
station A (destination B), then runs the original IRQ handler. It stops at the
first source-coordinate movement and follows one more IRQ to the VIC write. It
does not invoke an EXTRA/cargo routine. The source sprite rasterizer clips to
the 320x200 active viewport; this is not cycle-exact border/DMA emulation.
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import c64_startup_order as startup  # noqa: E402
import c64_vic_train_raster_audit as raster  # noqa: E402
import extract_tiles as tiles  # noqa: E402


MAX_IRQS_TO_MOVE = 400


def top_edge_source_cpu():
    """Prepare authentic A1 display/runtime state and execute source birth A→B."""
    original_cpu_class = startup.TracedCPU
    startup.TracedCPU = raster.VICTraceCPU
    try:
        cpu = startup.prepare(1, 1, 0x1B)
    finally:
        startup.TracedCPU = original_cpu_class

    capture = tiles.clean_capture(0, 2)
    if cpu.mem[0x78E5:0x78E5 + 13 * 8] != capture[0x78E5:0x78E5 + 13 * 8]:
        raise AssertionError("prepared A1 tile map differs from the authentic source capture")
    cpu.mem[0x0400:0x07F8] = capture[0x0400:0x07F8]
    cpu.mem[0x2000:0x3F40] = capture[0x2000:0x3F40]
    cpu.vic[:] = capture[0xD000:0xD040]
    cpu.color_ram[:] = capture[0xD800:0xDC00]

    # Real source spawn inputs: A station (X=0), destination B ($6C22=1).
    # No train slot, sprite byte, coordinate or frame is manually initialized.
    cpu.mem[1] = 0x37
    cpu.mem[0x6C22] = 1
    cpu.X = 0
    startup.call(cpu, 0x6AE5)
    if cpu.mem[0x6C26] != 2 or cpu.mem[0x70] != 0x34:
        raise AssertionError("source $6AE5 did not create slot 0 in blank frame $34")
    if bytes(cpu.mem[0x781D:0x781F]) != bytes((244, 49)):
        raise AssertionError("source A-station sprite anchor is no longer VIC (244,49)")
    cpu.vic[0x11] = 0x3B  # original 25-row bitmap display
    return cpu


def sprite_snapshot(cpu, label: str, irq: int) -> dict[str, object]:
    layer, bbox = raster.rasterize_sprite(cpu, 0)
    vic_x = cpu.vic[0] | ((cpu.vic[0x10] & 1) << 8)
    vic_y = cpu.vic[1]
    opaque = sum(pixel != 255 for pixel in layer)
    left = vic_x - 24
    top = vic_y - 50
    row_zero_white = []
    if 0 <= top < 200:
        row_zero_white = [x for x in range(max(0, left + 2), min(320, left + 6))
                          if layer[top * 320 + x] == 1]
    return {
        "label": label,
        "irq": irq,
        "sourceFrame": cpu.mem[0x70],
        "sourceXY": tuple(cpu.mem[0x781D:0x781F]),
        "vicXY": (vic_x, vic_y),
        "spriteRow0": bytes(cpu.mem[0x0E40:0x0E43]),
        "nonzeroSpriteBytes": sum(value != 0 for value in cpu.mem[0x0E40:0x0E7F]),
        "opaquePixels": opaque,
        "bbox": bbox,
        "rowZeroWhitePixels": row_zero_white,
    }


def show(snapshot: dict[str, object]) -> None:
    print(
        f"{snapshot['label']}: IRQ+{snapshot['irq']}, "
        f"frame=${snapshot['sourceFrame']:02X}, sourceXY={snapshot['sourceXY']}, "
        f"VICXY={snapshot['vicXY']}, $0E40 row0={snapshot['spriteRow0'].hex(' ')}, "
        f"sprite bytes={snapshot['nonzeroSpriteBytes']}/63, "
        f"visible sprite pixels={snapshot['opaquePixels']}, bbox={snapshot['bbox']}, "
        f"row0-white={snapshot['rowZeroWhitePixels']}"
    )


def main() -> None:
    cpu = top_edge_source_cpu()
    print("Controlled original A1 source path: $6AE5 at station A -> destination B; "
          "normal $6DC0 IRQs only; EXTRA/cargo not invoked.")
    print(f"birth VIC mode D011/D016/D018=${cpu.vic[0x11]:02X}/"
          f"${cpu.vic[0x16]:02X}/${cpu.vic[0x18]:02X}; "
          f"sprite enable D015=${cpu.vic[0x15]:02X}")

    snapshots = [sprite_snapshot(cpu, "birth", 0)]
    for irq in range(1, 4):
        startup.call_irq(cpu)
        snapshots.append(sprite_snapshot(cpu, f"initialization", irq))
    for snapshot in snapshots:
        show(snapshot)

    # The first $750E movement updates source RAM before the next IRQ's
    # $7286/$728C register writer updates live VIC X/Y.
    birth_y = cpu.mem[0x781E]
    slots_before = bytes(cpu.mem[0x6C26:0x6C2D])
    for irq in range(4, MAX_IRQS_TO_MOVE + 1):
        startup.call_irq(cpu)
        slots_now = bytes(cpu.mem[0x6C26:0x6C2D])
        extra_births = [slot for slot, (before, after) in enumerate(zip(slots_before, slots_now))
                        if slot != 0 and before != 2 and after == 2]
        if extra_births:
            raise AssertionError(f"another train materialized before top-edge movement: {extra_births}")
        slots_before = slots_now
        if cpu.mem[0x781E] != birth_y:
            break
    else:
        raise AssertionError(f"source Y did not move within {MAX_IRQS_TO_MOVE} IRQs")

    ram_update = sprite_snapshot(cpu, "source RAM coordinate updated; before next VIC projection", irq)
    if ram_update["sourceXY"][1] != 50 or ram_update["vicXY"][1] != 49:
        raise AssertionError(f"expected one-IRQ Y projection lag at top edge, got {ram_update}")
    if ram_update["rowZeroWhitePixels"]:
        raise AssertionError("row-zero white body stripe leaked into the raster while VIC Y=$31")
    show(ram_update)

    startup.call_irq(cpu)
    vic_update = sprite_snapshot(cpu, "following IRQ projects the new Y into VIC", irq + 1)
    if vic_update["sourceXY"][1] != 50 or vic_update["vicXY"][1] != 50:
        raise AssertionError(f"VIC Y did not catch up on the following IRQ: {vic_update}")
    if vic_update["rowZeroWhitePixels"] != [222, 223, 224, 225]:
        raise AssertionError(f"expected source frame $20 row-zero pixels at x=222..225,y=0: {vic_update}")
    show(vic_update)

    print("Visible conclusion: at the top-edge station, source frame $20's four-pixel "
          "white row is clipped while live VIC Y=$31, then appears at screen y=0 "
          "only after the following IRQ writes Y=$32. Source RAM position alone "
          "is one IRQ ahead of what the C64 VIC is displaying.")


if __name__ == "__main__":
    main()

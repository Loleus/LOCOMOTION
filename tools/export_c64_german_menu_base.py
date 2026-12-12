#!/usr/bin/env python3
"""Render the German FLT menu from its natural startup and source IRQs.

Starts the post-depack FLT memory image at $8000 (with only the two seeded-load
RLE bytes independently recovered for this FLT path), leaves $9E0C untouched,
executes the original intro/menu routines and raster IRQs, and captures the
320x200 hires bitmap after the $80E2/$8565/$95F2 menu draw and source wipe.
It does not use the English menu screenshot or synthesize visible UI elements.
This is explicitly not evidence for PRG [I].
"""
from __future__ import annotations

import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from c64_raster_machine import C64RasterCPU
from extract_tiles import PAL

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
OUTPUT = ROOT / 'game/public/gfx/c64/menu-original-screen.png'
MENU_WAIT = 0x8130
MENU_STATE = 0x9E0C
WIPE_MODE = 0x9A96
WIPE_REMAINING = 0x9A97
WIPE_FRAME = 0x9A98


class MenuTraceCPU(C64RasterCPU):
    def __init__(self, memory: bytes | bytearray):
        super().__init__(memory)
        self.pc_hits: dict[int, int] = {}

    def step(self) -> None:
        self.pc_hits[self.PC] = self.pc_hits.get(self.PC, 0) + 1
        super().step()


def png_chunk(kind: bytes, payload: bytes) -> bytes:
    body = kind + payload
    return struct.pack('>I', len(payload)) + body + struct.pack('>I', zlib.crc32(body) & 0xffffffff)


def png_rgb(width: int, height: int, pixels: bytes) -> bytes:
    stride = width * 3
    raw = b''.join(b'\0' + pixels[y * stride:(y + 1) * stride] for y in range(height))
    header = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', header)
            + png_chunk(b'IDAT', zlib.compress(raw, 9)) + png_chunk(b'IEND', b''))


def run_to_natural_menu(cpu_type: type[MenuTraceCPU] = MenuTraceCPU) -> tuple[MenuTraceCPU, int, int, int]:
    # The original post-depack snapshot is later than the seeded FLT loader
    # state. These two bytes are independently recovered by
    # c64_flt_prestige_source_compare.py and c64_intro_rle_bounds_audit.py.
    loaded_flt = bytearray(MEMORY)
    assert loaded_flt[0xD123:0xD125] == bytes.fromhex('ff ff')
    loaded_flt[0xD123:0xD125] = bytes.fromhex('06 80')
    cpu = cpu_type(loaded_flt)
    cpu.PC = 0x8000
    cpu.SP = 0xFF
    cpu.mem[1] = 0x37
    initial_state = cpu.mem[MENU_STATE]

    # Natural startup: do not set the menu state or jump into a screen routine.
    max_boot_steps = 6_000_000
    for boot_steps in range(max_boot_steps):
        if (cpu.PC == MENU_WAIT and cpu.mem[MENU_STATE] == 1
                and cpu.pc_hits.get(0x80E2, 0) > 0
                and cpu.pc_hits.get(0x8565, 0) > 0
                and cpu.pc_hits.get(0x95F2, 0) > 0
                and cpu.irq_count > 0):
            break
        cpu.step()
    else:
        raise AssertionError(
            f'natural FLT startup did not draw menu; PC=${cpu.PC:04X}, '
            f'state=${cpu.mem[MENU_STATE]:02X}, IRQs={cpu.irq_count}')

    assert initial_state == 0 and cpu.mem[MENU_STATE] == 1
    assert cpu.pc_hits.get(0x8628, 0) > 0, 'source raster IRQ handler was not executed'
    assert b'S.P.I.E.L' in loaded_flt[0x8A94:0x8AAA]
    assert b'E.D.I.T.O.R' in loaded_flt[0x8AAB:0x8AC0]

    menu_entry_irq = cpu.irq_count
    # $8574 starts the source sprite-mask wipe. Wait for its original IRQ path
    # to finish all 23 frames and return to the menu input wait, not a screenshot.
    max_wipe_steps = 1_000_000
    for wipe_steps in range(max_wipe_steps):
        if (cpu.PC == MENU_WAIT and cpu.irq_count > menu_entry_irq
                and cpu.mem[WIPE_REMAINING] == 0
                and cpu.mem[WIPE_FRAME] == 23):
            break
        cpu.step()
    else:
        raise AssertionError(
            f'source IRQ wipe did not finish; PC=${cpu.PC:04X}, '
            f'IRQ delta={cpu.irq_count - menu_entry_irq}, '
            f'wipe={bytes(cpu.mem[WIPE_MODE:WIPE_FRAME + 1]).hex()}')

    assert cpu.mem[WIPE_MODE] == 0
    assert cpu.irq_count - menu_entry_irq >= 23
    assert cpu.vic[0x11] & 0x20, 'source menu is not in bitmap mode'
    assert not (cpu.vic[0x16] & 0x10), 'source menu is not in hires bitmap mode'
    assert cpu.vic[0x18] == 0x18, f'unexpected screen/bitmap bases: D018=${cpu.vic[0x18]:02X}'
    return cpu, boot_steps, wipe_steps, cpu.irq_count


def render_source_bitmap_pixels(cpu: MenuTraceCPU) -> bytes:
    """Return the current source bitmap as packed RGB pixels, 320×200."""
    vic_bank_port = cpu.rd(0xDD00)
    bank = ((~vic_bank_port) & 0x03) * 0x4000
    screen_base = bank + ((cpu.vic[0x18] >> 4) & 0x0F) * 0x400
    bitmap_base = bank + ((cpu.vic[0x18] & 0x08) << 10)
    assert screen_base == 0x0400 and bitmap_base == 0x2000, (
        f'unexpected VIC bases ${screen_base:04X}/${bitmap_base:04X}')

    pixels = bytearray(320 * 200 * 3)
    bitmap_mode = bool(cpu.vic[0x11] & 0x20)
    multicolor = bool(cpu.vic[0x16] & 0x10)
    assert bitmap_mode, 'source renderer requires VIC bitmap mode'
    background = cpu.vic[0x21] & 0x0F
    for y in range(200):
        cell_y, row_y = divmod(y, 8)
        for x in range(320):
            cell_x, pixel_x = divmod(x, 8)
            cell = cell_y * 40 + cell_x
            bits = cpu.mem[bitmap_base + cell * 8 + row_y]
            screen = cpu.mem[screen_base + cell]
            if multicolor:
                pair = pixel_x >> 1
                code = (bits >> (6 - pair * 2)) & 0x03
                if code == 0:
                    color_index = background
                elif code == 1:
                    color_index = screen >> 4
                elif code == 2:
                    color_index = screen & 0x0F
                else:
                    color_index = cpu.color_ram[cell] & 0x0F
            else:
                color_index = (screen >> 4) & 0x0F if bits & (0x80 >> pixel_x) else screen & 0x0F
            rgb = PAL[color_index]
            offset = (y * 320 + x) * 3
            pixels[offset:offset + 3] = bytes(rgb)
    return bytes(pixels)


def render_source_bitmap(cpu: MenuTraceCPU) -> bytes:
    return png_rgb(320, 200, render_source_bitmap_pixels(cpu))


def main() -> int:
    check = '--check' in sys.argv[1:]
    cpu, boot_steps, wipe_steps, irq_count = run_to_natural_menu()
    expected = render_source_bitmap(cpu)
    if check:
        if not OUTPUT.exists() or OUTPUT.read_bytes() != expected:
            print(f'Stale natural-source German menu PNG: {OUTPUT.relative_to(ROOT)}', file=sys.stderr)
            return 1
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_bytes(expected)
    print('German FLT menu screen exported from natural startup + original IRQs:')
    print(f'  {boot_steps:,} startup instructions; {irq_count} raster IRQs total;')
    print(f'  {wipe_steps:,} more instructions through the 23-frame $C000 source wipe;')
    print('  $80E2/$8565/$95F2 drew the original German SPIEL/EDITOR text and button graphics;')
    print('  320x200 hires bitmap from VIC $D018=$18 and original C64 palette; no English screenshot or added labels/buttons.')
    print('  Evidence scope: post-depack Fairlight FLT with independently recovered seeded-load bytes; not PRG [I].')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

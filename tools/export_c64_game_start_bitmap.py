#!/usr/bin/env python3
"""Capture the game-start multicolor bitmap after the source START action.

Runs the natural post-depack FLT startup, chooses SPIEL and then START using
active-low joystick input through the original IRQ hit-test path, and executes
five million further source instructions from the START selection. The exporter
separates the bitmap/screen/Color-RAM from the transparent VIC-sprite layer.
At this sample the VIC overlay contains only the cursor; board artwork is already
in the bitmap. This is not a complete gameplay animation or PRG [I] boot.
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from export_c64_followup_menu_screens import (  # noqa: E402
    JoystickTraceCPU,
    run_irq_ticks,
    wait_for,
)
from export_c64_german_menu_base import (  # noqa: E402
    png_chunk,
    png_rgb,
    render_source_bitmap,
    render_source_bitmap_pixels,
    run_to_natural_menu,
)
from extract_tiles import PAL  # noqa: E402

OUTPUT = ROOT / 'tools/visuals/c64-game-start-bitmap-layer.png'
SPRITES_OUTPUT = ROOT / 'tools/visuals/c64-game-start-sprite-layer.png'
COMPOSITE_OUTPUT = ROOT / 'tools/visuals/c64-game-start-source.png'
MENU_STATE = 0x9E0C
MENU_SELECTION = 0x879A
START_HIT = 0x18
GAME_CHOOSER_WAIT = 0x8164
START_TRACE_STEPS = 5_000_000
# Verified original tile actions: one 24x24 cell-local track-shape update.
EXPECTED_CELL_ACTION_PIXELS = {(1, 0): 106, (3, 5): 106}


def rgba_png(width: int, height: int, rgba: bytes) -> bytes:
    stride = width * 4
    raw = b''.join(b'\0' + rgba[y * stride:(y + 1) * stride] for y in range(height))
    header = (width.to_bytes(4, 'big') + height.to_bytes(4, 'big')
              + bytes((8, 6, 0, 0, 0)))
    return (b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', header)
            + png_chunk(b'IDAT', __import__('zlib').compress(raw, 9))
            + png_chunk(b'IEND', b''))


def render_source_sprite_pixels(cpu, sprite_indices: set[int] | None = None) -> bytes:
    """Rasterize selected current VIC sprites using live registers and source RAM.

    By default all eight slots are composed in original VIC priority order.
    An optional set returns a diagnostic layer for only those source slots.
    """
    vic_bank = ((~cpu.rd(0xDD00)) & 0x03) * 0x4000
    screen_base = vic_bank + ((cpu.vic[0x18] >> 4) & 0x0F) * 0x400
    ptr_base = screen_base + 0x3F8
    pixels = bytearray(320 * 200 * 4)
    bitmap_multicolor = bool(cpu.vic[0x16] & 0x10)
    bitmap_base = vic_bank + ((cpu.vic[0x18] & 0x08) << 10)

    def bitmap_code(px: int, py: int) -> int:
        cell = (py // 8) * 40 + px // 8
        bits = cpu.mem[bitmap_base + cell * 8 + py % 8]
        if bitmap_multicolor:
            pair = (px % 8) // 2
            return (bits >> (6 - pair * 2)) & 3
        return 1 if bits & (0x80 >> (px % 8)) else 0

    # Sprite 7 has lowest priority; apply it first so lower-numbered sprites
    # overwrite it in any overlap, as on the VIC-II.
    selected_slots = set(range(8)) if sprite_indices is None else set(sprite_indices)
    if any(slot < 0 or slot > 7 for slot in selected_slots):
        raise ValueError('VIC sprite slot must be in [0, 7]')
    for sprite in reversed(range(8)):
        if sprite not in selected_slots or not (cpu.vic[0x15] & (1 << sprite)):
            continue
        ptr = cpu.mem[(ptr_base + sprite) & 0xFFFF]
        data = vic_bank + ptr * 64
        x = cpu.vic[sprite * 2] | (((cpu.vic[0x10] >> sprite) & 1) << 8)
        y = cpu.vic[sprite * 2 + 1]
        x_expand = 2 if cpu.vic[0x1D] & (1 << sprite) else 1
        y_expand = 2 if cpu.vic[0x17] & (1 << sprite) else 1
        multicolor = bool(cpu.vic[0x1C] & (1 << sprite))
        color = cpu.vic[0x27 + sprite] & 0x0F
        behind = bool(cpu.vic[0x1B] & (1 << sprite))
        screen_x = x - 24
        screen_y = y - 50

        source_units = 12 if multicolor else 24
        for source_y in range(21):
            for unit_x in range(source_units):
                if multicolor:
                    byte = cpu.mem[data + source_y * 3 + unit_x // 4]
                    code = (byte >> (6 - (unit_x % 4) * 2)) & 0x03
                    if code == 0:
                        continue
                    if code == 1:
                        color_index = cpu.vic[0x25] & 0x0F
                    elif code == 2:
                        color_index = color
                    else:
                        color_index = cpu.vic[0x26] & 0x0F
                    source_width = 2
                else:
                    byte = cpu.mem[data + source_y * 3 + unit_x // 8]
                    if not (byte & (0x80 >> (unit_x % 8))):
                        continue
                    color_index = color
                    source_width = 1

                for dx in range(source_width * x_expand):
                    px = screen_x + unit_x * source_width * x_expand + dx
                    if px < 0 or px >= 320:
                        continue
                    for dy in range(y_expand):
                        py = screen_y + source_y * y_expand + dy
                        if py < 0 or py >= 200:
                            continue
                        offset = (py * 320 + px) * 4
                        if behind and bitmap_code(px, py) != 0:
                            # VIC sprite-behind-data priority shows only over
                            # color-code zero in the underlying bitmap.
                            continue
                        pixels[offset:offset + 3] = bytes(PAL[color_index])
                        pixels[offset + 3] = 255

    return bytes(pixels)


def composite_bitmap_and_sprites(bitmap_rgb: bytes, sprite_rgba: bytes) -> bytes:
    composite = bytearray(bitmap_rgb)
    for pos in range(0, len(sprite_rgba), 4):
        if sprite_rgba[pos + 3]:
            rgb_pos = (pos // 4) * 3
            composite[rgb_pos:rgb_pos + 3] = sprite_rgba[pos:pos + 3]
    return bytes(composite)


def run_capture(check: bool = False, click_cell: tuple[int, int] | None = None) -> None:
    cpu, startup_steps, first_wipe_steps, initial_irq_count = run_to_natural_menu(JoystickTraceCPU)
    assert cpu.PC == 0x8130 and cpu.mem[MENU_STATE] == 1

    # Original SPIEL hotspot, active-low RIGHT/DOWN/FIRE/release through $8628.
    run_irq_ticks(cpu, 0xF7, 45)
    run_irq_ticks(cpu, 0xFD, 37)
    run_irq_ticks(cpu, 0xEF, 1)
    run_irq_ticks(cpu, 0xFF, 3)
    assert cpu.mem[MENU_SELECTION] == 0
    wait_for(cpu,
             lambda: cpu.PC == GAME_CHOOSER_WAIT and cpu.mem[MENU_STATE] == 2
                     and cpu.mem[MENU_SELECTION] == 0xFF,
             'SPIEL-AUSWAHL input wait', 2_000_000)

    wipe_irq_start = cpu.irq_count
    chooser_wipe_steps = wait_for(
        cpu,
        lambda: cpu.PC == GAME_CHOOSER_WAIT and cpu.mem[0x9A97] == 0
                and cpu.mem[0x9A98] == 23 and cpu.irq_count > wipe_irq_start,
        'SPIEL-AUSWAHL wipe completion', 1_000_000,
    )

    # The screen's START button is hitbox $18 (24), independently confirmed
    # by the source 27-entry state-2 hitbox table.
    run_irq_ticks(cpu, 0xFB, 40)  # LEFT onto START
    assert (cpu.mem[0x955A], cpu.mem[0x955B]) == (110, 174)
    run_irq_ticks(cpu, 0xEF, 1)  # FIRE
    assert cpu.mem[0x939A] == START_HIT, f'expected START hitbox ${START_HIT:02X}'
    run_irq_ticks(cpu, 0xFF, 3)  # release commits hitbox to $879A
    assert cpu.mem[MENU_SELECTION] == START_HIT and cpu.mem[MENU_STATE] == 6

    for _ in range(START_TRACE_STEPS):
        cpu.step()

    assert cpu.mem[MENU_STATE] == 6
    assert cpu.PC == 0x7730, f'unexpected state-6 sample PC=${cpu.PC:04X}'
    assert (cpu.vic[0x11], cpu.vic[0x16], cpu.vic[0x18]) == (0x3B, 0xD8, 0x18)
    assert cpu.mem[0x9A96] == 0 and cpu.mem[0x9A97] == 0 and cpu.mem[0x9A98] == 23
    assert cpu.vic[0x16] & 0x10, 'expected original multicolor bitmap mode'
    assert cpu.vic[0x11] & 0x20, 'expected original bitmap mode'
    assert cpu.vic[0x15] == 0xFF and cpu.vic[0x1C] == 0x7F
    assert cpu.mem[0x7FF] == 0x38 and (cpu.vic[0x0E], cpu.vic[0x0F]) == (0x18, 0x32)

    if click_cell is not None:
        column, row = click_cell
        if column:
            run_irq_ticks(cpu, 0xF7, column * 5)  # source joystick RIGHT repeat
            run_irq_ticks(cpu, 0xFF, 2)
        if row:
            run_irq_ticks(cpu, 0xFD, row * 5)  # source joystick DOWN repeat
            run_irq_ticks(cpu, 0xFF, 2)
        if (cpu.mem[0x50], cpu.mem[0x51]) != (column, row):
            raise AssertionError(
                f'natural joystick reached ({cpu.mem[0x50]},{cpu.mem[0x51]}), '
                f'not requested cell ({column},{row})')
        bitmap_before_action = render_source_bitmap_pixels(cpu)
        run_irq_ticks(cpu, 0xEF, 1)  # source FIRE press at the selected grid cell
        run_irq_ticks(cpu, 0xFF, 3)  # source FIRE release
        assert cpu.mem[MENU_STATE] == 6, 'grid action left original gameplay state 6'
    else:
        bitmap_before_action = None

    rendered = render_source_bitmap(cpu)
    bitmap_pixels = render_source_bitmap_pixels(cpu)
    action_pixel_count = 0
    if bitmap_before_action is not None:
        changed_coords = [
            (offset // 3 % 320, offset // 3 // 320)
            for offset in range(0, len(bitmap_pixels), 3)
            if bitmap_pixels[offset:offset + 3] != bitmap_before_action[offset:offset + 3]
        ]
        action_pixel_count = len(changed_coords)
        expected_count = EXPECTED_CELL_ACTION_PIXELS.get(click_cell)
        if expected_count is not None:
            x0, y0 = click_cell[0] * 24, click_cell[1] * 24
            assert action_pixel_count == expected_count, (
                f'FIRE at cell {click_cell} changed {action_pixel_count} pixels, '
                f'expected {expected_count}')
            assert all(x0 <= x <= x0 + 23 and y0 <= y <= y0 + 23
                       for x, y in changed_coords), (
                f'FIRE at cell {click_cell} altered pixels outside its 24x24 source cell')
    sprite_pixels = render_source_sprite_pixels(cpu)
    sprite_layer = rgba_png(320, 200, sprite_pixels)
    composite = png_rgb(320, 200, composite_bitmap_and_sprites(bitmap_pixels, sprite_pixels))
    if click_cell is None:
        bitmap_path, sprite_path, composite_path = OUTPUT, SPRITES_OUTPUT, COMPOSITE_OUTPUT
    else:
        suffix = f'-cell-{click_cell[0]}-{click_cell[1]}'
        bitmap_path = OUTPUT.with_name(f'{OUTPUT.stem}{suffix}{OUTPUT.suffix}')
        sprite_path = SPRITES_OUTPUT.with_name(f'{SPRITES_OUTPUT.stem}{suffix}{SPRITES_OUTPUT.suffix}')
        composite_path = COMPOSITE_OUTPUT.with_name(f'{COMPOSITE_OUTPUT.stem}{suffix}{COMPOSITE_OUTPUT.suffix}')
    expected_files = ((bitmap_path, rendered), (sprite_path, sprite_layer),
                      (composite_path, composite))
    if check:
        for path, expected in expected_files:
            if not path.exists() or path.read_bytes() != expected:
                raise AssertionError(f'stale C64 game-start source layer: {path.relative_to(ROOT)}')
    else:
        for path, data in expected_files:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)

    print(f'Natural SPIEL → START path: {startup_steps:,} startup instructions, '
          f'{initial_irq_count} IRQs at main menu, {first_wipe_steps:,} initial-wipe '
          f'instructions, {chooser_wipe_steps:,} chooser-wipe instructions.')
    print(f'START hitbox ${START_HIT:02X} selected state ${cpu.mem[MENU_STATE]:02X}; '
          f'after {START_TRACE_STEPS:,} source instructions: PC=${cpu.PC:04X}, '
          f'D011=${cpu.vic[0x11]:02X}, D016=${cpu.vic[0x16]:02X}, '
          f'D018=${cpu.vic[0x18]:02X}, D015=${cpu.vic[0x15]:02X}.')
    active_pixels = sum(sprite_pixels[offset + 3] != 0
                        for offset in range(0, len(sprite_pixels), 4))
    assert active_pixels == 43, f'unexpected original sprite raster: {active_pixels} opaque pixels'
    print(f'Exported source bitmap, VIC sprite overlay ({active_pixels} opaque pixels), '
          'and their 320x200 composite. Evidence remains post-depack Fairlight FLT, not PRG [I].')
    if click_cell is not None:
        print(f'Natural cursor + FIRE action at grid cell {click_cell}: '
              f'{action_pixel_count} changed bitmap pixels; saved as {composite_path.name}.')


def parse_cell(value: str) -> tuple[int, int]:
    try:
        column_text, row_text = value.split(',', 1)
        column, row = int(column_text), int(row_text)
    except ValueError as exc:
        raise ValueError('cell must be COLUMN,ROW, such as 1,0') from exc
    if not (0 <= column <= 9 and 0 <= row <= 7):
        raise ValueError('cell must be within the original 10×8 game grid')
    return column, row


def main() -> int:
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='compare all generated PNGs byte-for-byte')
    parser.add_argument('--cell', type=parse_cell, metavar='COLUMN,ROW',
                        help='naturally move the in-game cursor and FIRE at one source grid cell')
    args = parser.parse_args()
    run_capture(args.check, args.cell)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

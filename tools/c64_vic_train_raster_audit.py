#!/usr/bin/env python3
"""Audit the original live C64 train sprite RAM -> VIC -> pixel raster path.

This is a focused source oracle, not a full VIC-II/video-frame emulator. It
runs the original A1 setup, materializes a B->A train, executes the original
movement routine, then runs the game's sprite builder and coordinate-register
writer. The rasterizer reads actual sprite pointers, active sprite bytes, VIC
mode/color/position registers, bitmap/screen RAM and Color RAM. It compares the
body while explicitly excluding the reserved third sprite byte. Cycle-exact
DMA timing and browser-frame integration are outside this audit's scope.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import c64_startup_order as startup
import extract_tiles as tile_source
from c64_station_marker_capture_audit import decode_rgb_png
from extract_tiles import PAL

VIC_BANK = 0  # Verified by $D018=$18, screen pointer table at $07F8, and $39->$0E40.
WIDTH, HEIGHT = 320, 200
TRAIN_FRAMES = json.loads((ROOT / "game/src/data/c64TrainFrames.json").read_text())


class VICTraceCPU(startup.TracedCPU):
    """Keep the legacy CPU oracle's execution semantics and expose VIC writes."""

    def __init__(self, memory):
        super().__init__(memory)
        self.vic = bytearray(0x40)
        self.color_ram = bytearray(0x400)
        self.vic_writes: list[tuple[int, int]] = []
        self.sprite_ram_writes: list[tuple[int, int]] = []

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        value &= 0xFF
        port = self.mem[1]
        io_visible = bool((port & 4) and (port & 3))
        if io_visible and 0xD000 <= address <= 0xD03F:
            index = address - 0xD000
            self.vic_writes.append((address, value))
            if index == 0x19:  # VIC interrupt status is write-one-to-clear.
                self.vic[index] &= ~(value & 0x0F) & 0xFF
            else:
                self.vic[index] = value
            return
        if io_visible and 0xD800 <= address <= 0xDBFF:
            self.color_ram[address - 0xD800] = value & 0x0F
            return
        if 0x0E00 <= address < 0x1000:
            self.sprite_ram_writes.append((address, value))
        super().wr(address, value)


def prepare_source_cpu():
    """Use a full source-built A1 capture, then create a destination-A train at B."""
    # prepare() is useful for source traffic state but skips the original
    # SHAPES selector/load path. That shortcut leaves three A1 character cells
    # (screen/bitmap/Color-RAM) different from a clean source capture. Keep its
    # train state, but graft in the authentic A1 display pages before rastering.
    original_cpu_class = startup.TracedCPU
    startup.TracedCPU = VICTraceCPU
    try:
        cpu = startup.prepare(1, 1, 0x1B)
    finally:
        startup.TracedCPU = original_cpu_class
    snapshot = tile_source.clean_capture(0, 2)  # source Brett 3 is displayed as board A1
    if cpu.mem[0x78E5:0x78E5 + 13 * 8] != snapshot[0x78E5:0x78E5 + 13 * 8]:
        raise AssertionError("source traffic setup and clean A1 capture disagree on the 13x8 cell map")
    cpu.mem[0x0400:0x07F8] = snapshot[0x0400:0x07F8]
    cpu.mem[0x2000:0x3F40] = snapshot[0x2000:0x3F40]
    cpu.vic[:] = snapshot[0xD000:0xD040]
    cpu.color_ram[:] = snapshot[0xD800:0xDC00]
    cpu.mem[1] = 0x37
    cpu.mem[0x6C22] = 0  # destination A
    cpu.X = 1            # origin B
    startup.call(cpu, 0x6AE5)
    if cpu.mem[0x6C26] != 2:
        raise AssertionError("original $6AE5 did not materialize the B->A train in slot 0")
    # The game's own entry sequence writes #$3B at $6836 to select its 25-row
    # bitmap display. clean_capture handles the SHAPES/color path; this focused
    # setup applies the source-pinned screen-on value before rasterizing pixels.
    memory = (ROOT / "tools/unpacked_game.bin").read_bytes()
    if memory[0x6836:0x683B] != bytes.fromhex("A9 3B 8D 11 D0"):
        raise AssertionError("original $6836 D011 display-mode setup changed")
    cpu.vic[0x11] = 0x3B
    return cpu


def sync_original_vic(cpu) -> None:
    """Run the original frame-to-sprite copy and sprite-register writer."""
    cpu.mem[1] = 0x35  # The original display path maps I/O in before these writes.
    startup.call(cpu, 0x71AF)  # seven source frames -> active VIC sprite RAM
    startup.call(cpu, 0x727E)  # coordinate, pointer, color, and mode registers


def sprite_pointer_base(cpu) -> int:
    """Return the CPU screen-matrix base selected by D018 in VIC bank zero."""
    d018 = cpu.vic[0x18]
    return VIC_BANK + ((d018 >> 4) & 0x0F) * 0x400


def rasterize_sprite(cpu, sprite: int) -> tuple[bytes, tuple[int, int, int, int] | None]:
    """Rasterize one live VIC sprite to palette indices; 255 means transparent."""
    if not 0 <= sprite < 8:
        raise ValueError("sprite index must be in [0, 7]")
    pixels = bytearray([255]) * (WIDTH * HEIGHT)
    if not cpu.vic[0x15] & (1 << sprite):
        return bytes(pixels), None

    ptr = cpu.mem[(sprite_pointer_base(cpu) + 0x3F8 + sprite) & 0xFFFF]
    data = VIC_BANK + ptr * 64
    x = cpu.vic[sprite * 2] | (((cpu.vic[0x10] >> sprite) & 1) << 8)
    y = cpu.vic[sprite * 2 + 1]
    left, top = x - 24, y - 50
    x_scale = 2 if cpu.vic[0x1D] & (1 << sprite) else 1
    y_scale = 2 if cpu.vic[0x17] & (1 << sprite) else 1
    multicolor = bool(cpu.vic[0x1C] & (1 << sprite))
    local_color = cpu.vic[0x27 + sprite] & 0x0F
    shared_1 = cpu.vic[0x25] & 0x0F
    shared_2 = cpu.vic[0x26] & 0x0F
    min_x, min_y, max_x, max_y = WIDTH, HEIGHT, -1, -1

    units = 12 if multicolor else 24
    for sy in range(21):
        for unit_x in range(units):
            if multicolor:
                packed = cpu.mem[data + sy * 3 + unit_x // 4]
                code = (packed >> (6 - 2 * (unit_x % 4))) & 3
                if code == 0:
                    continue
                color = shared_1 if code == 1 else local_color if code == 2 else shared_2
                source_width = 2
            else:
                packed = cpu.mem[data + sy * 3 + unit_x // 8]
                if not packed & (0x80 >> (unit_x % 8)):
                    continue
                color = local_color
                source_width = 1

            for dx in range(source_width * x_scale):
                px = left + unit_x * source_width * x_scale + dx
                if px < 0 or px >= WIDTH:
                    continue
                for dy in range(y_scale):
                    py = top + sy * y_scale + dy
                    if py < 0 or py >= HEIGHT:
                        continue
                    pixels[py * WIDTH + px] = color
                    min_x, min_y = min(min_x, px), min(min_y, py)
                    max_x, max_y = max(max_x, px), max(max_y, py)

    bbox = None if max_x < 0 else (min_x, min_y, max_x, max_y)
    return bytes(pixels), bbox


def bitmap_code_at(cpu, x: int, y: int) -> int:
    """Return the multicolor bitmap code under a native 320x200 pixel."""
    bitmap_base = VIC_BANK + ((cpu.vic[0x18] & 0x08) << 10)
    cell = (y // 8) * 40 + x // 8
    packed = cpu.mem[bitmap_base + cell * 8 + y % 8]
    return (packed >> (6 - 2 * ((x % 8) // 2))) & 3


def rasterize_bitmap(cpu) -> bytes:
    """Decode the original game's bitmap + screen RAM + color RAM to palette indices."""
    d018 = cpu.vic[0x18]
    screen_base = VIC_BANK + ((d018 >> 4) & 0x0F) * 0x400
    bitmap_base = VIC_BANK + ((d018 & 0x08) << 10)
    if (screen_base, bitmap_base) != (0x0400, 0x2000):
        raise AssertionError(f"unexpected source screen/bitmap bases ${screen_base:04X}/${bitmap_base:04X}")
    if not cpu.vic[0x11] & 0x20 or not cpu.vic[0x16] & 0x10:
        raise AssertionError("expected original multicolor bitmap mode")
    pixels = bytearray(WIDTH * HEIGHT)
    background = cpu.vic[0x21] & 0x0F
    for y in range(HEIGHT):
        for x in range(WIDTH):
            # The game's active picture is 312x192; the captured source board
            # preserves the eight-pixel right and bottom VIC border as black.
            if x >= 312 or y >= 192:
                pixels[y * WIDTH + x] = 0
                continue
            cell = (y // 8) * 40 + x // 8
            packed = cpu.mem[bitmap_base + cell * 8 + y % 8]
            code = (packed >> (6 - 2 * ((x % 8) // 2))) & 3
            screen = cpu.mem[screen_base + cell]
            if code == 0:
                color = background
            elif code == 1:
                color = screen >> 4
            elif code == 2:
                color = screen & 0x0F
            else:
                color = cpu.color_ram[cell] & 0x0F
            pixels[y * WIDTH + x] = color
    return bytes(pixels)


def composite_source_frame(bitmap: bytes, sprite: bytes, cpu) -> bytes:
    """Composite one decoded sprite over the bitmap using VIC priority."""
    pixels = bytearray(bitmap)
    behind = bool(cpu.vic[0x1B] & 1)
    for position, color in enumerate(sprite):
        if color == 255:
            continue
        if behind and bitmap_code_at(cpu, position % WIDTH, position // WIDTH) != 0:
            continue
        pixels[position] = color
    return bytes(pixels)


def rasterize_port_body_equivalent(cpu, frame_id: int,
                                   route_x: int, route_y: int) -> bytes:
    """Decode the current TS body bytes, excluding the reserved glyph column."""
    pixels = bytearray([255]) * (WIDTH * HEIGHT)
    frame = TRAIN_FRAMES[f"{frame_id:02x}"]
    left, top = route_x - 8, route_y - 13
    shared_1, train_color, shared_2 = cpu.vic[0x25] & 15, cpu.vic[0x27] & 15, cpu.vic[0x26] & 15

    def paint(packed: int, x0: int, y0: int) -> None:
        for pair in range(4):
            code = (packed >> (6 - pair * 2)) & 3
            if code == 0:
                continue
            color = shared_1 if code == 1 else train_color if code == 2 else shared_2
            for dx in range(2):
                px = x0 + pair * 2 + dx
                if 0 <= px < WIDTH and 0 <= y0 < HEIGHT:
                    pixels[y0 * WIDTH + px] = color

    for row in range(21):
        for column in (0, 1):
            paint(frame[row * 3 + column], left + column * 8, top + row)
    return bytes(pixels)


def mask_reserved_glyph_column(raster: bytes, left: int, top: int) -> bytes:
    """Ignore sprite byte column 2; its display is deliberately not asserted."""
    masked = bytearray(raster)
    for y in range(top, top + 21):
        if not 0 <= y < HEIGHT:
            continue
        for x in range(left + 16, left + 24):
            if 0 <= x < WIDTH:
                masked[y * WIDTH + x] = 255
    return bytes(masked)


def raster_bbox(raster: bytes) -> tuple[int, int, int, int] | None:
    points = [(index % WIDTH, index // WIDTH)
              for index, color in enumerate(raster) if color != 255]
    return None if not points else (
        min(x for x, _ in points), min(y for _, y in points),
        max(x for x, _ in points), max(y for _, y in points),
    )


def run_audit() -> list[dict[str, object]]:
    cpu = prepare_source_cpu()
    samples: list[dict[str, object]] = []
    # Moving a source train should not repaint the board bitmap. Keep the
    # underlying raster pages so an attached mark can be distinguished from
    # pixels left behind by tile/bitmap drawing.
    board_pages = (
        bytes(cpu.mem[0x0400:0x07F8]),
        bytes(cpu.mem[0x2000:0x3F40]),
        bytes(cpu.color_ram),
    )

    # The native source holds the train at its station for 80 movement periods;
    # its following source step selects frame $20 and advances B->A by one pixel.
    for step in range(83):
        write_start = len(cpu.sprite_ram_writes)
        sync_original_vic(cpu)
        builder_writes = cpu.sprite_ram_writes[write_start:]
        raster, bbox = rasterize_sprite(cpu, 0)
        pointer = cpu.mem[sprite_pointer_base(cpu) + 0x3F8]
        active = bytes(cpu.mem[VIC_BANK + pointer * 64:VIC_BANK + pointer * 64 + 63])
        frame = cpu.mem[0x70]
        source = cpu.mem[0xC817 + frame] | (cpu.mem[0xC82F + frame] << 8)
        source_bytes = bytes(cpu.mem[source:source + 63])
        samples.append({
            "movementStep": step,
            "frame": frame,
            "sourceAddress": source,
            "sourceBytes": source_bytes,
            "builderWrites": tuple(address for address, _ in builder_writes),
            "sourceX": cpu.mem[0x781D],
            "sourceY": cpu.mem[0x781E],
            "vicX": cpu.vic[0],
            "vicY": cpu.vic[1],
            "spriteEnabled": bool(cpu.vic[0x15] & 1),
            "shared1": cpu.vic[0x25] & 15,
            "shared2": cpu.vic[0x26] & 15,
            "trainColor": cpu.vic[0x27] & 15,
            "pointer": pointer,
            "spriteAddress": VIC_BANK + pointer * 64,
            "spriteBytes": active,
            "raster": raster,
            "bbox": bbox,
        })
        startup.call(cpu, 0x750E)
        current_pages = (
            bytes(cpu.mem[0x0400:0x07F8]),
            bytes(cpu.mem[0x2000:0x3F40]),
            bytes(cpu.color_ram),
        )
        if current_pages != board_pages:
            raise AssertionError(f"source train movement repainted screen/bitmap/color RAM after step {step}")

    # Structural invariants pin the full memory/data path, not a guessed glyph
    # visibility: $C875 reads the selected source at $0800 for frame $20 and
    # writes only bytes 0/1 of each sprite row, preserving byte 2 for $6AE5.
    # VIC pointer $39 selects active RAM $0E40; $6AE5 writes to $0E45.
    train = samples[0]
    if train["pointer"] != 0x39 or train["spriteAddress"] != 0x0E40:
        raise AssertionError("VIC sprite 0 no longer resolves pointer $39 to active RAM $0E40")
    if cpu.mem[0x6B85] != 0x0E or cpu.mem[0x6B8C] != 0x45:
        raise AssertionError("$6AE5 slot-0 glyph pointer no longer resolves to $0E45")
    first_northbound = samples[81]
    if first_northbound["sourceAddress"] != 0x0800:
        raise AssertionError("frame $20 no longer resolves through $C817/$C82F to $0800")
    expected_body_writes = {
        0x0E40 + row * 3 + column
        for row in range(21)
        for column in (0, 1)
    }
    actual_body_writes = {
        address for address in first_northbound["builderWrites"]
        if 0x0E40 <= address < 0x0E80
    }
    if actual_body_writes != expected_body_writes:
        raise AssertionError("$71AF/$C875 no longer writes exactly bytes 0/1 of all 21 sprite rows")
    source_body = first_northbound["sourceBytes"]
    active = first_northbound["spriteBytes"]
    if any(active[row * 3 + column] != source_body[row * 3 + column]
           for row in range(21) for column in (0, 1)):
        raise AssertionError("active sprite body bytes differ from the source frame table")
    if samples[81]["sourceY"] != samples[80]["sourceY"] - 1:
        raise AssertionError("expected the source B->A movement step to advance north by one pixel")
    if samples[81]["frame"] != 0x20:
        raise AssertionError(f"expected source northbound frame $20, got ${samples[81]['frame']:02X}")
    if samples[81]["vicY"] != samples[81]["sourceY"]:
        raise AssertionError("source VIC Y register diverged from the original sprite coordinate table")
    body_mismatches = {}
    for index in (80, 81, 82):
        sample = samples[index]
        route_x = sample["vicX"] - 16
        route_y = sample["vicY"] - 37
        source_body = mask_reserved_glyph_column(
            sample["raster"], route_x - 8, route_y - 13)
        port_body = rasterize_port_body_equivalent(cpu, 0x20, route_x, route_y)
        mismatch_count = sum(a != b for a, b in zip(source_body, port_body))
        body_mismatches[index] = mismatch_count
        if mismatch_count:
            raise AssertionError(f"northbound body parity differs at movement step {index}: {mismatch_count} pixels")
        sample["tsVICBodyPixelMismatches"] = mismatch_count
    if cpu.vic[0x18] != 0x18 or not cpu.vic[0x1C] & 1:
        raise AssertionError("expected source bitmap layout D018=$18 and multicolor sprite 0")
    if cpu.vic[0x17] & 1 or cpu.vic[0x1D] & 1:
        raise AssertionError("unexpected sprite-0 expansion in the source VIC state")

    # The materialized slot starts at frame $34, whose source bitmap is blank;
    # only the destination glyph is visible until the first $750E path step
    # writes the directional body frame. Pin that visible birth transition.
    birth = samples[0]
    birth_body = mask_reserved_glyph_column(
        birth["raster"], birth["vicX"] - 24, birth["vicY"] - 50)
    if birth["frame"] != 0x34 or not birth["spriteEnabled"] or any(pixel != 255 for pixel in birth_body):
        raise AssertionError("new source train should enable its sprite with blank $34 body at birth")
    birth_glyph_count = sum(pixel != 255 for pixel in birth["raster"])
    if birth_glyph_count != 24:
        raise AssertionError(f"destination-A glyph should be visible alone at birth, got {birth_glyph_count} pixels")
    first_path_step = samples[1]
    first_body = mask_reserved_glyph_column(
        first_path_step["raster"], first_path_step["vicX"] - 24, first_path_step["vicY"] - 50)
    if first_path_step["frame"] != 0x20 or not any(pixel != 255 for pixel in first_body):
        raise AssertionError("first $750E path step should make the source train body visible")

    # The glyph's real source footprint is an eight-byte-spaced source glyph
    # written into column 2 at rows 1..6. Verify its source bytes before the
    # unmasked raster/composite diagnostic below reports their static output.
    glyph_rows = bytes(samples[81]["spriteBytes"][row * 3 + 2] for row in range(1, 7))
    if glyph_rows != bytes((cpu.mem[0xC678 + 8 * 0 + row] ^ 0xFF for row in range(6))):
        raise AssertionError("active VIC sprite glyph bytes differ from the original $6AE5 writes")

    def first_glyph_row(sample):
        left = sample["vicX"] - 24 + 16  # third byte of the multicolor sprite
        y = sample["vicY"] - 50 + 1      # $6AE5 starts the letter at sprite row 1
        raster = sample["raster"]
        return [(x, y) for x in range(left, left + 8)
                if 0 <= y < HEIGHT and raster[y * WIDTH + x] != 255]

    mark_positions = [first_glyph_row(samples[index]) for index in (80, 81, 82)]
    expected_mark_positions = [[(72, y), (73, y)] for y in (96, 95, 94)]
    if mark_positions != expected_mark_positions:
        raise AssertionError(
            f"source A glyph's two-pixel first row no longer follows VIC Y: {mark_positions}")
    for index, pixels in zip((80, 81, 82), mark_positions):
        samples[index]["glyphFirstRowPixels"] = pixels

    # Compare the current browser packed-byte BODY layout against this actual
    # source VIC raster for a northbound $20 frame, excluding the reserved
    # column. Source station coordinates map to the browser route point through
    # the already-audited VIC viewport.
    route_x = first_northbound["vicX"] - 16
    route_y = first_northbound["vicY"] - 37
    port_body = rasterize_port_body_equivalent(cpu, 0x20, route_x, route_y)
    source_body_raster = mask_reserved_glyph_column(
        first_northbound["raster"], route_x - 8, route_y - 13)
    if port_body != source_body_raster:
        mismatches = sum(a != b for a, b in zip(port_body, source_body_raster))
        raise AssertionError(f"TS-equivalent northbound body differs from live VIC outside reserved column at {mismatches} pixels")
    samples[81]["tsVICBodyPixelMismatches"] = 0

    # Go one layer deeper: decode the actual A1 bitmap/screen/color RAM and
    # compare the source and TS-equivalent BODY composites for this pose. The
    # reserved third byte/glyph column is explicitly excluded from this test.
    if cpu.vic[0x1B] & 1:
        raise AssertionError("source sprite 0 is behind bitmap data; TS body parity needs priority handling")
    bitmap = rasterize_bitmap(cpu)
    board_path = ROOT / "game/public/gfx/c64/boards/board_A1.png"
    board_width, board_height, board_rgb = decode_rgb_png(board_path)
    if (board_width, board_height) != (WIDTH, HEIGHT):
        raise AssertionError("source A1 board asset is not a 320x200 native raster")
    source_bitmap_rgb = bytes(channel for color in bitmap for channel in PAL[color])
    if source_bitmap_rgb != board_rgb:
        mismatch_count = sum(source_bitmap_rgb[i:i + 3] != board_rgb[i:i + 3]
                             for i in range(0, len(board_rgb), 3))
        raise AssertionError(f"clean A1 bitmap/screen/color-RAM decode differs from board asset by {mismatch_count} pixels")
    native_composite = composite_source_frame(bitmap, source_body_raster, cpu)
    port_composite = composite_source_frame(bitmap, port_body, cpu)
    if port_composite != native_composite:
        mismatches = sum(a != b for a, b in zip(port_composite, native_composite))
        raise AssertionError(f"northbound TS-equivalent body composite differs by {mismatches} pixels")
    # Do not hide the third sprite-byte column while investigating the reported
    # mark. Decode and report its actual source-raster pixels and the scene
    # pixels they change; this does not assert that these are the same mark.
    sprite_left, sprite_top = first_northbound["vicX"] - 24, first_northbound["vicY"] - 50
    full_source_composite = composite_source_frame(bitmap, first_northbound["raster"], cpu)
    glyph_pixels = []
    glyph_changes = []
    for y in range(sprite_top, sprite_top + 21):
        for x in range(sprite_left + 16, sprite_left + 24):
            if 0 <= x < WIDTH and 0 <= y < HEIGHT:
                at = y * WIDTH + x
                source_color = first_northbound["raster"][at]
                if source_color != 255:
                    glyph_pixels.append((x, y, source_color))
                if full_source_composite[at] != bitmap[at]:
                    glyph_changes.append((x, y, bitmap[at], full_source_composite[at]))
    samples[81]["reservedColumnSourcePixels"] = glyph_pixels
    samples[81]["reservedColumnSceneChanges"] = glyph_changes
    samples[81]["sourceBitmapAssetPixelMismatches"] = 0
    samples[81]["tsBodyCompositePixelMismatches"] = 0
    return samples


def main() -> None:
    samples = run_audit()
    for index in (0, 1, 80, 81, 82):
        sample = samples[index]
        body_raster = mask_reserved_glyph_column(
            sample["raster"], sample["vicX"] - 24, sample["vicY"] - 50)
        x0, y0, x1, y1 = raster_bbox(body_raster) or (None, None, None, None)
        print(
            f"step={index:02d} frame=${sample['frame']:02X} "
            f"source=(${sample['sourceAddress']:04X}; {sample['sourceX']},{sample['sourceY']}) "
            f"VIC=({sample['vicX']},{sample['vicY']}) enabled={int(sample['spriteEnabled'])} "
            f"ptr=${sample['pointer']:02X}->${sample['spriteAddress']:04X} "
            f"body-bbox=({x0},{y0})-({x1},{y1})"
        )
    a = samples[81]
    body_pixels = sum(value != 255 for value in mask_reserved_glyph_column(
        a["raster"], a["vicX"] - 24, a["vicY"] - 50))
    print(
        "source path verified: $C817/$C82F frame $20 at $0800 -> $0E40 via $71AF/$C875; "
        "$C678 glyph rows are written at $0E45,+3*n by $6AE5; "
        "the frame builder preserves that column; VIC pointer $39; "
        f"northbound body raster has {body_pixels} decoded pixels."
    )
    body_diffs = ", ".join(f"{i}:{samples[i]['tsVICBodyPixelMismatches']}" for i in (80, 81, 82))
    print(f"TS-equivalent body vs live VIC outside reserved column, step:differences = {body_diffs}.")
    print(f"birth frame ${samples[0]['frame']:02X}: source sprite is enabled with {sum(value != 255 for value in samples[0]['raster'])} destination-glyph pixels and no body; first $750E step shows frame ${samples[1]['frame']:02X} body.")
    print(f"clean A1 bitmap/screen/color-RAM raster vs board asset: {a['sourceBitmapAssetPixelMismatches']} RGB pixel mismatches.")
    print(f"source bitmap + body vs TS-equivalent composite (reserved column excluded): {a['tsBodyCompositePixelMismatches']} palette-pixel mismatches.")
    print(f"source A glyph first-row pixels at movement steps 80/81/82: {[samples[i]['glyphFirstRowPixels'] for i in (80, 81, 82)]}; board bitmap/screen/color RAM remain unchanged while they move.")
    glyph_pixels = a["reservedColumnSourcePixels"]
    scene_changes = a["reservedColumnSceneChanges"]
    print(f"unmasked source reserved-column pixels at step 81: {glyph_pixels}")
    print(f"full-source-sprite scene changes in that column (x,y,before,after): {scene_changes}")
    print("The two-pixel row above is an authentic source destination-A glyph row, but the user explicitly distinguished it from the port-only Y artifact; it is not an explanation for that artifact.")
    print("Scope: static source frame and board capture are compared; no cycle-exact VIC DMA/IRQ or browser screenshot is modeled.")


if __name__ == "__main__":
    main()

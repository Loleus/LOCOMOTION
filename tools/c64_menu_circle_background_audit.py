#!/usr/bin/env python3
"""Audit source-backed FLT menu wallpaper and title-panel pixels.

This is a bounded source-routine/layer audit from the post-depack FLT snapshot,
not a natural-boot or full VIC-render claim. It leaves $9E0C as found, executes
$9573, then applies the seven exact bitmap transfers and $FB title-cell band
from $80E2. The comparison checks unobscured wallpaper plus the logo-panel ROI;
$95F2 UI/copyright/button rendering and other VIC layers are not synthesized.
"""
from pathlib import Path
import struct
import sys
import zlib

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
REFERENCE = ROOT / 'tools/visuals/c64-menu-title-source.png'
RETURN_PC = 0x0200
WIDTH, HEIGHT = 320, 200


def call(cpu: CPU, address: int, limit: int = 100_000) -> int:
    cpu.SP = 0xFF
    cpu.push((RETURN_PC - 1) >> 8)
    cpu.push((RETURN_PC - 1) & 0xFF)
    cpu.PC = address
    for steps in range(limit):
        if cpu.PC == RETURN_PC:
            return steps
        cpu.step()
    raise AssertionError(f'${address:04X} did not return; PC=${cpu.PC:04X}')


def decode_rgb_png(path: Path) -> tuple[int, int, bytes]:
    """Decode the reference's 8-bit, non-interlaced RGB PNG using stdlib only."""
    blob = path.read_bytes()
    assert blob[:8] == b'\x89PNG\r\n\x1a\n'
    pos = 8
    compressed = bytearray()
    while pos < len(blob):
        size = struct.unpack_from('>I', blob, pos)[0]
        kind = blob[pos + 4:pos + 8]
        data = blob[pos + 8:pos + 8 + size]
        pos += 12 + size
        if kind == b'IHDR':
            width, height, depth, color_type, compression, filtering, interlace = struct.unpack('>IIBBBBB', data)
            assert (depth, color_type, compression, filtering, interlace) == (8, 2, 0, 0, 0)
        elif kind == b'IDAT':
            compressed.extend(data)
        elif kind == b'IEND':
            break
    raw = zlib.decompress(compressed)
    bpp = 3
    stride = width * bpp
    pixels = bytearray(height * stride)
    src = 0
    for y in range(height):
        filt = raw[src]
        src += 1
        row = bytearray(raw[src:src + stride])
        src += stride
        prior = pixels[(y - 1) * stride:y * stride] if y else bytearray(stride)
        for i in range(stride):
            left = row[i - bpp] if i >= bpp else 0
            up = prior[i]
            upper_left = prior[i - bpp] if i >= bpp else 0
            if filt == 1:
                predictor = left
            elif filt == 2:
                predictor = up
            elif filt == 3:
                predictor = (left + up) // 2
            elif filt == 4:
                p = left + up - upper_left
                pa, pb, pc = abs(p - left), abs(p - up), abs(p - upper_left)
                predictor = left if pa <= pb and pa <= pc else up if pb <= pc else upper_left
            else:
                assert filt == 0, f'unsupported PNG filter {filt}'
                predictor = 0
            row[i] = (row[i] + predictor) & 0xFF
        pixels[y * stride:(y + 1) * stride] = row
    assert (width, height) == (WIDTH, HEIGHT)
    return width, height, bytes(pixels)


# State 1 enters through $80E2 -> $8565 -> $9573. Its $9B0A table byte is
# zero, so the branch keeps the same $1120 source pointers as this no-force probe.
assert MEMORY[0x80E2:0x80E5] == bytes.fromhex('20 65 85')
assert MEMORY[0x8565:0x8574] == bytes.fromhex(
    '20 73 95 ae 0c 9e 20 f2 95 ad 0c 9e 4c 9d 93'
)
assert MEMORY[0x9B0A] == 0

# Pin the original routine shape: clear screen, set bitmap/source pointers, then
# copy the source pattern to the bitmap. Do not seed or alter the menu-state byte.
assert MEMORY[0x9573:0x9596] == bytes.fromhex(
    'a2 00 a9 fc 9d 00 04 9d 00 05 9d 00 06 9d 00 07 e8 d0 f1 '
    'a9 00 85 a0 a9 20 85 a1 a9 20 85 a2 a9 11 85 a3'
)
assert MEMORY[0x95AE:0x95B6] == bytes.fromhex('20 b6 95 c6 ad 10 f9 60')
assert MEMORY[0x80E5:0x8114] == bytes.fromhex(
    'a2 00 bd 00 b7 9d a8 22 bd 40 b8 9d e8 23 bd 80 b9 9d 28 25 '
    'bd c0 ba 9d 68 26 bd 00 bc 9d a8 27 bd 40 bd 9d e8 28 '
    'bd 80 be 9d 28 2a ca d0 d3'
)
assert MEMORY[0x8114:0x812D] == bytes.fromhex(
    'a9 fb a2 1f 9d 54 04 9d 7c 04 9d a4 04 9d cc 04 '
    '9d f4 04 9d 1c 05 ca 10 eb'
)

cpu = CPU(MEMORY)
cpu.mem[1] = 0x37  # C64 normal RAM + I/O-visible banking for this routine.
state_before = cpu.mem[0x9E0C]
steps = call(cpu, 0x9573)
assert cpu.mem[0x9E0C] == state_before, 'the audit must not force/change the menu state'
assert cpu.mem[0x0400:0x0800] == bytes((0xFC,)) * 0x400

# $FC means bitmap bit 1 -> screen high color $F (#CCC) and bit 0 -> low $C (#888).
rendered = bytearray(WIDTH * HEIGHT * 3)
for y in range(HEIGHT):
    cell_y, row_y = divmod(y, 8)
    for x in range(WIDTH):
        cell_x, pixel_x = divmod(x, 8)
        bitmap = cpu.mem[0x2000 + (cell_y * 40 + cell_x) * 8 + row_y]
        bright = bool(bitmap & (0x80 >> pixel_x))
        color = (204, 204, 204) if bright else (136, 136, 136)
        offset = (y * WIDTH + x) * 3
        rendered[offset:offset + 3] = bytes(color)

_, _, reference = decode_rgb_png(REFERENCE)
# Exclude the menu's opaque logo/header panel and both green buttons plus their
# drop shadows; compare only pixels visibly showing the circle wallpaper.
panel = (8, 312, 8, 92)
buttons = (78, 248, 110, 185)
compared = 0
mismatches = 0
for y in range(HEIGHT):
    for x in range(WIDTH):
        if panel[0] <= x < panel[1] and panel[2] <= y < panel[3]:
            continue
        if buttons[0] <= x < buttons[1] and buttons[2] <= y < buttons[3]:
            continue
        i = (y * WIDTH + x) * 3
        rgb = reference[i:i + 3]
        if rgb not in (bytes((136, 136, 136)), bytes((204, 204, 204))):
            continue
        compared += 1
        mismatches += rendered[i:i + 3] != rgb

assert compared >= 25_000, f'only {compared} unobscured wallpaper pixels compared'
assert mismatches == 0, f'{mismatches}/{compared} wallpaper pixels differ from the reference'

# Apply the exact seven transfers and $FB cell attributes from $80E2. This is
# still a layer-level reconstruction: $95F2's copyright/UI text is not faked.
menu_memory = bytearray(cpu.mem)
for source, destination in (
    (0xB700, 0x22A8), (0xB840, 0x23E8), (0xB980, 0x2528),
    (0xBAC0, 0x2668), (0xBC00, 0x27A8), (0xBD40, 0x28E8),
    (0xBE80, 0x2A28),
):
    menu_memory[destination:destination + 0x100] = MEMORY[source:source + 0x100]
for base in (0x0454, 0x047C, 0x04A4, 0x04CC, 0x04F4, 0x051C):
    menu_memory[base:base + 32] = bytes((0xFB,)) * 32

# The transfer/attribute layer reproduces the actual title panel and LOCOMOTION
# wordmark exactly in its visible ROI, without borrowing the PRESTIGE intro art.
title_colors = {15: (204, 204, 204), 12: (136, 136, 136), 11: (68, 68, 68)}
logo_box = (40, 286, 16, 58)
logo_pixels = 0
logo_mismatches = 0
for y in range(logo_box[2], logo_box[3]):
    cell_y, row_y = divmod(y, 8)
    for x in range(logo_box[0], logo_box[1]):
        cell_x, pixel_x = divmod(x, 8)
        bits = menu_memory[0x2000 + (cell_y * 40 + cell_x) * 8 + row_y]
        cell = menu_memory[0x0400 + cell_y * 40 + cell_x]
        color_index = cell >> 4 if bits & (0x80 >> pixel_x) else cell & 0x0F
        expected = title_colors[color_index]
        i = (y * WIDTH + x) * 3
        logo_mismatches += bytes(expected) != reference[i:i + 3]
        logo_pixels += 1
assert logo_pixels == 10_332
assert logo_mismatches == 0, f'{logo_mismatches}/{logo_pixels} logo/panel pixels differ'

print(f'FLT $9573 wallpaper source audit ok: {steps} instructions;')
print(f'  untouched $9E0C=${state_before:02X}; source pattern copied from $1120 to bitmap $2000;')
print(f'  circle wallpaper: {compared} unobscured reference pixels, 0 mismatches;')
print(f'  $80E2 bitmap transfers + $FB title band: {logo_pixels} pixels, 0 mismatches in logo/panel ROI.')

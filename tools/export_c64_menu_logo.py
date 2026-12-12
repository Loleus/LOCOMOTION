#!/usr/bin/env python3
"""Export the native title wordmark with clear bottom padding for UI scaling.

Input reference: tools/visuals/c64-menu-title-source.png (320x200).
Crop: (42,14)-(286,57); #444 header-panel pixels become transparent.
Two fully transparent rows below the original crop prevent its bottom outline
from being clipped in menu and corner-logo image boxes. Uses Pillow or a small
built-in RGB-PNG decoder that preserves source pixel values exactly.
"""
from pathlib import Path
import struct
import zlib

try:
    from PIL import Image
except ModuleNotFoundError:
    Image = None

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'tools/visuals/c64-menu-title-source.png'
OUTPUT = ROOT / 'game/public/gfx/c64/menu-title-logo.png'
BOX = (42, 14, 286, 57)

OUTPUT.parent.mkdir(parents=True, exist_ok=True)
if Image is not None:
    image = Image.open(SOURCE).convert('RGBA')
    if image.size != (320, 200):
        raise SystemExit(f'{SOURCE.name} must be a native 320x200 C64 reference image')
    source_crop = image.crop(BOX)
    px = source_crop.load()
    for y in range(source_crop.height):
        for x in range(source_crop.width):
            if px[x, y][:3] == (68, 68, 68):
                px[x, y] = (0, 0, 0, 0)
    # The source crop is tight to the last painted logo pixels. Keep its
    # original rows untouched, but add transparent breathing room below it.
    logo = Image.new('RGBA', (source_crop.width, source_crop.height + 2), (0, 0, 0, 0))
    logo.alpha_composite(source_crop, (0, 0))
    logo.save(OUTPUT, optimize=False)
else:
    signature = b'\x89PNG\r\n\x1a\n'
    data = SOURCE.read_bytes()
    if not data.startswith(signature):
        raise SystemExit(f'{SOURCE.name} is not a PNG')
    pos = len(signature)
    chunks = []
    while pos < len(data):
        length = struct.unpack('>I', data[pos:pos + 4])[0]
        kind = data[pos + 4:pos + 8]
        payload = data[pos + 8:pos + 8 + length]
        chunks.append((kind, payload))
        pos += length + 12
        if kind == b'IEND':
            break
    header = next(payload for kind, payload in chunks if kind == b'IHDR')
    width, height, depth, color_type, compression, filtering, interlace = struct.unpack('>IIBBBBB', header)
    if (width, height, depth, color_type, interlace) != (320, 200, 8, 2, 0):
        raise SystemExit(f'{SOURCE.name} must be non-interlaced 8-bit RGB at 320x200')
    compressed = b''.join(payload for kind, payload in chunks if kind == b'IDAT')
    filtered = zlib.decompress(compressed)
    stride = width * 3
    rows = []
    previous = bytearray(stride)
    offset = 0
    for _y in range(height):
        filter_type = filtered[offset]
        offset += 1
        scan = bytearray(filtered[offset:offset + stride])
        offset += stride
        for i in range(stride):
            left = scan[i - 3] if i >= 3 else 0
            up = previous[i]
            upper_left = previous[i - 3] if i >= 3 else 0
            if filter_type == 1:
                predictor = left
            elif filter_type == 2:
                predictor = up
            elif filter_type == 3:
                predictor = (left + up) // 2
            elif filter_type == 4:
                estimate = left + up - upper_left
                da, db, dc = abs(estimate - left), abs(estimate - up), abs(estimate - upper_left)
                predictor = left if da <= db and da <= dc else up if db <= dc else upper_left
            elif filter_type == 0:
                predictor = 0
            else:
                raise SystemExit(f'unsupported PNG filter {filter_type}')
            scan[i] = (scan[i] + predictor) & 0xFF
        rows.append(scan)
        previous = scan

    x0, y0, x1, y1 = BOX
    rgba_rows = []
    for y in range(y0, y1):
        row = bytearray()
        source_row = rows[y]
        for x in range(x0, x1):
            i = x * 3
            r, g, b = source_row[i:i + 3]
            row.extend((0, 0, 0, 0) if (r, g, b) == (68, 68, 68) else (r, g, b, 255))
        rgba_rows.append(b'\0' + row)
    rgba_rows.extend((b'\0' + bytes(244 * 4),) * 2)
    raw = b''.join(rgba_rows)

    def png_chunk(kind: bytes, payload: bytes) -> bytes:
        body = kind + payload
        return (struct.pack('>I', len(payload)) + body
                + struct.pack('>I', zlib.crc32(body) & 0xFFFFFFFF))

    ihdr = struct.pack('>IIBBBBB', 244, 45, 8, 6, 0, 0, 0)
    output = (signature + png_chunk(b'IHDR', ihdr) + png_chunk(b'sRGB', b'\0')
              + png_chunk(b'IDAT', zlib.compress(raw, 9)) + png_chunk(b'IEND', b''))
    OUTPUT.write_bytes(output)
print(f'exported {OUTPUT.relative_to(ROOT)}: 244x45 including 2 transparent bottom pixels')

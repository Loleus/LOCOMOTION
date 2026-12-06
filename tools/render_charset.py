"""render_charset.py — render 8x8 glyphs from game memory to PNG for inspection.
Usage: python3 render_charset.py [start] [count] [out.png]
Default: $5000-$5FFF (512 glyphs, game charset per D018=$18 bank1).
"""
import sys
from PIL import Image, ImageDraw

game = open('/home/user/LOCOMOTION/tools/unpacked_game.bin', 'rb').read()

start = int(sys.argv[1], 16) if len(sys.argv) > 1 else 0x5000
count = int(sys.argv[2], 16) if len(sys.argv) > 2 else 512
outp = sys.argv[3] if len(sys.argv) > 3 else '/home/user/LOCOMOTION/tools/charset_render.png'

COLS = 16
SCALE = 12
rows = (count + COLS - 1) // COLS
img = Image.new('RGB', (COLS * 8 * SCALE + COLS * 8, rows * 8 * SCALE + rows * 24), (40, 24, 16))
d = ImageDraw.Draw(img)
for g in range(count):
    gx = (g % COLS) * (8 * SCALE + 8)
    gy = (g // COLS) * (8 * SCALE + 24) + 20
    for y in range(8):
        b = game[start + g * 8 + y]
        for x in range(8):
            c = (245, 210, 120) if (b >> (7 - x)) & 1 else (25, 15, 10)
            d.rectangle([gx + x * SCALE, gy + y * SCALE, gx + x * SCALE + SCALE - 1, gy + y * SCALE + SCALE - 1], fill=c)
    d.text((gx, gy - 16), '%02X' % (g & 0xFF) + ('' if count <= 256 else '/%d' % g), fill=(140, 200, 255))
img.save(outp)
print('saved', outp, 'start=$%04X count=%d' % (start, count))

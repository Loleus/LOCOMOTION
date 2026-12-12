#!/usr/bin/env python3
"""Crop the native-resolution title wordmark from the supplied C64 menu raster.

Input reference: tools/visuals/c64-menu-title-source.png (320x200).
Crop: (42,14)-(286,57); #444 header-panel pixels become transparent.
Requires Pillow (same as the visual asset tools).
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'tools/visuals/c64-menu-title-source.png'
OUTPUT = ROOT / 'game/public/gfx/c64/menu-title-logo.png'
BOX = (42, 14, 286, 57)

image = Image.open(SOURCE).convert('RGBA')
if image.size != (320, 200):
    raise SystemExit(f'{SOURCE.name} must be a native 320x200 C64 reference image')
logo = image.crop(BOX)
px = logo.load()
for y in range(logo.height):
    for x in range(logo.width):
        if px[x, y][:3] == (68, 68, 68):
            px[x, y] = (0, 0, 0, 0)
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
logo.save(OUTPUT, optimize=False)
print(f'exported {OUTPUT.relative_to(ROOT)}: {logo.width}x{logo.height} native pixels')

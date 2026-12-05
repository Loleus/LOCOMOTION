#!/usr/bin/env python3
"""GROUND TILE GENERATOR — the revolve asset model.

Bakes the ground tile sheets the game renders with: per game set (A..L)
six STRUCTURALLY DIFFERENT 96x96 regolith tiles into one 576x96 sheet
(game/public/gfx/ground-<L>.png). The sheets are committed to the repo;
the game blits them minified 96 -> 24 px, and THAT minification is what
turns fine grain into photographic texture (revolve: 144px photo stones
at 64px).

Tile content = only what the Mars reference photos actually show, at the
right scale: sub-pixel-fine grain (0.4-1.1 px in the bake), soft tone
mottling, small irregular pebbles, occasional micro-cracks, dense dark
roughness patches and concentrated bright gravel clusters - spread over
six variant kinds (smooth / pebbly / dark-rough / gravel / cracked /
mixed) so a board reads as varied terrain, not repeated speckle.

No rims, no seams, no invented shapes.

Run:  python3 tools/generate_ground.py
"""
import colorsys
import math
import os
import random
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'game', 'public', 'gfx')
TILE = 96
VARIANTS = 6
SUN = (-0.66, -0.75)  # NW, same as the renderer

# mirrors render.ts GAME_SETS (hue, sat) — anchor family from the reference photos
GAME_SETS = {
    'A': (12, 44), 'B': (22, 42), 'C': (28, 38), 'D': (352, 24),
    'E': (18, 50), 'F': (6, 16), 'G': (2, 42), 'H': (36, 30),
    'I': (14, 26), 'J': (11, 44), 'K': (334, 22), 'L': (30, 44),
}


def hsl(h, l, s, a=255):
    r, g, b = colorsys.hls_to_rgb((h % 360) / 360.0, l, s / 100.0)
    return (int(r * 255), int(g * 255), int(b * 255), a)


def palette(letter):
    h, s = GAME_SETS[letter]
    return {
        'base': hsl(h, 0.08, s),
        'light': hsl(h + 8, 0.55, s),
        'dark': hsl(h, 0.05, s),
        'crack': hsl(h, 0.05, s, 110),
        'crackLite': hsl(h + 10, 0.5, s, 60),
        'pebbleLite': hsl(h + 12, 0.62, s, 95),
    }


def mottle(P, strength, octave):
    """soft light/dark blotches: coarse gaussian noise upscaled with
    bilinear filtering, split at mid into light and dark overlays"""
    noise = Image.effect_noise((octave, octave), 64).resize((TILE, TILE), Image.BILINEAR)
    px = noise.load()
    lo = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
    hi = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
    lp, hp = lo.load(), hi.load()
    for y in range(TILE):
        for x in range(TILE):
            v = px[x, y]
            if v > 130:
                a = min(255, int((v - 130) * strength))
                hp[x, y] = (*P['light'][:3], a)
            elif v < 126:
                a = min(255, int((126 - v) * strength * 1.25))
                lp[x, y] = (*P['dark'][:3], a)
    return lo, hi


def speck_field(d, rng, n, size_lo, size_hi, color, a_lo, a_hi, region=None):
    """fine irregular specks; region = (cx, cy, spread) gaussian cluster"""
    for _ in range(n):
        if region:
            cx, cy, spread = region
            x = rng.gauss(cx, spread)
            y = rng.gauss(cy, spread)
        else:
            x = rng.uniform(0, TILE)
            y = rng.uniform(0, TILE)
        w = rng.uniform(size_lo, size_hi)
        h = w * rng.uniform(0.5, 1.3)
        d.rectangle([x, y, x + w, y + h], fill=(*color[:3], rng.randint(a_lo, a_hi)))


# ---- PHOTO CROPS (the revolve model): tiles are CUT from the reference
# photo and displayed ~1:1 (cells render at <= ~84 device px from a 96px
# source, so no upscaling ever happens). revolve ships 39 board textures
# per level (empty 7 + horiz 6 + vert 6 + cross 5 + mod 15) -> x12 sets =
# 468 unique cuts. Each game set cuts from ITS OWN zone of the photo (the
# sets differ in actual texture content, not just shade), and the source
# is downscaled 50% first so every tile packs twice the terrain detail.
SRC = os.path.join(os.path.dirname(__file__), 'assets', 'mars_wide.jpg')
CROP = 224  # >= every on-screen tile size (device px) so render always DOWNSCALES
TILES_PER_SET = 39
WORK_W = 1920  # the 4K photo at 50% -> features pack 2x denser per tile
BASE_H = 20    # the source photo's rust family (hue anchor for tinting)


def tint(crop, letter):
    """shift the crop's palette toward the game set (hue rotation + sat
    scale) WITHOUT touching luminance structure — the photo detail stays
    100% intact, only the temperature changes per game"""
    h, sat = GAME_SETS[letter]
    hsv = crop.convert('HSV')
    px = hsv.load()
    dh = int(round(((h - BASE_H) % 360) / 360 * 255))
    sf = sat / 48.0
    for y in range(crop.height):
        for x in range(crop.width):
            H_, S_, V_ = px[x, y]
            px[x, y] = ((H_ + dh) & 255, max(0, min(255, int(S_ * sf))), V_)
    return hsv.convert('RGB')


def stats(win_gray):
    hist = win_gray.histogram()
    total = sum(hist)
    mean = sum(i * c for i, c in enumerate(hist)) / total
    var = sum(((i - mean) ** 2) * c for i, c in enumerate(hist)) / total
    return mean, var ** 0.5


def set_crops(img_gray, img_rgb, zone):
    """TILES_PER_SET crops from one zone: candidates on a 32px grid,
    picked for spread across brightness/variance with a minimum distance,
    so a set's tiles are clearly distinct from each other"""
    zx, zy, zw, zh = zone
    cands = []
    for y in range(zy, zy + zh - CROP, 32):
        for x in range(zx, zx + zw - CROP, 32):
            mean, sd = stats(img_gray.crop((x, y, x + CROP, y + CROP)))
            cands.append((mean, sd, x, y))
    picked = []
    keys = [max(cands, key=lambda c: c[1]), min(cands, key=lambda c: c[0]),
            max(cands, key=lambda c: c[0])]
    for k in keys:
        if k not in picked:
            picked.append(k)
    rest = [c for c in cands if c not in picked]
    rest.sort(key=lambda c: abs(c[0] - 115) + c[1] * 0.5)
    for c in rest:
        if len(picked) >= TILES_PER_SET:
            break
        if all(abs(c[2] - q[2]) >= 128 or abs(c[3] - q[3]) >= 128 for q in picked):
            picked.append(c)
    for c in rest:
        if len(picked) >= TILES_PER_SET:
            break
        if c not in picked:
            picked.append(c)
    return [img_rgb.crop((x, y, x + CROP, y + CROP)) for _m, _sd, x, y in picked[:TILES_PER_SET]]




# structural variants: rippled / pebbly / dark-crust / gravel / cracked / wrinkled
KINDS = [0, 1, 2, 3, 4, 5]


def main():
    os.makedirs(OUT, exist_ok=True)
    img = Image.open(SRC).convert('RGB')
    img = img.resize((WORK_W, int(img.height * WORK_W / img.width)), Image.LANCZOS)
    gray = img.convert('L')
    W, H = img.size
    print(f'source: {img.size}, {TILES_PER_SET} tiles x 12 sets')
    letters = list(GAME_SETS)
    for zi, letter in enumerate(letters):
        # 4x3 grid of zones: each set cuts ITS OWN region of the photo
        zx = (zi % 4) * (W // 4)
        zy = ((zi // 4) % 3) * (H // 3)
        zone = (zx, zy, min(W // 4, W - zx), min(H // 3, H - zy))
        crops = set_crops(gray, img, zone)
        sheet = Image.new('RGB', (CROP * len(crops), CROP))
        for v, crop in enumerate(crops):
            sheet.paste(tint(crop, letter), (v * CROP, 0))
        path = os.path.join(OUT, f'ground-{letter}.png')
        sheet.save(path, optimize=True)
        print(f'{path}  {sheet.size[0]}x{sheet.size[1]}')


if __name__ == '__main__':
    main()

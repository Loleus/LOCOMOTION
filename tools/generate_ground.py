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


def bake_tile(P, rng, kind):
    img = Image.new('RGBA', (TILE, TILE), P['base'])

    # soft tone mottling (two octaves — the photos' broad uneven tone)
    for octave, strength in ((5, 0.20), (11, 0.12)):
        lo, hi = mottle(P, strength, octave)
        img.alpha_composite(hi)
        img.alpha_composite(lo)

    layer = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)

    # FINE GRAIN — sub-pixel specks: after the 96 -> 24 minification this
    # reads as continuous photo texture, not squares
    speck_field(d, rng, 3600, 0.4, 1.1, P['light'], 26, 64)
    speck_field(d, rng, 2600, 0.4, 1.2, P['dark'], 30, 70)

    ox = int(SUN[0] * 3)
    oy = int(SUN[1] * 3)

    if kind == 2:
        # DARK ROUGHNESS — a dense cluster of dark coarse specks (photo 1's
        # rough dark patches)
        cx, cy = rng.uniform(24, 72), rng.uniform(24, 72)
        speck_field(d, rng, 900, 0.8, 2.4, P['dark'], 60, 130, (cx, cy, 16))
        speck_field(d, rng, 220, 0.5, 1.3, P['light'], 30, 60, (cx, cy, 20))
    elif kind == 3:
        # BRIGHT GRAVEL — two concentrated clusters of bright pebble specks
        # (photo 2's gravel patches)
        for _ in range(2):
            cx, cy = rng.uniform(20, 76), rng.uniform(20, 76)
            speck_field(d, rng, 320, 0.7, 2.0, P['pebbleLite'], 70, 130, (cx, cy, 11))
            speck_field(d, rng, 150, 0.5, 1.2, P['dark'], 40, 80, (cx, cy, 13))
    elif kind == 4:
        # CRACKED — 3-4 micro-cracks with a thin sun-lit companion
        for _ in range(rng.randint(3, 4)):
            x, y = rng.uniform(10, TILE - 10), rng.uniform(10, TILE - 10)
            ang = rng.uniform(0, 6.28)
            pts = [(x, y)]
            for _ in range(rng.randint(3, 6)):
                ang += rng.uniform(-0.55, 0.55)
                x += math.cos(ang) * rng.uniform(6, 14)
                y += math.sin(ang) * rng.uniform(6, 14)
                pts.append((x, y))
            d.line(pts, fill=P['crack'], width=rng.randint(1, 2))
            d.line([(px_ + ox, py_ + oy) for px_, py_ in pts], fill=P['crackLite'], width=1)
    elif kind in (1, 5):
        # PEBBLES — small, irregular, dark base + lit NW core (photo 2)
        for _ in range(rng.randint(5, 9)):
            x = rng.uniform(5, TILE - 5)
            y = rng.uniform(5, TILE - 5)
            r = rng.uniform(1.4, 3.8)
            d.ellipse([x - r, y - r, x + r, y + r], fill=(*P['dark'][:3], 105))
            d.ellipse([x - r * 0.72 + ox * 0.4, y - r * 0.72 + oy * 0.4,
                       x + r * 0.72 + ox * 0.4, y + r * 0.72 + oy * 0.4],
                      fill=(*P['pebbleLite'][:3], rng.randint(60, 100)))
    # kind 0 stays smooth soil: mottling + grain only

    if kind == 5:
        # mixed: one crack on top of the pebbly tile
        x, y = rng.uniform(12, TILE - 12), rng.uniform(12, TILE - 12)
        ang = rng.uniform(0, 6.28)
        pts = [(x, y)]
        for _ in range(4):
            ang += rng.uniform(-0.5, 0.5)
            x += math.cos(ang) * rng.uniform(6, 12)
            y += math.sin(ang) * rng.uniform(6, 12)
            pts.append((x, y))
        d.line(pts, fill=P['crack'], width=1)

    img.alpha_composite(layer)
    return img


# structural variants: smooth / pebbly / dark-rough / gravel / cracked / mixed
KINDS = [0, 1, 2, 3, 4, 5]


def main():
    os.makedirs(OUT, exist_ok=True)
    for letter in GAME_SETS:
        P = palette(letter)
        sheet = Image.new('RGBA', (TILE * VARIANTS, TILE))
        for v in range(VARIANTS):
            rng = random.Random(f'{letter}-ground-v2-{v}-mars')
            tile = bake_tile(P, rng, KINDS[v])
            sheet.paste(tile, (v * TILE, 0))
        path = os.path.join(OUT, f'ground-{letter}.png')
        sheet.convert('RGB').save(path, optimize=True)
        print(f'{path}  {sheet.size[0]}x{sheet.size[1]}')


if __name__ == '__main__':
    main()

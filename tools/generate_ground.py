#!/usr/bin/env python3
"""GROUND TILE GENERATOR — the revolve asset model.

Bakes the ground tile sheets the game renders with: per game set (A..L,
the same hue/sat family as render.ts GAME_SETS) six 96x96 regolith tiles
are generated and saved as one 576x96 sheet (game/public/gfx/ground-X.png).
The sheets are COMMITTED to the repo; the game just blits them (each sheet
tile minified 96 -> 24 board px, which is what turns fine grain into
photographic sharpness, exactly like revolve's 144px photo stones shown
at 64px).

Everything on a tile is texture the Mars reference photos actually show:
soft tone mottling, dense sharp grain, micro-cracks with a sun-lit
companion edge, a few irregular pebbles, a slightly darker tile rim.
No strokes, no rings, no invented shapes.

Run:  python3 tools/generate_ground.py
"""
import colorsys
import os
import random
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'game', 'public', 'gfx')
TILE = 96
VARIANTS = 6
SUN = (-0.66, -0.75)  # NW, same as the renderer

# mirrors render.ts GAME_SETS (hue, sat) — anchor family sampled from the
# user's Mars reference photos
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
        'light': hsl(h + 8, 0.60, s),
        'dark': hsl(h, 0.06, s),
        'crack': hsl(h, 0.05, s, 150),
        'crackLite': hsl(h + 10, 0.55, s, 95),
        'pebbleLite': hsl(h + 12, 0.55, s, 110),
        'edge': hsl(h, 0.04, s, 80),
    }


def mottle_overlay(size, light, dark, strength):
    """soft light/dark blotches: a coarse gaussian-noise field upscaled
    with bilinear filtering, split at mid — light patches and dark patches"""
    noise = Image.effect_noise((size, size), 64).resize((TILE, TILE), Image.BILINEAR)
    px = noise.load()
    lo = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
    hi = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
    lp, hp = lo.load(), hi.load()
    for y in range(TILE):
        for x in range(TILE):
            v = px[x, y]
            if v > 132:
                a = min(255, int((v - 132) * strength))
                hp[x, y] = (*light[:3], a)
            elif v < 124:
                a = min(255, int((124 - v) * strength * 1.3))
                lp[x, y] = (*dark[:3], a)
    return lo, hi


def bake_tile(P, rng):
    img = Image.new('RGBA', (TILE, TILE), P['base'])

    # soft tone mottling (two octaves: broad + medium)
    for size, strength in ((5, 0.16), (11, 0.10)):
        lo, hi = mottle_overlay(size, P['light'], P['dark'], strength)
        img.alpha_composite(hi)
        img.alpha_composite(lo)

    # DENSE SHARP GRAIN — the photos are dominated by regolith speckle
    grain = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grain)
    for _ in range(2400):
        x = rng.randrange(TILE)
        y = rng.randrange(TILE)
        w = rng.uniform(0.8, 3.0)
        h = w * rng.uniform(0.5, 1.4)
        c = P['light'] if rng.random() > 0.5 else P['dark']
        a = rng.randint(55, 120)
        gd.rectangle([x, y, x + w, y + h], fill=(*c[:3], a))
    img.alpha_composite(grain)

    # MICRO-CRACKS: short random walks, dark groove + thin sun-lit companion
    cracks = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
    cd = ImageDraw.Draw(cracks)
    ox = int(SUN[0] * 3)
    oy = int(SUN[1] * 3)
    for _ in range(rng.randint(2, 4)):
        x = rng.uniform(8, TILE - 8)
        y = rng.uniform(8, TILE - 8)
        ang = rng.uniform(0, 6.28)
        pts = [(x, y)]
        for _ in range(rng.randint(3, 6)):
            ang += rng.uniform(-0.55, 0.55)
            x += __import__('math').cos(ang) * rng.uniform(6, 14)
            y += __import__('math').sin(ang) * rng.uniform(6, 14)
            pts.append((x, y))
        cd.line(pts, fill=P['crack'], width=rng.randint(2, 4))
        cd.line([(px_ + ox, py_ + oy) for px_, py_ in pts], fill=P['crackLite'], width=1)
    img.alpha_composite(cracks)

    # IRREGULAR PEBBLES — small, flat, dark base + lit NW core
    peb = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
    pd = ImageDraw.Draw(peb)
    for _ in range(rng.randint(4, 8)):
        x = rng.uniform(5, TILE - 5)
        y = rng.uniform(5, TILE - 5)
        r = rng.uniform(2.2, 6.5)
        pd.ellipse([x - r, y - r, x + r, y + r], fill=(*P['dark'][:3], 130))
        pd.ellipse([x - r * 0.7 + ox * 0.4, y - r * 0.7 + oy * 0.4,
                    x + r * 0.7 + ox * 0.4, y + r * 0.7 + oy * 0.4],
                   fill=(*P['pebbleLite'][:3], rng.randint(70, 110)))
    img.alpha_composite(peb)

    # TILE RIM — slightly darker so tiles read as tiles (revolve's seams)
    rim = Image.new('RGBA', (TILE, TILE), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rim)
    rd.rectangle([0, 0, TILE - 1, TILE - 1], outline=P['edge'], width=2)
    img.alpha_composite(rim)

    return img


def main():
    os.makedirs(OUT, exist_ok=True)
    for letter in GAME_SETS:
        P = palette(letter)
        sheet = Image.new('RGBA', (TILE * VARIANTS, TILE))
        for v in range(VARIANTS):
            rng = random.Random(f'{letter}-ground-{v}-mars')
            tile = bake_tile(P, rng)
            sheet.paste(tile, (v * TILE, 0))
        path = os.path.join(OUT, f'ground-{letter}.png')
        sheet.convert('RGB').save(path, optimize=True)
        print(f'{path}  {sheet.size[0]}x{sheet.size[1]}')


if __name__ == '__main__':
    main()

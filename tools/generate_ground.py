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

    # kind flavour is HOMOGENEOUS and SUBTLE — every variant keeps the SAME
    # fine grain character (no coarse-vs-soap mixes); the renderer does the
    # macro variation by assigning whole REGIONS a kind (revolve model)
    if kind == 1:
        # PEBBLY: evenly sparse small pebbles
        for _ in range(rng.randint(9, 14)):
            x = rng.uniform(5, TILE - 5)
            y = rng.uniform(5, TILE - 5)
            r = rng.uniform(1.4, 3.6)
            d.ellipse([x - r, y - r, x + r, y + r], fill=(*P['dark'][:3], 90))
            d.ellipse([x - r * 0.72 + ox * 0.4, y - r * 0.72 + oy * 0.4,
                       x + r * 0.72 + ox * 0.4, y + r * 0.72 + oy * 0.4],
                      fill=(*P['pebbleLite'][:3], rng.randint(45, 80)))
    elif kind == 2:
        # DARK CRUST: a subtle step darker, same grain
        d.rectangle([0, 0, TILE, TILE], fill=(*P['dark'][:3], 72))
    elif kind == 3:
        # GRAVEL FIELD: slightly brighter fine specks — same size class as
        # the base grain, never a coarser second texture
        speck_field(d, rng, 1150, 0.4, 1.0, P['pebbleLite'], 44, 88)
    elif kind == 4:
        # CRACKED: 3-4 micro-cracks with a thin sun-lit companion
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
    elif kind == 5:
        # WRINKLED: several short curved ridge chains — dark dash + lit
        # companion per dash, gently changing direction; never a long beam
        for _ in range(rng.randint(6, 9)):
            x, y = rng.uniform(8, TILE - 8), rng.uniform(8, TILE - 8)
            ang = rng.uniform(0, math.pi * 2)
            for _ in range(rng.randint(3, 6)):
                ang += rng.uniform(-0.4, 0.4)
                x += math.cos(ang) * rng.uniform(3, 7)
                y += math.sin(ang) * rng.uniform(3, 7)
                w = rng.uniform(0.8, 1.8)
                d.rectangle([x, y, x + w, y + w], fill=(*P['dark'][:3], rng.randint(40, 75)))
                d.rectangle([x + ox * 0.7, y + oy * 0.7,
                             x + ox * 0.7 + w * 0.8, y + oy * 0.7 + w * 0.8],
                            fill=(*P['light'][:3], rng.randint(28, 55)))
    # kind 0 = RIPPLED: broken dash-bands along one random axis (wind-formed
    # crust) — dashes are short, jittered and 30% missing, so they read as
    # ripple texture, never as beams
    ang0 = rng.uniform(0, math.pi)
    dx0, dy0 = math.cos(ang0), math.sin(ang0)
    for ui in range(-10, 11):
        u = ui * 9
        bright = ui % 2 == 0
        for seg in range(10):
            if rng.random() < 0.3:
                continue
            a = -48 + seg * 10 + rng.uniform(-3, 3)
            ju = u + rng.uniform(-1.8, 1.8)
            cx_ = 48 + dx0 * a - dy0 * ju
            cy_ = 48 + dy0 * a + dx0 * ju
            if not (0 <= cx_ < TILE and 0 <= cy_ < TILE):
                continue
            w = rng.uniform(0.5, 1.1)
            c = P['light'] if bright else P['dark']
            al = rng.randint(26, 52) if bright else rng.randint(26, 54)
            d.rectangle([cx_, cy_, cx_ + w, cy_ + w], fill=(*c[:3], al))

    img.alpha_composite(layer)
    return img


# structural variants: rippled / pebbly / dark-crust / gravel / cracked / wrinkled
KINDS = [0, 1, 2, 3, 4, 5]


def main():
    os.makedirs(OUT, exist_ok=True)
    for letter in GAME_SETS:
        P = palette(letter)
        sheet = Image.new('RGBA', (TILE * VARIANTS, TILE))
        for v in range(VARIANTS):
            rng = random.Random(f'{letter}-ground-v6-{v}-mars')
            tile = bake_tile(P, rng, KINDS[v])
            sheet.paste(tile, (v * TILE, 0))
        path = os.path.join(OUT, f'ground-{letter}.png')
        sheet.convert('RGB').save(path, optimize=True)
        print(f'{path}  {sheet.size[0]}x{sheet.size[1]}')


if __name__ == '__main__':
    main()

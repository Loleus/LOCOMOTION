#!/usr/bin/env python3
"""GROUND TILE GENERATOR — ONE SEAMLESS tile per game set (A..L).

Bakes 12 seamless square textures (game/public/gfx/ground-<L>.jpg), one
per game set, REPEATED across the whole board — the asset model the user
set: "jeden seamless kafelek powtarzany, na sekcję — 12 seamless kafelków
i nic poza tym". No variants, no mosaics, no atlases.

Each tile is ONE contiguous photo crop (SEAM x SEAM) from the Mars
reference photo (sector core + deterministic jitter per set), tinted
toward the set's hue family, then made SEAMLESS by edge-ring mirror
blending: every edge ramps over a thin band toward the axis-flipped copy
(mirror content equals the opposite edge's pixels on the seam line), so
opposite edges converge and the texture tiles without a seam. The centre
keeps 100% photo detail; the blend ring sits on the cell border where
repetition is least visible.

Run:  python3 tools/generate_ground.py
"""
import colorsys
import math
import os
import random
from PIL import Image, ImageChops, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'game', 'public', 'gfx')
SRC = os.path.join(os.path.dirname(__file__), 'assets', 'mars_wide.jpg')
SEAM = 320   # seamless tile source size (shown at 24 board px: fine grain)
WORK_W = 3840  # cap only; the photo is 1920 wide and is never upscaled
BASE_H = 20    # the source photo's rust family (hue anchor for tinting)

# mirrors render.ts GAME_SETS (hue, sat) — anchor family from the reference photos
GAME_SETS = {
    'A': (12, 44), 'B': (22, 42), 'C': (28, 38), 'D': (352, 24),
    'E': (18, 50), 'F': (6, 16), 'G': (2, 42), 'H': (36, 30),
    'I': (14, 26), 'J': (11, 44), 'K': (334, 22), 'L': (30, 44),
}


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


def smoothstep(t):
    return t * t * (3 - 2 * t)


def blend_axis(tile, vertical, E):
    """converge BOTH opposite edges to their SHARED mean tone over a thin
    band (E px, ~6% of the tile): at the border pixel both edges hold the
    exact same colour (t=0 -> target), so the tile repeated meets itself
    with a C0 seam; inside the band the natural photo detail returns over
    a smoothstep ramp. The streak ring sits ON the cell border where the
    eye cannot track it at 24px display; the tile centre stays untouched.
    Applied per axis (horizontal, then vertical)."""
    S = tile.size[0]
    px = tile.load()

    def strip_mean(x0, x1, y0, y1):
        n = rs = gs = bs = 0
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, b = px[x, y]
                rs += r; gs += g; bs += b; n += 1
        return (rs / n, gs / n, bs / n)

    if vertical:
        m1 = strip_mean(0, S, 0, 4)
        m2 = strip_mean(0, S, S - 4, S)
        target = tuple((m1[k] + m2[k]) / 2 for k in range(3))
        for i in range(E):
            t = smoothstep(i / E)
            mix = 1 - t
            for y in (i, S - 1 - i):
                for x in range(S):
                    r, g, b = px[x, y]
                    px[x, y] = (int(target[0] * mix + r * t),
                                int(target[1] * mix + g * t),
                                int(target[2] * mix + b * t))
    else:
        m1 = strip_mean(0, 4, 0, S)
        m2 = strip_mean(S - 4, S, 0, S)
        target = tuple((m1[k] + m2[k]) / 2 for k in range(3))
        for i in range(E):
            t = smoothstep(i / E)
            mix = 1 - t
            for x in (i, S - 1 - i):
                for y in range(S):
                    r, g, b = px[x, y]
                    px[x, y] = (int(target[0] * mix + r * t),
                                int(target[1] * mix + g * t),
                                int(target[2] * mix + b * t))
    return tile


def make_seamless(tile):
    """edge-band convergence: horizontal axis first, then vertical on the
    result — both opposite edges of each axis converge to their shared
    mean, so ONE tile repeats with invisible seams (C0 at the border
    pixel, symmetric ramp inside)."""
    E = 20
    return blend_axis(blend_axis(tile, False, E), True, E)


def main():
    os.makedirs(OUT, exist_ok=True)
    img = Image.open(SRC).convert('RGB')
    if img.width > WORK_W:  # never upscale the source, only cap it
        img = img.resize((WORK_W, int(img.height * WORK_W / img.width)), Image.LANCZOS)
    W, H = img.size
    print(f'source: {img.size}, 1 seamless tile x 12 sets')
    letters = list(GAME_SETS)
    for zi, letter in enumerate(letters):
        # each set cuts a DIFFERENT photo window: its sector core
        # (+ deterministic jitter), clamped inside the photo
        cx = W / 4 * (zi % 4) + W / 8
        cy = H / 3 * (zi // 4) + H / 6
        rng = random.Random(f'seam-{letter}')
        bx = int(min(max(cx - SEAM / 2 + rng.uniform(-70, 70), 0), W - SEAM))
        by = int(min(max(cy - SEAM / 2 + rng.uniform(-40, 40), 0), H - SEAM))
        crop = img.crop((bx, by, bx + SEAM, by + SEAM))
        tile = make_seamless(tint(crop, letter))
        path = os.path.join(OUT, f'ground-{letter}.jpg')
        tile.save(path, quality=90)
        print(f'{letter}: window ({bx},{by}) {SEAM}x{SEAM} -> ground-{letter}.jpg')


if __name__ == '__main__':
    main()

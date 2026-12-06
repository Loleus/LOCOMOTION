#!/usr/bin/env python3
"""GROUND TILE GENERATOR — ONE SEAMLESS tile per game set (A..L).

Bakes 12 seamless square textures (game/public/gfx/ground-<L>.jpg), one
per game set, REPEATED across the whole board — the asset model the user
set: "jeden seamless kafelek powtarzany, na sekcję — 12 seamless kafelków
i nic poza tym". No variants, no mosaics, no atlases.

Each tile is ONE contiguous photo crop (SEAM x SEAM) from the Mars
reference photo (sector core + deterministic jitter per set), tinted
toward the set's hue family, then made SEAMLESS by the offset trick: the
image is rolled half-width/half-height (the four borders become a centred
cross) and the cross is feathered toward mirrored copies — mirror content
equals the seam pixels ON the seam line, so the blend is continuous and
the texture tiles with no visible seam.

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
F = 56       # half-width of the feather band around the seam cross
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


def cross_mask(S):
    """mask with 0 ON the centred cross lines, cosine-ramping to 255 at
    distance F: mask 0 selects the mirrored copy (which matches the seam
    pixels on the line), 255 keeps the rolled photo"""
    m = Image.new('L', (S, S), 255)
    d = ImageDraw.Draw(m)
    for i in range(F):
        a = int(255 * smoothstep(i / F))
        v = S // 2 - i
        w = S // 2 + i
        d.line([(v, 0), (v, S)], fill=a)   # vertical band
        d.line([(0, v), (S, v)], fill=a)   # horizontal band
        d.line([(w, 0), (w, S)], fill=a)
        d.line([(0, w), (S, w)], fill=a)
    return m


def make_seamless(tile):
    """offset trick: roll half/half so the borders become a centred cross,
    then feather the cross toward per-axis mirrored copies (mirror matches
    the seam line exactly, so the blend is continuous)"""
    S = tile.size[0]
    off = ImageChops.offset(tile, S // 2, S // 2)
    m = cross_mask(S)
    blend_v = Image.composite(off, off.transpose(Image.FLIP_LEFT_RIGHT), m)
    return Image.composite(blend_v, blend_v.transpose(Image.FLIP_TOP_BOTTOM), m)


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

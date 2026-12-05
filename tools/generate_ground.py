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


# ---- PHOTO TILES (one file per tile — no atlas): 8 tiles per game set,
# cut as a 4x2 grid from ONE CONTIGUOUS 640x320 block of the photo, so the
# terrain physically continues across grid-adjacent tiles. CROP=160 ~= a
# tile's on-screen device size (24 board px x scale x dpr<=2), i.e. the
# texture appears at its NATURAL size — features neither shrunk nor
# magnified. Each tile's edges are feathered toward their own edge tone
# (cosine ramp, FEATHER px) so ANY two tiles of a set meet without a hard
# seam; each set cuts a DIFFERENT block (sector core + jitter) and carries
# its own tint, so sets differ strongly from one another.
SRC = os.path.join(os.path.dirname(__file__), 'assets', 'mars_wide.jpg')
CROP = 160   # ~= on-screen tile size: natural texture scale, mild downscale max
COLS, ROWS = 4, 2
TILES_PER_SET = COLS * ROWS  # 8
FEATHER = 16
WORK_W = 3840  # cap only; the photo is 1920 wide and is never upscaled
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


def cut_block(img_rgb, bx, by):
    """8 tiles = a 4x2 grid of CROPpx windows from one contiguous block —
    grid-adjacent tiles share continuous terrain (physical seamlessness)."""
    return [img_rgb.crop((bx + gx * CROP, by + gy * CROP,
                          bx + (gx + 1) * CROP, by + (gy + 1) * CROP))
            for gy in range(ROWS) for gx in range(COLS)]


def feather_tile(tile):
    """cosine-feather each edge toward the edge's own mean tone: any two
    tiles of the set meet without a hard seam (a smooth tone ramp, no
    texture discontinuity), while the interior keeps full photo detail."""
    W = H = CROP
    px = tile.load()
    # per-edge mean colour from the outer 4 rows/cols
    def mean_row(y0, y1, x0=0, x1=W):
        n = rs = gs = bs = 0
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, b = px[x, y]
                rs += r; gs += g; bs += b; n += 1
        return (rs / n, gs / n, bs / n)
    top = mean_row(0, 4)
    bot = mean_row(H - 4, H)
    lef = mean_row(0, H, 0, 4)
    rig = mean_row(0, H, W - 4, W)
    for y in range(H):
        for x in range(W):
            d = min(x, y, W - 1 - x, H - 1 - y)
            if d >= FEATHER:
                continue
            t = d / FEATHER
            w = (1 - math.cos(t * math.pi)) / 2  # 0 at edge -> 1 inside
            r, g, b = px[x, y]
            if y <= x and y <= H - 1 - x:      m = top
            elif H - 1 - y <= x and H - 1 - y <= W - 1 - x: m = bot
            elif x <= W - 1 - x:               m = lef
            else:                              m = rig
            px[x, y] = (int(m[0] + (r - m[0]) * w),
                        int(m[1] + (g - m[1]) * w),
                        int(m[2] + (b - m[2]) * w))
    return tile


# structural variants: rippled / pebbly / dark-crust / gravel / cracked / wrinkled
KINDS = [0, 1, 2, 3, 4, 5]


def main():
    os.makedirs(OUT, exist_ok=True)
    img = Image.open(SRC).convert('RGB')
    if img.width > WORK_W:  # never upscale the source, only cap it
        img = img.resize((WORK_W, int(img.height * WORK_W / img.width)), Image.LANCZOS)
    W, H = img.size
    print(f'source: {img.size}, {TILES_PER_SET} tiles x 12 sets, per-tile files')
    letters = list(GAME_SETS)
    import random
    import math
    bw, bh = COLS * CROP, ROWS * CROP  # 640x320 contiguous block
    for zi, letter in enumerate(letters):
        # each set cuts a DIFFERENT contiguous block: its 4x3 sector core
        # (+ deterministic jitter), clamped inside the photo
        cx = W / 4 * (zi % 4) + W / 8
        cy = H / 3 * (zi // 4) + H / 6
        rng = random.Random(f'block-{letter}')
        bx = int(min(max(cx - bw / 2 + rng.uniform(-70, 70), 0), W - bw))
        by = int(min(max(cy - bh / 2 + rng.uniform(-40, 40), 0), H - bh))
        crops = cut_block(img, bx, by)
        for v, crop in enumerate(crops):
            tile = feather_tile(tint(crop, letter))
            path = os.path.join(OUT, f'ground-{letter}{v}.jpg')
            tile.save(path, quality=90)
        print(f'{letter}: block ({bx},{by}) 8 tiles ground-{letter}0..7.jpg')


if __name__ == '__main__':
    main()

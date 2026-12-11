#!/usr/bin/env python3
"""extract_tiles.py — EXACT tile art + colors + board renders from the ORIGINAL C64
graphics pipeline (roadmap step 3).

Proven model (verified 80/80 cells on clean emulated captures of ALL 12 games):
- The game screen is a STANDARD HIRES BITMAP at $2000-$3FFF (VIC bank 0).
- Board = 8 tile rows x 10 tile cols, each tile 3x3 chars (24x24 px); tile (r,c) at
  charrow 3r, charcol 3c -> board fills charrows 0-23, charcols 0-29 (240x192 px).
  Bottom charrow 24 = status line. Right side (charcols 30-39) = decoration panel.
- $7844/$7856 copies the level's chunk (BRETT) into buffer $78E5 (src stride 10,
  dst stride 13; cols 10-12 = decoration tile IDs $34-$4C).
- $7403 fills 4 static pointer tables (stride $18 = one 24-byte tile strip):
    $CDAD/$CE15 = pointer lo/hi into the SCREEN bitmap (dest per slot, slot=13r+c);
                  the same table with hi+$20 points into the TILE ATLAS = the loaded
                  SHAPESn bitmap at $4000-$5FFF (src per tile ID; rows at +$140).
    $CE7D/$CEE5 = second pointer pair (station glyph/color remap).
- $6982 calls $7465 per slot: copies 3 rows x 24 bytes from the atlas into the
  screen bitmap -> EXACT original art. $6998 pre-fills $4000-$4297 with $FF
  (solid-block glyphs for empty cells).
- Screen RAM $0400-$07E7 holds the per-cell hires color pair: lo nybble = color of
  set pixels, hi nybble = color of clear pixels.
- SHAPESn per game pair: 1=A/B, 2=C/D, 3=E/F, 4=G/H, 5=I/J, 6=K/L. The game keeps
  the current charset id in $7CC9[X=2*Brett] / $6FA6 (checked at $6975).
- The DATA depack (chunks + params -> $7B00) happens at DISK-LOAD time via $CFA0
  ($FFD5 + $B500 MPIC), NOT in the level-start path.

Outputs (tools/visuals/):
  tiles_<n>.png      tile sheet per charset, including both states of every switch
  tiles.json         per-tile 3x3 glyph rows + representative fg/bg colors
  board_<G><b>.png   all 36 board bitmaps with each cell's exact screen color RAM
  switch_<G><b>.png  transparent alternate-state overlays with the same local colors
"""
import json
import os
import sys

sys.path.insert(0, '/home/user/LOCOMOTION/tools')
from emu6502 import CPU

ROOT = '/home/user/LOCOMOTION'
OUTDIR = ROOT + '/tools/visuals'
DEP = ROOT + '/tools/deparsed'
GAME = ROOT + '/tools/unpacked_game.bin'

PAL = [(0, 0, 0), (255, 255, 255), (136, 57, 50), (115, 228, 238), (191, 87, 191),
       (101, 205, 101), (87, 89, 228), (226, 226, 86), (221, 136, 49), (142, 89, 46),
       (237, 123, 98), (91, 91, 91), (170, 170, 170), (173, 255, 173), (117, 221, 255),
       (226, 226, 226)]


def shapes_n(gi):
    return 1 + gi // 2


def clean_capture(gi, brett):
    """Level-start rebuild for game gi, Brett b: inject its DEPACKED DATA
    (chunks+params) and the correct SHAPESn charset, patch the charset tables
    and the loader Brett index ($695E = operand of LDX #$00 before $7844),
    run the $6909 game path, stop at $6997 (RTS of the board builder $6982)."""
    L = chr(ord('A') + gi)
    n = shapes_n(gi)
    mem = bytearray(open(GAME, 'rb').read())
    img = open('%s/LOCOMOTION_DATA%s.bin' % (DEP, L), 'rb').read()
    shp = open('%s/SHAPES%d_____MPIC.bin' % (DEP, n), 'rb').read()
    mem[0x7B00:0x7CFF] = img[0x7B00:0x7CFF]
    mem[0x4000:0x6000] = shp[0x4000:0x6000]
    mem[0x7CC9:0x7CD1] = bytes([n, 0, n, 0, n, 0x1A, 0x1A, 0x1A])
    mem[0x6FA6] = n + 0x30
    mem[0x7D00] = 0x60          # neutralize disk-load stub
    mem[0x20] = 1               # force GAME path
    mem[0x695E] = brett         # LDX #$00 -> LDX #brett (Brett 0/1/2)
    cpu = CPU(mem)
    cpu.mem[1] = 0x37
    cpu.SP = 0x80
    cpu.PC = 0x6909
    steps = 0
    while cpu.PC != 0x6997 and steps < 3_000_000:
        cpu.step()
        steps += 1
    assert cpu.PC == 0x6997, '%s%d: breakpoint missed (steps=%d)' % (L, brett, steps)
    return bytes(cpu.mem)


def screen_cell_colors(st, r, c):
    """The live C64 color RAM is per 8x8 character cell, not per tile ID.

    A tile's nine character pairs can differ between board locations. Reusing
    the first color tuple seen for a tile creates false 3x3 color seams.
    """
    cols = []
    for i in range(3):
        row = st[0x0400 + (3 * r + i) * 40 + 3 * c:0x0400 + (3 * r + i) * 40 + 3 * c + 3]
        cols.extend((v & 0x0F, v >> 4) for v in row)
    return tuple(cols)


def switch_partner(t):
    if 1 <= t <= 18:
        return t + 1 if t & 1 else t - 1
    if t in (25, 27):
        return t + 1
    if t in (26, 28):
        return t - 1
    return None


def render_tile(shp, src_of, t, cols):
    """24x24 RGB from atlas rows (3 strips of 24 bytes, stride $140)."""
    s = src_of(t)
    art = [shp[s + i * 0x140:s + i * 0x140 + 24] for i in range(3)]
    px24 = bytearray(24 * 24 * 3)
    for rowi in range(3):
        for cc in range(3):
            fg, bg = cols[rowi * 3 + cc]
            f = PAL[fg]
            b = PAL[bg]
            for sl in range(8):
                v = art[rowi][cc * 8 + sl]
                for bit in range(8):
                    x = cc * 8 + bit
                    y = rowi * 8 + sl
                    o = (y * 24 + x) * 3
                    if v & (0x80 >> bit):
                        px24[o:o + 3] = bytes(f)
                    else:
                        px24[o:o + 3] = bytes(b)
    return bytes(px24), art


def main():
    from PIL import Image
    os.makedirs(OUTDIR, exist_ok=True)

    captures = {}   # (gi, brett) -> memory
    for gi in range(12):
        for b in range(3):
            captures[(gi, b)] = clean_capture(gi, b)
    print('captured all 12 games x 3 Bretts')

    ref = captures[(0, 0)]
    def dest_of(slot): return ref[0xCDAD + slot] | ref[0xCE15 + slot] << 8
    def src_of(tile): return ref[0xCDAD + tile] | ((ref[0xCE15 + tile] + 0x20) & 0xFF) << 8

    # sanity: atlas tables identical across games (statically computed by $7403)
    for (gi, b) in captures:
        assert captures[(gi, b)][0xCDAD:0xCE7D] == ref[0xCDAD:0xCE7D], 'table mismatch game %d' % gi
    print('atlas pointer tables identical across games: OK')

    # ---- verify 80/80 per capture + collect per-charset tile colors ----
    pair_colors = {}   # charset n -> tile -> tuple of 9 (fg,bg)
    for (gi, b), st in sorted(captures.items()):
        L = chr(ord('A') + gi)
        n = shapes_n(gi)
        ok = 0
        for slot in range(80):
            r, c = divmod(slot, 13)
            t = st[0x78E5 + slot]
            base = dest_of(slot)
            cell = [st[base + i * 320:base + i * 320 + 24] for i in range(3)]
            s = src_of(t)
            atlas = [st[s + i * 0x140:s + i * 0x140 + 24] for i in range(3)]
            ok += int(all(bytes(cell[i]) == bytes(atlas[i]) for i in range(3)))
            pair_colors.setdefault(n, {}).setdefault(t, None)
            if pair_colors[n][t] is None:
                pair_colors[n][t] = screen_cell_colors(st, r, c)
        print('%s%d: atlas matches %d/80' % (L, b + 1, ok))

    # ---- source board grids keyed by the exact board identity ----
    # DATA indices 0/2 are swapped for games A and J. Other games use
    # direct order. Verify each named source grid against levels.json rather
    # than silently placing a board image at the wrong campaign label.
    frontend = {board['name']: board for board in json.load(open(ROOT + '/game/src/data/levels.json'))['boards']}
    boards = {}
    board_sources = {}
    for gi in range(12):
        L = chr(ord('A') + gi)
        img = open('%s/LOCOMOTION_DATA%s.bin' % (DEP, L), 'rb').read()
        for b in range(3):
            base = 0x7B00 + 0x50 * b
            grid = [[img[base + r * 10 + c] for c in range(10)] for r in range(8)]
            displayed_b = 4 - (b + 1) if L in ('A', 'J') else b + 1
            name = L + str(displayed_b)
            assert name in frontend and frontend[name]['tiles'] == grid, '%s DATA slot %d does not match %s runtime map' % (L, b + 1, name)
            boards[name] = grid
            board_sources[name] = (gi, b)
    assert len(boards) == 36, 'expected every campaign board exactly once'
    print('mapped all 36 C64 DATA grids; A/J Brett 1 and 3 correctly reversed')

    # Both states of every switch must exist in the atlas. The initial board
    # only contains one state, so the partner's glyph otherwise stays black.
    used = sorted({t for gb in boards.values() for row in gb for t in row} |
                  {t for cs in pair_colors.values() for t in cs} |
                  set(range(1, 19)) | set(range(0x19, 0x1D)) | set(range(0x1E, 0x22)))

    # ---- tile sheets + tiles.json per charset ----
    tiles_json = {}
    for n in range(1, 7):
        shp = open('%s/SHAPES%d_____MPIC.bin' % (DEP, n), 'rb').read()
        cols_n = pair_colors[n]
        sheet = Image.new('RGB', (10 * 24, ((max(used) // 10) + 1) * 24), (0, 0, 0))
        tj = {}
        for t in used:
            partner = switch_partner(t)
            cols = cols_n.get(t) or (cols_n.get(partner) if partner is not None else None) or tuple([(0x0C, 0x0D)] * 9)
            rgb, art = render_tile(shp, src_of, t, cols)
            img24 = Image.frombytes('RGB', (24, 24), rgb)
            sheet.paste(img24, ((t % 10) * 24, (t // 10) * 24))
            tj['%02X' % t] = {
                'art': [[[art[i][j * 8 + k] for k in range(8)] for j in range(3)] for i in range(3)],
                'colors': [[list(cols[i * 3 + j]) for j in range(3)] for i in range(3)],
            }
        sheet.save('%s/tiles_%d.png' % (OUTDIR, n))
        tiles_json['%d' % n] = tj
        print('tiles_%d.png: %d tiles' % (n, len(used)))

    with open('%s/tiles.json' % OUTDIR, 'w') as f:
        json.dump(tiles_json, f)

    # ---- 36 board renders ----
    for name, grid in sorted(boards.items()):
        gi, b = board_sources[name]
        L = name[0]
        n = shapes_n(gi)
        shp = open('%s/SHAPES%d_____MPIC.bin' % (DEP, n), 'rb').read()
        st = captures[(gi, b)]
        board_img = Image.new('RGB', (240, 192), (0, 0, 0))
        switch_img = Image.new('RGBA', (240, 192), (0, 0, 0, 0))
        for r in range(8):
            for c in range(10):
                t = grid[r][c]
                # Color RAM is position-specific. Drawing a cached color
                # tuple by tile ID invented 3x3 checker seams across the
                # board; capture the nine live pairs for this exact cell.
                cols = screen_cell_colors(st, r, c)
                rgb, _ = render_tile(shp, src_of, t, cols)
                pos = (c * 24, r * 24)
                board_img.paste(Image.frombytes('RGB', (24, 24), rgb), pos)
                partner = switch_partner(t)
                if partner is not None:
                    alternate, _ = render_tile(shp, src_of, partner, cols)
                    alt = Image.frombytes('RGB', (24, 24), alternate).convert('RGBA')
                    switch_img.alpha_composite(alt, pos)
        board_img.save('%s/board_%s.png' % (OUTDIR, name))
        switch_img.save('%s/switch_%s.png' % (OUTDIR, name))
    print('36 board renders and per-board color-correct switch overlays -> %s' % OUTDIR)


if __name__ == '__main__':
    main()

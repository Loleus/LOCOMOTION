#!/usr/bin/env python3
"""extract_tiles.py — EXACT tile art + colors + board renders from the ORIGINAL C64
graphics pipeline (roadmap step 3).

Proven model (verified 80/80 cells on clean emulated captures of ALL 12 games):
- The game screen is a MULTICOLOR BITMAP at $2000-$3FFF (D016=$D8, D018=$18).
- Board = 8 tile rows x 10 tile cols, each tile 3x3 character cells (24x24 px); tile
  (r,c) at charrow 3r, charcol 3c -> board fills charrows 0-23, charcols 0-29.
  Bottom charrow 24 = status line. Right side (charcols 30-39) = C64 decoration panel.
- $7844/$7856 copies the level's chunk (BRETT) into buffer $78E5 (src stride 10,
  dst stride 13; cols 10-12 = inherited decoration tile IDs $34-$4C). The right
  LOCOMOTION panel is carried from the initial SHAPES1 board; do not redraw it
  from each board's selected SHAPESn charset.
- $7403 fills 4 static pointer tables (stride $18 = one 24-byte tile strip):
    $CDAD/$CE15 = pointer lo/hi into the SCREEN bitmap (dest per slot, slot=13r+c);
                  the same table with hi+$20 points into the TILE ATLAS = the loaded
                  SHAPESn bitmap at $4000-$5FFF (src per tile ID; rows at +$140).
    $CE7D/$CEE5 = second pointer pair (station glyph/color remap).
- $6982 calls $7465 per slot: copies 3 rows x 24 bytes from the atlas into the
  screen bitmap -> EXACT original art. $6998 pre-fills $4000-$4297 with $FF
  (solid-block glyphs for empty cells).
- In multicolor bitmap mode, each 8x8 cell uses D021 + the two screen-RAM
  nibbles at $0400-$07E7 + its captured Color-RAM nibble at $D800-$DBE7.
- The charset is selected per Brett by the original $7CC9[X=2*Brett] value;
  $6975 compares that selector + $30 with the active SHAPES id at $6FA6. Do not
  infer SHAPESn from the game letter: several games use different sets per board.
- The DATA depack (chunks + params -> $7B00) happens at DISK-LOAD time via $CFA0
  ($FFD5 + $B500 MPIC), NOT in the level-start path.

Outputs (tools/visuals/):
  tiles_<n>.png      complete 80-cell multicolor tile sheet per charset
  tiles.json         per-tile 3x3 glyph rows + four C64 bitmap colors per cell
  board_<G><b>.png   320x200 fullscreen C64 raster (312x192 picture + black right/bottom border)
  switch_<G><b>.png  transparent alternate-state overlays with captured cell colors
  logo.png           original 80x200 vertical LOCOMOTION side panel
"""
import base64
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


def charset_for_board(gi, brett, data=None):
    """Return the original SHAPES selector stored per Brett in its DATA file."""
    if data is None:
        letter = chr(ord('A') + gi)
        data = open('%s/LOCOMOTION_DATA%s.bin' % (DEP, letter), 'rb').read()
    shape_id = data[0x7CC9 + 2 * brett]
    if not 1 <= shape_id <= 6:
        raise ValueError('game %s Brett %d has invalid SHAPES selector %d' % (chr(ord('A') + gi), brett + 1, shape_id))
    return shape_id


class CaptureCPU(CPU):
    """Minimal VIC/color-RAM write capture for the game's bitmap mode.

    The original sets D016=$D8 (multicolor bitmap). The generic 6502 harness
    intentionally ignores I/O, so preserve the color RAM and VIC registers the
    real board renderer writes while running the original board builder.
    """
    def __init__(self, mem):
        super().__init__(mem)
        self.color_ram = bytearray(0x400)
        self.vic = bytearray(0x40)

    def rd(self, address):
        address &= 0xFFFF
        if self.mem[1] & 4 and (self.mem[1] & 3) and 0xD800 <= address <= 0xDBFF:
            return self.color_ram[address - 0xD800]
        if self.mem[1] & 4 and (self.mem[1] & 3) and 0xD000 <= address <= 0xD03F:
            return self.vic[address - 0xD000]
        return super().rd(address)

    def wr(self, address, value):
        address &= 0xFFFF
        value &= 0xFF
        if self.mem[1] & 4 and (self.mem[1] & 3) and 0xD800 <= address <= 0xDBFF:
            self.color_ram[address - 0xD800] = value & 0x0F
            return
        if self.mem[1] & 4 and (self.mem[1] & 3) and 0xD000 <= address <= 0xD03F:
            self.vic[address - 0xD000] = value
            return
        super().wr(address, value)


def clean_capture(gi, brett):
    """Rebuild a board through the original selector and SHAPES-load path.

    Start with the game's resident SHAPES1, let $6975 compare the selected
    DATA[$7CC9 + 2*Brett] value against the live charset marker, and, on a
    mismatch, service the deferred load through $68A5/$7882/$CFA0.  This is
    important: loading SHAPESn also initializes the board's screen/Color-RAM
    palette.  Injecting an already-depacked SHAPESn and forcing $6FA6 to match
    skips that source path and produces incorrect ground/track colors.
    """
    L = chr(ord('A') + gi)
    mem = bytearray(open(GAME, 'rb').read())
    img = open('%s/LOCOMOTION_DATA%s.bin' % (DEP, L), 'rb').read()
    n = charset_for_board(gi, brett, img)
    initial_shapes = open('%s/SHAPES1_____MPIC.bin' % DEP, 'rb').read()
    mem[0x7B00:0x7D00] = img[0x7B00:0x7D00]
    mem[0x4000:0x6000] = initial_shapes[0x4000:0x6000]
    mem[0x7D00] = 0x60          # neutralize the DATA disk-load stub
    mem[0x20] = 1               # force GAME path
    mem[0x695E] = brett         # LDX #$00 -> LDX #brett (Brett 0/1/2)
    cpu = CaptureCPU(mem)
    cpu.mem[1] = 0x37
    cpu.SP = 0x80
    cpu.PC = 0x6909

    def kernal_rts():
        lo = cpu.pop()
        hi = cpu.pop()
        cpu.PC = (((hi << 8) | lo) + 1) & 0xFFFF

    def run_to_board(limit, load_shapes=False, stop_on_selector_mismatch=False):
        loaded = []
        shape_paths = {
            shape_id: '%s/SHAPES%d     MPIC.PRG' % (ROOT + '/asm', shape_id)
            for shape_id in range(1, 7)
        }
        for steps in range(limit):
            pc = cpu.PC
            if pc == 0x6997 or (stop_on_selector_mismatch and pc == 0x6971):
                return steps, loaded
            if pc in (0xFFBA, 0xFFBD, 0xFFC0, 0xFFC9, 0xFFCF, 0xFFD2):
                kernal_rts()
                continue
            if pc == 0xFFD5:
                if not load_shapes:
                    raise RuntimeError('%s%d: unexpected KERNAL LOAD before selector mismatch' % (L, brett + 1))
                shape_id = cpu.mem[0x78DB] - 0x30
                if shape_id != n:
                    raise RuntimeError('%s%d: source requested SHAPES%d, DATA selects SHAPES%d' % (L, brett + 1, shape_id, n))
                prg = open(shape_paths[shape_id], 'rb').read()
                load = prg[0] | (prg[1] << 8)
                payload = prg[2:]
                end = load + len(payload)
                cpu.mem[load:end] = payload
                cpu.mem[0xAE] = end & 0xFF
                cpu.mem[0xAF] = (end >> 8) & 0xFF
                cpu.A = 0                # KERNAL LOAD success
                cpu.C = 0
                loaded.append(shape_id)
                kernal_rts()
                continue
            cpu.step()
        raise RuntimeError('%s%d: source board redraw timed out at $%04X (loads=%s)' %
                           (L, brett + 1, cpu.PC, loaded))

    steps, loaded = run_to_board(500_000, stop_on_selector_mismatch=True)
    if cpu.PC != 0x6997:
        # $6971 returns to the game's wait/IRQ path after recording the
        # requested selector. Run the original deferred load/redraw service.
        if cpu.PC != 0x6971 or cpu.mem[0x78DB] != n + 0x30:
            raise RuntimeError('%s%d: selector path stopped at unexpected $%04X' % (L, brett + 1, cpu.PC))
        cpu.SP = 0xFF
        cpu.push(0x01)
        cpu.push(0xFF)
        cpu.PC = 0x68A5
        extra_steps, loaded = run_to_board(1_500_000, load_shapes=True)
        steps += extra_steps
        if loaded != [n]:
            raise RuntimeError('%s%d: expected one original SHAPES%d load, got %s' % (L, brett + 1, n, loaded))
    assert cpu.PC == 0x6997, '%s%d: breakpoint missed (steps=%d)' % (L, brett + 1, steps)
    # The initial resident set is already active for selector 1; every other
    # board must have gone through the original disk/depack selection above.
    if n == 1 and loaded:
        raise RuntimeError('%s%d: unexpected SHAPES load for selector 1' % (L, brett + 1))
    # Store captured I/O state in the returned snapshot for easy indexing.
    cpu.mem[0xD000:0xD040] = cpu.vic
    cpu.mem[0xD800:0xDC00] = cpu.color_ram
    return bytes(cpu.mem)


def screen_cell_colors(st, r, c):
    """The game's D016=$D8 enables multicolor bitmap mode.

    Each 8x8 character has four colors: shared D021 background, screen-RAM
    high nibble, screen-RAM low nibble, and its Color-RAM nibble. Preserve the
    exact four-color tuple for every character cell; it is not a hires bitmap
    with independent foreground/background pixels.
    """
    cols = []
    for i in range(3):
        screen = st[0x0400 + (3 * r + i) * 40 + 3 * c:0x0400 + (3 * r + i) * 40 + 3 * c + 3]
        color = st[0xD800 + (3 * r + i) * 40 + 3 * c:0xD800 + (3 * r + i) * 40 + 3 * c + 3]
        cols.extend((st[0xD021] & 0x0F, v >> 4, v & 0x0F, cv & 0x0F) for v, cv in zip(screen, color))
    return tuple(cols)


def switch_partner(t):
    if 1 <= t <= 18:
        return t + 1 if t & 1 else t - 1
    if t in (25, 27):
        return t + 1
    if t in (26, 28):
        return t - 1
    return None


def render_screen(st, include_border=False):
    """Decode the active C64 picture, optionally on its 320x200 screen.

    Only the 39x24 active bitmap cells (312x192 px) are visible game art.
    The original full-screen screenshots include an 8px black strip at right
    and bottom; hidden bitmap/screen RAM beneath those VIC border regions can
    contain unrelated colors, so preserve the real black border instead of
    decoding those off-screen cells.
    """
    from PIL import Image
    columns, rows = (40, 25) if include_border else (39, 24)
    image = Image.new('RGB', (columns * 8, rows * 8), (0, 0, 0))
    px = image.load()
    for cy in range(24):
        for cx in range(39):
            screen = st[0x0400 + cy * 40 + cx]
            color_ram = st[0xD800 + cy * 40 + cx] & 0x0F
            palette = [PAL[st[0xD021] & 0x0F], PAL[screen >> 4], PAL[screen & 0x0F], PAL[color_ram]]
            base = 0x2000 + cy * 320 + cx * 8
            for y in range(8):
                row = st[base + y]
                for pair in range(4):
                    color = palette[(row >> (6 - pair * 2)) & 0x03]
                    x = cx * 8 + pair * 2
                    px[x, cy * 8 + y] = color
                    px[x + 1, cy * 8 + y] = color
    return image


def rebuild_board_for_tile(st, slot, tile):
    """Run the original $6982 screen builder after changing one map tile.

    This reproduces not only the alternate glyph but also the tile-local
    SCREEN/COLOR RAM values which the C64 selects for that state. Reusing the
    initial state's palette is visually wrong for several brown sleepers.
    """
    cpu = CaptureCPU(bytearray(st))
    cpu.color_ram = bytearray(st[0xD800:0xDC00])
    cpu.vic = bytearray(st[0xD000:0xD040])
    cpu.mem[1] = 0x37
    cpu.mem[0x78E5 + slot] = tile
    cpu.SP = 0xFF
    cpu.push(0x01)
    cpu.push(0xFF)
    cpu.PC = 0x6982
    for _ in range(1_000_000):
        if cpu.PC == 0x0200:
            break
        cpu.step()
    else:
        raise RuntimeError('source board redraw $6982 did not return')
    cpu.mem[0xD000:0xD040] = cpu.vic
    cpu.mem[0xD800:0xDC00] = cpu.color_ram
    return bytes(cpu.mem)


def hidden_border_records(st):
    """Pack exact source RAM for VIC-clipped cells without displaying it.

    Each 12-byte record is x, y, screen RAM, Color RAM, then the eight
    bitmap bytes. These are retained as analysis/source data only; the game
    renderer uses opaque black in these bands.
    """
    records = bytearray()
    for cy in range(25):
        for cx in range(40):
            if cx != 39 and cy != 24:
                continue
            records.extend((cx, cy, st[0x0400 + cy * 40 + cx], st[0xD800 + cy * 40 + cx] & 0x0F))
            records.extend(st[0x2000 + cy * 320 + cx * 8:0x2000 + cy * 320 + cx * 8 + 8])
    assert len(records) == 64 * 12
    return bytes(records)


def render_bitmap_tile(st, tile_x, tile_y):
    """Render one 24x24 source-screen tile from its current RAM/color RAM."""
    from PIL import Image
    image = Image.new('RGB', (24, 24), (0, 0, 0))
    px = image.load()
    for band in range(3):
        for character in range(3):
            cx = tile_x * 3 + character
            cy = tile_y * 3 + band
            screen = st[0x0400 + cy * 40 + cx]
            color_ram = st[0xD800 + cy * 40 + cx] & 0x0F
            palette = [PAL[st[0xD021] & 0x0F], PAL[screen >> 4], PAL[screen & 0x0F], PAL[color_ram]]
            base = 0x2000 + cy * 320 + cx * 8
            for y in range(8):
                row = st[base + y]
                for pair in range(4):
                    color = palette[(row >> (6 - pair * 2)) & 0x03]
                    x = character * 8 + pair * 2
                    px[x, band * 8 + y] = color
                    px[x + 1, band * 8 + y] = color
    return image


def render_tile(shp, src_of, t, cols):
    """Decode a 24x24 multicolor-bitmap tile from three $140-spaced strips.

    In D016 multicolor mode each pair of source bits is one doubled pixel,
    with its color selected from the shared background, the two screen-RAM
    nibbles, or Color RAM. Treating each bit as hires creates the false 3x3
    checkerboard and wrong palette seen in the browser.
    """
    s = src_of(t)
    if t == 0:
        # $6998 fills the empty-cell glyph with solid $FF rows in each of
        # the three character bands. The SHAPES file's nominal tile-zero
        # bytes are not used by the running game.
        art = [bytes([0xFF] * 24) for _ in range(3)]
    else:
        art = [shp[s + i * 0x140:s + i * 0x140 + 24] for i in range(3)]
    px24 = bytearray(24 * 24 * 3)
    for rowi in range(3):
        for cc in range(3):
            palette = [PAL[color] for color in cols[rowi * 3 + cc]]
            for sl in range(8):
                y = rowi * 8 + sl
                # One byte is one raster row of this character; its four
                # two-bit pixels are each doubled horizontally by the VIC.
                v = art[rowi][cc * 8 + sl]
                for pair in range(4):
                    color_idx = (v >> (6 - pair * 2)) & 0x03
                    color = bytes(palette[color_idx])
                    x = cc * 8 + pair * 2
                    o = (y * 24 + x) * 3
                    px24[o:o + 3] = color
                    px24[o + 3:o + 6] = color
    return bytes(px24), art


def main():
    from PIL import Image
    os.makedirs(OUTDIR, exist_ok=True)

    captures = {}   # (gi, brett) -> memory
    for gi in range(12):
        for b in range(3):
            captures[(gi, b)] = clean_capture(gi, b)
    print('captured all 12 games x 3 Bretts')
    for key, st in captures.items():
        assert st[0xD016] == 0xD8, '%r: source bitmap is not in multicolor mode' % (key,)
        assert st[0xD018] == 0x18, '%r: unexpected C64 screen/bitmap base' % (key,)

    ref = captures[(0, 0)]
    def dest_of(slot): return ref[0xCDAD + slot] | ref[0xCE15 + slot] << 8
    def src_of(tile): return ref[0xCDAD + tile] | ((ref[0xCE15 + tile] + 0x20) & 0xFF) << 8

    # sanity: atlas tables identical across games (statically computed by $7403)
    for (gi, b) in captures:
        assert captures[(gi, b)][0xCDAD:0xCE7D] == ref[0xCDAD:0xCE7D], 'table mismatch game %d' % gi
    print('atlas pointer tables identical across games: OK')

    # ---- verify 80/80 per capture + collect per-charset tile colors ----
    pair_colors = {}   # charset n -> tile -> tuple of 9 (bg, screen-hi, screen-lo, color-RAM)
    for (gi, b), st in sorted(captures.items()):
        L = chr(ord('A') + gi)
        n = charset_for_board(gi, b, st)
        shp_source = open('%s/SHAPES%d_____MPIC.bin' % (DEP, n), 'rb').read()
        ok = 0
        for r in range(8):
            for c in range(10):
                # The source screen/pointer table has a 13-character stride:
                # 10 board cells plus 3 decoration cells. Iterating 0..79 as
                # if it were tightly packed silently validated the wrong cells.
                slot = 13 * r + c
                t = st[0x78E5 + slot]
                base = dest_of(slot)
                cell = [st[base + i * 320:base + i * 320 + 24] for i in range(3)]
                s = src_of(t)
                atlas = ([bytes([0xFF] * 24) for _ in range(3)] if t == 0 else
                         [shp_source[s + i * 0x140:s + i * 0x140 + 24] for i in range(3)])
                ok += int(all(bytes(cell[i]) == bytes(atlas[i]) for i in range(3)))
                pair_colors.setdefault(n, {}).setdefault(t, None)
                if pair_colors[n][t] is None:
                    pair_colors[n][t] = screen_cell_colors(st, r, c)
        for r in range(8):
            for c in range(10, 13):
                t = st[0x78E5 + 13 * r + c]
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

    # Retain the cells underneath the VIC-clipped black strips as source data.
    # These can contain board-specific graphics, but must not leak into the UI.
    hidden_source = {
        'format': 'locomotion-c64-offscreen-border-v1',
        'source': 'original $2000 bitmap + $0400 screen RAM + $D800 Color RAM after $6982',
        'displayPolicy': 'archive only; never draw hidden cells; keep visible right/bottom bands black',
        'geometry': {'screenWidth': 320, 'screenHeight': 200, 'activeWidth': 312, 'activeHeight': 192, 'recordBytes': 12, 'recordsPerBoard': 64},
        'boards': {},
    }
    for name, (gi, b) in sorted(board_sources.items()):
        st = captures[(gi, b)]
        hidden_source['boards'][name] = {
            'backgroundColor': st[0xD021] & 0x0F,
            'cellsB64': base64.b64encode(hidden_border_records(st)).decode('ascii'),
            'switches': {},
        }

    # Both states of every switch must exist in the atlas. The initial board
    # only contains one state, so the partner's glyph otherwise stays black.
    # The full source atlas contains 80 cells; codes 0x34-0x4C are used by
    # the right-hand C64 title/decorative panel even though they are not track.
    used = list(range(80))

    # ---- tile sheets + tiles.json per charset ----
    tiles_json = {}
    for n in range(1, 7):
        shp = open('%s/SHAPES%d_____MPIC.bin' % (DEP, n), 'rb').read()
        cols_n = pair_colors[n]
        sheet = Image.new('RGB', (10 * 24, ((max(used) // 10) + 1) * 24), (0, 0, 0))
        tj = {}
        for t in used:
            partner = switch_partner(t)
            cols = cols_n.get(t) or (cols_n.get(partner) if partner is not None else None) or tuple([(0, 12, 13, 12)] * 9)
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

    # The 13x8 bitmap buffer carries the A1 decoration panel forward in the
    # original campaign. Its tile codes $34-$4C are inherited screen art, not
    # part of the board's per-Brett SHAPES selection. Capture this once from
    # the initial SHAPES1 screen, then preserve it for every exported board.
    inherited_panel = render_screen(captures[(0, 0)], include_border=True).crop((240, 0, 312, 192))

    # ---- 36 board renders ----
    for name, grid in sorted(boards.items()):
        gi, b = board_sources[name]
        L = name[0]
        st = captures[(gi, b)]
        n = charset_for_board(gi, b, st)
        shp = open('%s/SHAPES%d_____MPIC.bin' % (DEP, n), 'rb').read()
        tile_render = Image.new('RGB', (240, 192), (0, 0, 0))
        switch_img = Image.new('RGBA', (240, 192), (0, 0, 0, 0))
        for r in range(8):
            for c in range(10):
                t = grid[r][c]
                slot = 13 * r + c
                assert st[0x78E5 + slot] == t, '%s cell %d,%d has a shifted source tile index' % (name, c, r)
                cols = screen_cell_colors(st, r, c)
                rgb, _ = render_tile(shp, src_of, t, cols)
                pos = (c * 24, r * 24)
                tile_render.paste(Image.frombytes('RGB', (24, 24), rgb), pos)
                partner = switch_partner(t)
                if partner is not None:
                    alternate_capture = rebuild_board_for_tile(st, slot, partner)
                    hidden_source['boards'][name]['switches']['%d,%d' % (c, r)] = {
                        'tile': t,
                        'partner': partner,
                        'cellsB64': base64.b64encode(hidden_border_records(alternate_capture)).decode('ascii'),
                    }
                    alternate_colors = screen_cell_colors(alternate_capture, r, c)
                    alternate, _ = render_tile(shp, src_of, partner, alternate_colors)
                    alternate_raster = render_bitmap_tile(alternate_capture, c, r)
                    assert alternate == alternate_raster.tobytes(), '%s switch %d,%d differs from source $6982 redraw' % (name, c, r)
                    alt = Image.frombytes('RGB', (24, 24), alternate).convert('RGBA')
                    switch_img.alpha_composite(alt, pos)
        active_screen = render_screen(st)
        assert tile_render.tobytes() == active_screen.crop((0, 0, 240, 192)).tobytes(), '%s atlas decode differs from original rendered bitmap' % name
        # Preserve the complete native C64 raster. The extra right/bottom
        # pixels are the black bands present in the original fullscreen view.
        full_screen = render_screen(st, include_border=True)
        assert full_screen.crop((0, 0, 240, 192)).tobytes() == active_screen.crop((0, 0, 240, 192)).tobytes(), '%s playfield differs from its selected SHAPES charset' % name
        full_screen.paste(inherited_panel, (240, 0))
        assert full_screen.crop((240, 0, 312, 192)).tobytes() == inherited_panel.tobytes(), '%s must retain the A1-inherited decoration panel' % name
        full_screen.save('%s/board_%s.png' % (OUTDIR, name))
        if name == 'A1':
            full_screen.crop((240, 0, 320, 200)).save('%s/logo.png' % OUTDIR)
            # UI brand crop: the actual orange LOCOMOTION sign, without the
            # neighbouring sprite/overscan pixels and footer that belong to
            # the full 320x200 source raster.
            full_screen.crop((240, 0, 310, 193)).save('%s/logo-brand.png' % OUTDIR)
        switch_img.save('%s/switch_%s.png' % (OUTDIR, name))
    with open(ROOT + '/tools/visuals/offscreen-c64-border-source.json', 'w') as f:
        json.dump(hidden_source, f, separators=(',', ':'))
        f.write('\n')
    print('36 board renders and per-board color-correct switch overlays -> %s' % OUTDIR)


if __name__ == '__main__':
    main()

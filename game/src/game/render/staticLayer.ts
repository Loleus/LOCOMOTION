/** STATIC BOARD LAYER (split from render.ts verbatim): the full board bake
 *  (ground tiles, canonical tile strip, eager robot sprites) + the frame-side
 *  staleness check. */
import { CELL, type LevelGraph } from '../level'
import { groundPalette, stationHue } from './palette'
import { groundSheet, scaledGround } from './ground'
import { fileReady, ASSETS } from './assets'
import { ensureTileset, TILE_K } from './tiles'
import { robotSprite } from './robot'
import { nrmKey, roundRect } from './util'


export function buildStatic(level: LevelGraph, scale: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(level.widthPx * scale)
  cv.height = Math.ceil(level.heightPx * scale)
  const ctx = cv.getContext('2d')!
  ctx.scale(scale, scale)

  // martian terrain: the GENERATED GROUND TILES (revolve asset model —
  // the sheets are built by tools/generate_ground.py and live in the repo),
  // 8 per-set tiles picked deterministically per cell (shuffle bag, no
  // left/top repeat), drawn at natural texture scale
  const GS = groundSheet(level)
  if (!GS) {
    ctx.fillStyle = groundPalette(level).bg
    ctx.fillRect(0, 0, level.widthPx, level.heightPx)
  } else {
    // ONE PHOTO TILE, MIRROR-REPEATED: the file is the untouched photo
    // crop (zero edge processing — no smeared bands, no erased grain);
    // each cell draws it normally or flipped by cell parity, so adjacent
    // cells are mirror images and every edge continues PIXEL-FOR-PIXEL
    // into its neighbour. The tile is PRE-SCALED once to the cell's device
    // size — the frame does a 1:1 blit, never a per-frame resample of the
    // 320px photo (that resample was a big recurring per-frame cost).
    const cellDev = Math.max(1, Math.round(CELL * scale)) // scale here = boardScale * dpr
    const GSs = scaledGround(GS, level.name?.[0] ?? 'A', cellDev)
    for (let ty = 0; ty < level.H; ty++) {
      for (let tx = 0; tx < level.W; tx++) {
        const fx = tx % 2 === 1
        const fy = ty % 2 === 1
        if (!fx && !fy) {
          ctx.drawImage(GSs, tx * CELL, ty * CELL, CELL, CELL)
        } else {
          ctx.save()
          ctx.translate(tx * CELL + (fx ? CELL : 0), ty * CELL + (fy ? CELL : 0))
          ctx.scale(fx ? -1 : 1, fy ? -1 : 1)
          ctx.drawImage(GSs, 0, 0, CELL, CELL)
          ctx.restore()
        }
      }
    }
  }
  const P = groundPalette(level)

  // rails: generated track tiles — speckled basalt bed + sleepers + rails — dark ballast bed, sleepers, two crisp rails
  for (const e of level.edges) {
    const x1 = e.a.px
    const y1 = e.a.py
    const x2 = e.b.px
    const y2 = e.b.py
    const dx = x2 - x1
    const dy = y2 - y1
    const len = Math.hypot(dx, dy)
    const ux = dx / len
    const uy = dy / len
  }

  // ---- KAFLE: one canonical tile per object, vertex-centred ----
  // Every tile is SELF-CONTAINED: its rails always meet the tile edges at
  // the FIXED offsets (centre ±1.7), so any two adjacent tiles connect BY
  // CONSTRUCTION — no per-edge maths, no normals, no trims. This is the
  // C64 charset model (and the REVOLVE generator model: connections run
  // centre -> edge midpoints).
  //   H / V       straight (sleepers at 4/12/20 = uniform 8px world rhythm)
  //   NE/SE/SW/NW corner (inner rails meet at ONE point, outer rail =
  //               quarter-arc centred at the inner point — real railway corner)
  //   CROSS       two straights overlaid ('#')
  //   *_s         station variants (rails stop 10px from centre; depot covers)
  //   junctions   dynamic Y-atlas layer (owns the tile interior)
  const TILESET = ensureTileset()
  // EAGER ROBOT SPRITES: bake every (letter hue, blocked, bonus) variant
  // NOW — at level build — so the first frame a new robot materialises never
  // bakes a canvas or uploads a fresh GPU texture (the observed spawn-day
  // hitch); 8 stations x2x2 = 32 tiny canvases, cached for the whole session
  for (let si = 0; si < level.stations.length; si++) {
    const hue = stationHue(si)
    const letter = level.stations[si].letter
    for (const blocked of [false, true]) {
      for (const bonus of [false, true]) robotSprite(hue, blocked, bonus, letter)
    }
  }
  for (const v of level.vertices) {
    // TILES ONLY AT TILE CENTRES: editor polyline STUBS end on tile
    // BOUNDARIES — those graph vertices are real (trains traverse them,
    // exactly as before) but must NOT draw tiles: a 24px tile centred on
    // a boundary overlays the neighbouring tile phase-shifted by half a
    // pitch = the merged double-ladder bars. An unmatched port's stub is
    // already VISIBLE as its own tile's rails (a 24px tile spans the full
    // cell, rails reaching every open port's edge).
    if (v.kx % 2 === 0 || v.ky % 2 === 0) continue
    const arms = v.edges.map((e) => nrmKey((e.a === v ? e.b : e.a).px - v.px, (e.a === v ? e.b : e.a).py - v.py))
    let id = -1
    if (v.deg >= 4) id = 6
    else if (v.deg === 2) {
      id = ({ EW: 0, NS: 1, EN: 2, ES: 3, SW: 4, NW: 5 } as Record<string, number>)[[...arms].sort().join('')] ?? -1
    } else if (v.deg === 1) {
      // dead end: a straight tile along its single arm (rails butt at centre)
      id = arms[0] === 'N' || arms[0] === 'S' ? 1 : 0
    }
    if (id < 0) continue // junctions = dynamic Y layer
    if (v.stationIdx >= 0) id = id === 6 ? 6 : id + 7 // station variants 7..12
    // INTEGER-SNAPPED dest rect (device px): every tile samples the 240px
    // strip into an exact integer rectangle — adjacent tiles share exact
    // seams and ties land at the SAME phase in every tile (fractional dests
    // made the sampler shift the rhythm per tile). Same for the Y layer.
    const sd = scale // device px per world unit (this canvas is scale*dpr)
    const x0 = Math.round((v.px - 12) * sd) / sd
    const y0 = Math.round((v.py - 12) * sd) / sd
    const x1 = Math.round((v.px + 12) * sd) / sd
    const y1 = Math.round((v.py + 12) * sd) / sd
    ctx.drawImage(TILESET, id * 24 * TILE_K, 0, 24 * TILE_K, 24 * TILE_K, x0, y0, x1 - x0, y1 - y0)
  }

    // NO DEPOT BLOCK: the brown 16x16 building was the "brown blocks" the
    // user ordered removed from stations — the station is the rails + ties
    // + the NAMEPLATE CHIP only (the chip carries the letter and state)

  return cv
}

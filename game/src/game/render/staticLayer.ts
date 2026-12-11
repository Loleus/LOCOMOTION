/** STATIC BOARD LAYER (split from render.ts verbatim): the full board bake
 *  (ground tiles, canonical tile strip, eager robot sprites) + the frame-side
 *  staleness check. */
import { CELL, type LevelGraph } from '../level'
import { groundPalette, stationHue } from './palette'
import { groundSheet, scaledGround } from './ground'
import { fileReady, ASSETS } from './assets'
import { ensureTileset, TILE_K } from './tiles'
import { robotSprite } from './robot'
import { drawFeatheredTrackBed, trackBedTexture } from './trackBed'
import { drawStationDepots } from './depot'
import { drawStationPlatforms } from './platform'
import { drawSwitchMarkers } from './switchMarker'
import { nrmKey, roundRect } from './util'
import { c64BoardImage, C64_SCREEN_HEIGHT, C64_SCREEN_WIDTH } from './c64Art'
import { blitC64Raster, c64RasterBackingSize } from './c64Raster'


export function buildStatic(level: LevelGraph, scale: number, graphicsMode: 'hd' | 'c64' = 'hd'): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  const c64Screen = graphicsMode === 'c64' && /^[A-L][1-3]$/.test(level.name)
  const renderWidth = c64Screen ? C64_SCREEN_WIDTH : level.widthPx
  const renderHeight = c64Screen ? C64_SCREEN_HEIGHT : level.heightPx
  const backingSize = c64Screen
    ? c64RasterBackingSize(renderWidth, renderHeight, scale)
    : { width: Math.ceil(renderWidth * scale), height: Math.ceil(renderHeight * scale) }
  cv.width = backingSize.width
  cv.height = backingSize.height
  const ctx = cv.getContext('2d')!
  ctx.scale(scale, scale)

  // Authentic campaign boards are exact captures reconstructed from the C64
  // bitmap and colour RAM. Keep them at native pixel geometry; dynamic switch
  // states and train sprites are painted by the frame pass.
  if (graphicsMode === 'c64') {
    const original = c64BoardImage(level.name)
    if (original) {
      ctx.imageSmoothingEnabled = false
      // The exported asset is the complete 320x200 C64 raster: the 312x192
      // active picture plus the original black bands on the right and bottom.
      // Scale the immutable base raster to the exact backing dimensions using
      // the same nearest-neighbor mapping as the dynamic switch/HUD layer.
      // A fractional ctx.scale() here, followed by a ceil-sized dynamic blit,
      // uses slightly different pixel boundaries and visibly shifts toggled
      // tile edges against the captured board.
      blitC64Raster(ctx, original, cv.width, cv.height)
      return cv
    }
  }

  // Ground texture for this game set. The 12 source tiles in kafle/ are
  // already seamless, so every cell is drawn in the SAME orientation — no
  // mirroring. The tile is pre-scaled once to the cell's device size; the
  // static layer then blits it 1:1 without per-frame resampling.
  const GS = groundSheet(level)
  if (!GS) {
    ctx.fillStyle = groundPalette(level).bg
    ctx.fillRect(0, 0, level.widthPx, level.heightPx)
  } else {
    const cellDev = Math.max(1, Math.round(CELL * scale)) // scale here = boardScale * dpr
    const GSs = scaledGround(GS, level.name?.[0] ?? 'A', cellDev)
    for (let ty = 0; ty < level.H; ty++) {
      for (let tx = 0; tx < level.W; tx++) {
        ctx.drawImage(GSs, tx * CELL, ty * CELL, CELL, CELL)
      }
    }
  }

  // All boards use the same track-bed colour and grain as game E. The
  // board background above remains specific to its own game. The E image
  // has the same async load/invalidation path as all other ground tiles.
  const referenceGround = groundSheet(level, 'E')
  drawFeatheredTrackBed(ctx, level, trackBedTexture(ctx, referenceGround, 'rgb(152,137,135)'), scale)
  drawSwitchMarkers(ctx, level)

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
    if (v.junctionIdx >= 0) continue // dynamic switch owns its entire tile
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

  drawStationDepots(ctx, level)
  drawStationPlatforms(ctx, level)

  return cv
}

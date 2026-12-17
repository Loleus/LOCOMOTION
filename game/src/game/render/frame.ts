/** FRAME RENDER (split from render.ts verbatim): the per-frame pass over the
 *  cached static layer — station chips, junction Y-atlas tiles, interpolated
 *  robots, sparks, floating texts, cursor. */
import type { Engine, Robot } from '../engine'
import type { LevelGraph, Vertex } from '../level'
import { groundPalette, stationHue, chipIdle, chipLetter, CHIP_GREEN } from './palette'
import { staticLayerStale, commitStaticLayer, getStaticLayer } from './state'
import { fileReady, ASSETS } from './assets'
import { TILE_K } from './tiles'
import { buildStatic } from './staticLayer'
import { nrmKey } from './util'
import { pushFallback, resetFallbacks, fallbackCount, fallbackAt, drawJunctionPair } from './yatlas'
import { roundRect } from './util'
import { drawRobot } from './robot'
import { projectRobotOnCurve } from './robotPath'
import { c64BoardImage, C64_ACTIVE_HEIGHT, C64_ACTIVE_WIDTH, drawC64SwitchTiles, isOriginalBoardName } from './c64Art'
import { C64_PALETTE_RGB, c64StationMarkerPosition, c64StationWarningColor, c64TrainFrameForCurve, drawC64CrashTrain, drawC64StationMarker, drawC64Train } from './c64Train'
import { c64DestinationGlyphVisible } from './c64DestinationGlyph'
import { drawC64MouseCursor } from './c64Cursor'
import { c64HudPosition, drawC64Hud } from './c64Hud'
import { blitC64Raster, c64RasterBackingSize } from './c64Raster'
import { renderC64Crt, type CrtShaderParams } from './crtShader'
import { perfStart, perfEnd } from '../perfProbe'

let c64DynamicRaster: HTMLCanvasElement | null = null
function getC64DynamicRaster(): HTMLCanvasElement {
  if (!c64DynamicRaster) {
    c64DynamicRaster = document.createElement('canvas')
    c64DynamicRaster.width = C64_ACTIVE_WIDTH
    c64DynamicRaster.height = C64_ACTIVE_HEIGHT
  }
  return c64DynamicRaster
}

type C64TrainDraw = {
  robot: Robot
  x: number
  y: number
  headingX: number
  headingY: number
  showDestination: boolean
  showBody: boolean
  sourceFrame?: number
}
const c64TrainDraws: C64TrainDraw[] = []
let c64TrainDrawCount = 0

const stationAxesCache = new Map<number, { x: number; y: number; ux: number; uy: number }[]>()
function stationAxes(level: LevelGraph) {
  let ax = stationAxesCache.get(level.idx)
  if (!ax) {
    ax = level.stations
      .filter((st) => st.vertex.edges.length === 1)
      .map((st) => {
        const e0 = st.vertex.edges[0]
        const o = e0.a === st.vertex ? e0.b : e0.a
        const ex = o.px - st.px
        const ey = o.py - st.py
        const l = Math.hypot(ex, ey) || 1
        return { x: st.px, y: st.py, ux: ex / l, uy: ey / l }
      })
    stationAxesCache.set(level.idx, ax)
  }
  return ax
}

/** The 4px parked/departure ramp is a web-rendering correction, not part of
 * the source C64 sprite coordinates. Preserve it for HD, but never apply it to
 * the source-authored C64 raster where $6AE5 anchors the sprite at the station. */
export function stationRenderPosition(level: LevelGraph, x: number, y: number, c64Mode: boolean): { x: number; y: number } {
  if (c64Mode) return { x, y }
  for (const q of stationAxes(level)) {
    const d = (x - q.x) * q.ux + (y - q.y) * q.uy
    const perp = Math.abs((x - q.x) * -q.uy + (y - q.y) * q.ux)
    if (d > -2 && d < 4.2 && perp < 2) {
      const pull = 4 * Math.max(0, 1 - Math.max(d, 0) / 4)
      return { x: x + q.ux * pull, y: y + q.uy * pull }
    }
  }
  return { x, y }
}

// committed robots per vertex for THIS frame: ONE pass over the (short)
// robot list replaces the old per-junction scan over robots (O(j x r) ->
// O(r + j)); array-order "first match" semantics preserved via !has()
const committedAt = new Map<Vertex, Robot>()

// Draw Squada One using its natural glyph widths: never stretch a narrow '1'
// to the width of an '8'. Position measured ink bounds with a fixed 1.5px gap;
// only compress the row vertically to fit the source-like HUD bands.
function drawHdCounterDigits(
  ctx: CanvasRenderingContext2D,
  value: number,
  digits: number,
  left: number,
  top: number,
  width: number,
  height: number,
  fontSize: number,
  color: string,
) {
  const text = String(Math.max(0, Math.floor(value))).slice(-digits).padStart(digits, '0')
  const gap = 1.5
  const measure = (size: number) => {
    ctx.font = `${size}px "Squada One", sans-serif`
    return [...text].map((digit) => {
      const metrics = ctx.measureText(digit)
      return {
        digit,
        metrics,
        inkWidth: Math.max(0.1, metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight),
        inkHeight: Math.max(0.1, metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent),
      }
    })
  }
  let glyphs = measure(fontSize)
  const usedWidth = () => glyphs.reduce((sum, glyph) => sum + glyph.inkWidth, 0) + gap * (glyphs.length - 1)
  if (usedWidth() > width) {
    fontSize *= width / usedWidth()
    glyphs = measure(fontSize)
  }
  const scaleY = height / Math.max(...glyphs.map((glyph) => glyph.inkHeight))
  let penX = left + width - usedWidth()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = color
  for (const glyph of glyphs) {
    const { metrics } = glyph
    const baseline = top + (height - glyph.inkHeight * scaleY) / 2 + metrics.actualBoundingBoxAscent * scaleY
    const anchorX = penX + metrics.actualBoundingBoxLeft
    ctx.save()
    ctx.translate(anchorX, baseline)
    ctx.scale(1, scaleY)
    ctx.fillText(glyph.digit, 0, 0)
    ctx.restore()
    penX += glyph.inkWidth + gap
  }
}

// Fit the compact board counter in a clear patch, preferring the centre.
// Custom boards get their own graph object, so the cache is safe after edits.
const counterPositions = new WeakMap<LevelGraph, { x: number; y: number }>()
export function boardCounterPosition(level: LevelGraph): { x: number; y: number } {
  const cached = counterPositions.get(level)
  if (cached) return cached
  const sourceCell = c64HudPosition(level)
  if (sourceCell) {
    counterPositions.set(level, sourceCell)
    return sourceCell
  }
  const w = 22, h = 22, pad = 3
  let best = { x: 1, y: 1 }, bestScore = Infinity
  // The whole panel must fit inside a single 24x24 board tile.
  for (let y = 1; y <= level.heightPx - h; y += 24) {
    for (let x = 1; x <= level.widthPx - w; x += 24) {
      let conflicts = 0
      for (const edge of level.edges) {
        // All campaign tracks connect neighbouring cells; use conservative
        // bounding boxes so the counter does not hide track or a train on it.
        if (Math.max(edge.a.px, edge.b.px) + pad >= x && Math.min(edge.a.px, edge.b.px) - pad <= x + w &&
            Math.max(edge.a.py, edge.b.py) + pad >= y && Math.min(edge.a.py, edge.b.py) - pad <= y + h) conflicts++
      }
      const dx = x + w / 2 - level.widthPx / 2
      const dy = y + h / 2 - level.heightPx / 2
      const score = conflicts * 100000 + dx * dx + dy * dy
      if (score < bestScore) { bestScore = score; best = { x, y } }
    }
  }
  counterPositions.set(level, best)
  return best
}

export interface RenderOpts {
  scale: number
  cursor?: { x: number; y: number } | null
  hoverJunction?: number // junction idx or -1
  levelPreviewLabel?: string
  /** Gameplay only: remaining deliveries, crashes and time on the board. */
  showBoardCounter?: boolean
  infiniteTime?: boolean
  graphicsMode?: 'hd' | 'c64'
  crt?: CrtShaderParams
}

// ---- CANONICAL TILESET (C64 charset model) ----
// All tiles are 24x24 board px, baked at TILE_K resolution. Connections at
// FIXED offsets (centre ±1.7 on each tile edge) => adjacent tiles always

export function renderFrame(
  canvas: HTMLCanvasElement,
  engine: Engine,
  alpha: number,
  opts: RenderOpts,
) {
  const level = engine.level
  const scale = opts.scale
  const c64Mode = opts.graphicsMode === 'c64' && isOriginalBoardName(level.name) && !!c64BoardImage(level.name)
  c64TrainDrawCount = 0
  canvas.dataset.graphicsMode = c64Mode ? 'c64' : 'hd'
  canvas.style.imageRendering = c64Mode ? 'pixelated' : 'auto'
  const outputCtx = canvas.getContext('2d')!
  let ctx = outputCtx
  // dpr<=2: with 256px ground tiles and 240px vector tiles every raster
  // operation is a downscale on any realistic device (24 x scale x dpr).
  // PIXEL BUDGET: the BACKING STORE (board px x scale x dpr, squared) is
  // capped at ~1.45MP — the old formula measured the board in board px and
  // NEVER fired, leaving a 4MP canvas that was cleared and blitted in full
  // every frame (the no-pixel-perfect rule: the eye cannot use the extra
  // pixels, the CPU/GPU pays for all of them)
  let dpr = Math.min(window.devicePixelRatio || 1, 2)

  const renderWidth = c64Mode ? C64_ACTIVE_WIDTH : level.widthPx
  const renderHeight = c64Mode ? C64_ACTIVE_HEIGHT : level.heightPx
  const w = Math.ceil(renderWidth * scale)
  const h = Math.ceil(renderHeight * scale)
  {
    const budget = 1.45e6
    const need = w * scale * dpr * (h * scale * dpr)
    if (need > budget) dpr = Math.max(0.75, Math.sqrt(budget / (w * scale * h * scale)))
  }
  // For authentic C64 mode, match the static layer's single-rounding scale
  // exactly. Using ceil(ceil(size * scale) * dpr) here can be one backing
  // pixel larger than the static raster; stretching dynamic pixels to that
  // extra pixel creates tiny colored rectangles/gaps along sleepers and switch
  // edges at fractional CSS/DPR scales.
  const backingSize = c64Mode
    ? c64RasterBackingSize(renderWidth, renderHeight, scale, dpr)
    : { width: Math.ceil(w * dpr), height: Math.ceil(h * dpr) }
  if (canvas.width !== backingSize.width || canvas.height !== backingSize.height) {
    canvas.width = backingSize.width
    canvas.height = backingSize.height
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
  }
  const hdC64LayoutShift = !c64Mode && isOriginalBoardName(level.name)
    ? (C64_ACTIVE_WIDTH - renderWidth) * scale / 2
    : 0
  canvas.style.transform = hdC64LayoutShift ? `translateX(${-hdC64LayoutShift}px)` : ''
  // The cache key includes scale, backing-store DPR, and graphics mode: menu
  // and gameplay can keep their own baked rasters without stealing or forcing
  // a synchronous rebuild when their canvases are swapped.
  const graphicsKey = `${c64Mode ? 'c64' : 'hd'}@${dpr}`
  if (staticLayerStale(level.idx, scale, graphicsKey)) {
    const bakeStartedAt = perfStart()
    commitStaticLayer(buildStatic(level, scale * dpr, c64Mode ? 'c64' : 'hd'), level.idx, scale, graphicsKey)
    perfEnd('render.buildStatic', bakeStartedAt, `level=${level.name}, mode=${graphicsKey}, scale=${scale.toFixed(3)}`)
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // NO clearRect: the static layer is an opaque full-size image and covers
  // every canvas pixel — the clear was a redundant full-buffer write
  ctx.drawImage(getStaticLayer(level.idx, scale, graphicsKey)!, 0, 0)

  let c64Raster: HTMLCanvasElement | null = null
  if (c64Mode) {
    // Draw source-authored pixels on the 312x192 active C64 raster. Drawing
    // these fillRects directly at `scale * dpr` (often fractional) antialiases
    // edges and creates isolated switch/glyph pixels. Composite the matching
    // active layer to the output with nearest-neighbor, preserving the exact
    // proportions used by the static background.
    c64Raster = getC64DynamicRaster()
    ctx = c64Raster.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, C64_ACTIVE_WIDTH, C64_ACTIVE_HEIGHT)
  } else {
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)
  }

  if (opts.showBoardCounter && !c64Mode) {
    const { x, y } = boardCounterPosition(level)
    ctx.save()
    ctx.fillStyle = 'rgba(8, 13, 17, 0.92)'
    roundRect(ctx, x, y, 24, 24, 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(235, 240, 220, 0.6)'
    ctx.lineWidth = 0.7
    ctx.stroke()
    ctx.beginPath()
    ctx.rect(x + 1, y + 1, 22, 22)
    ctx.clip()
    drawHdCounterDigits(ctx, engine.params.orders - engine.delivered, 2, x + 4, y + 1.5, 18, 9.5, 17, '#94ee9c')
    drawHdCounterDigits(ctx, engine.crashesLeft, 2, x + 8, y + 11.5, 15, 5, 14, '#83cbff')
    drawHdCounterDigits(ctx, opts.infiniteTime ? 999 : Math.max(0, Math.ceil(engine.timeLeft)), 3, x + 1, y + 17, 22, 5, 13, '#ffdb75')
    ctx.restore()
  }

  // STATION NAMEPLATE CHIP: small plate on the FAR face of the depot —
  // beyond the robot's footprint, so it is ALWAYS visible (a parked robot
  // can no longer hide the station's letter). Carries the letter (small,
  // upright) and the station's state:
  //   blink RED    — a robot is about to materialise here (pending entry)
  //   pulse GREEN  — a robot COMPLETED a delivery here moments ago
  //   set accent   — idle
  // text state for the chip letters: hoisted OUT of the loop (the values are
  // identical for every station — setting canvas font per station per frame
  // re-validated the state for nothing)
  ctx.font = 'bold 6.5px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (!c64Mode) for (const st of level.stations) {
    if (st.vertex.edges.length !== 1) continue
    const e0 = st.vertex.edges[0]
    const o = e0.a === st.vertex ? e0.b : e0.a
    const ex = o.px - st.px
    const ey = o.py - st.py
    const l = Math.hypot(ex, ey) || 1
    // Keep the slightly enlarged chip inside even edge-of-board stations.
    // Its centre stays away from the train, on the far side of the track.
    const off = 7.2
    const kx = st.px + (ex / l) * off * -1
    const ky = st.py + (ey / l) * off * -1
    // plain loops — .some() allocated two closures per station per frame
    let pending = false
    for (let i = 0; i < engine.pendingEntries.length; i++) {
      if (engine.pendingEntries[i].station === st.idx) {
        pending = true
        break
      }
    }
    let arrived = false
    for (let i = 0; i < engine.recentArrivals.length; i++) {
      if (engine.recentArrivals[i].station === st.idx) {
        arrived = true
        break
      }
    }
    // EVERY station gets its OWN chip colour — a DEEP tone of the same hue
    // family as its letters (hue = idx*47): stations visibly differ from
    // each other (no more one accent for all), and the pale letter (80% L,
    // the exact colour of the matching robot's destination letter) sits on
    // a dark 24% background of its own hue = strong contrast.
    const hue = stationHue(st.idx)
    let fill: string
    if (pending) {
      const ph = Math.sin(engine.time * 9)
      fill = ph > 0 ? 'rgb(255, 72, 48)' : 'rgb(150, 26, 18)' // hard blink
    } else if (arrived) {
      // the pulse quantised to 11 cached shades — no rgb() string per frame
      const g = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(engine.time * 7))
      let q = Math.round(g * 10)
      if (q < 0) q = 0
      else if (q > 10) q = 10
      fill = CHIP_GREEN[q]
    } else {
      fill = chipIdle(hue)
    }
    ctx.fillStyle = fill
    roundRect(ctx, kx - 4.2, ky - 4.2, 8.4, 8.4, 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(10,6,3,0.75)'
    ctx.lineWidth = 1
    ctx.stroke()
    // the letter ON the chip — always upright, always visible; its colour
    // matches the destination letter of every robot heading here (same
    // hue family as the chip, pale on deep = strong contrast)
    ctx.fillStyle = chipLetter(hue)
    if (pending) ctx.globalAlpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(engine.time * 9))
    ctx.fillText(st.letter, kx, ky + 0.3)
    if (pending) ctx.globalAlpha = 1
  }

  if (c64Mode) {
    drawC64SwitchTiles(ctx, level)
  } else {
  // Dynamic switch tiles show the active connection and a sleeper-free alternate.
  // A committed robot keeps its selected pair visible until it exits.
  resetFallbacks()
  committedAt.clear()
  for (const q of engine.robots) {
    if (!q.dead && q.committed && !committedAt.has(q.to)) committedAt.set(q.to, q)
  }
  for (const j of level.junctions) {
    const v = j.vertex
    const pairing = j.pairings[j.state]
    // A two-arm stop signal keeps its rails visible even when closed;
    // the closed state itself is indicated beside the track below.
    let a0 = v.deg === 2 && pairing[0] < 0 ? 0 : pairing[0]
    let a1 = v.deg === 2 && pairing[1] < 0 ? 1 : pairing[1]
    const trav = committedAt.get(j.vertex) ?? null
    const fex = trav?.forcedExit
    if (trav && fex) {
      const inIdx = v.edges.indexOf(trav.edge)
      const outIdx = v.edges.indexOf(fex)
      if (inIdx >= 0 && outIdx >= 0) {
        a0 = inIdx
        a1 = outIdx
      }
    }
    // Draw the selected route and its alternate using the actual fixed
    // stem. An atlas keyed only by open pair cannot encode both C64 stems.
    pushFallback(j, a0, a1)
  }
  // Render junctions with their actual common stem and selected pair.
  for (let fi = 0; fi < fallbackCount(); fi++) {
    const { j, pair } = fallbackAt(fi)
    const v = j.vertex
    drawJunctionPair(ctx, j, pair)
    if (v.deg === 2) {
      // A small red/green signal alongside the sleepers makes both states
      // readable in HD; it does not affect the C64 route logic or marker.
      const edge = v.edges[pair[0]]
      if (!edge) continue
      const arm = edge.a === v ? edge.b : edge.a
      const dx = arm.px - v.px
      const dy = arm.py - v.py
      const length = Math.hypot(dx, dy) || 1
      ctx.beginPath()
      ctx.arc(v.px - dy / length * 7, v.py + dx / length * 7, 2, 0, Math.PI * 2)
      ctx.fillStyle = j.pairings[j.state][0] < 0 ? '#d92822' : '#39a852'
      ctx.fill()
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.7; ctx.stroke()
    }
  }
  }

  if (c64Mode) {
    // The static board capture stops before the source `$7321` station scan.
    // Reproduce its `$7465` 8x8 station-cell redraw and `$6BAF` glyph color.
    for (const st of level.stations) {
      const edge = st.vertex.edges[0]
      if (!edge) continue
      const other = edge.a === st.vertex ? edge.b : edge.a
      const dx = other.px - st.px
      const dy = other.py - st.py
      const { x: labelX, y: labelY } = c64StationMarkerPosition(st.px, st.py, dx, dy)
      let warning = engine.traffic?.spawner.warnings[st.idx] ?? 0
      if (warning <= 0) {
        for (let i = 0; i < engine.pendingEntries.length; i++) {
          if (engine.pendingEntries[i].station === st.idx) { warning = 1; break }
        }
      }
      const phase = engine.traffic?.warnings.phase ?? Math.floor(engine.time * 50) % 30
      // Authentic traffic keeps the palette color actually written by the most
      // recent $6BAF video frame. $6AB3/$6BA0 may create/decrement the next
      // warning later in this same Engine.step; painting from its new timer
      // would make the station blink one frame before the source does.
      const sourceColor = engine.traffic && engine.sourceTrafficEnabled
        ? engine.traffic.warnings.frameColors[st.idx]
        : null
      const color = sourceColor === null || sourceColor === undefined
        ? (engine.traffic && engine.sourceTrafficEnabled
          ? C64_PALETTE_RGB[7]
          : c64StationWarningColor(warning, phase) ?? C64_PALETTE_RGB[7])
        : C64_PALETTE_RGB[sourceColor]
      drawC64StationMarker(ctx, st.letter, labelX, labelY, color)
    }
    drawC64Hud(ctx, level, engine.params.orders - engine.delivered, engine.crashesLeft, opts.infiniteTime ? 999 : Math.ceil(engine.timeLeft))
  }

  // Flash at a comfortable real-time rate even when simulation is sped up.
  const flashTime = performance.now() / 1000
  // robots (interpolated positions)
  for (const r of engine.robots) {
    if (r.dead) continue
    // interpolate from previous tick position — ALONG THE TRACK, ZERO
    // ALLOCATIONS: scalars from the engine (rpX/rpY, up to 2 bend
    // vertices); the old straight lerp cut the corner chord and teleported
    // the sprite across the switch hub on long frames (GC hitches)
    const ax = r.rpX
    const ay = r.rpY
    const bx = r.from.px + (r.to.px - r.from.px) * r.t
    const by = r.from.py + (r.to.py - r.from.py) * r.t
    let x: number
    let y: number
    let hdx: number
    let hdy: number // heading of the segment the sprite is on
    if (r.bendN === 0) {
      x = ax + (bx - ax) * alpha
      y = ay + (by - ay) * alpha
      hdx = bx - ax
      hdy = by - ay
    } else {
      // segments: a->b1, b1->(b2|cur); walk by arc length with scalars
      const c1x = r.b1x
      const c1y = r.b1y
      const l1 = Math.hypot(c1x - ax, c1y - ay)
      const e2x = r.bendN === 2 ? r.b2x : bx
      const e2y = r.bendN === 2 ? r.b2y : by
      const l2 = Math.hypot(e2x - c1x, e2y - c1y)
      let l3 = 0
      if (r.bendN === 2) l3 = Math.hypot(bx - r.b2x, by - r.b2y)
      let d = alpha * (l1 + l2 + l3)
      let pxs = ax
      let pys = ay
      let qxs = c1x
      let qys = c1y
      let seg = l1
      if (d > seg) {
        d -= seg
        pxs = c1x
        pys = c1y
        qxs = e2x
        qys = e2y
        seg = l2
        if (d > seg) {
          d -= seg
          pxs = e2x
          pys = e2y
          qxs = bx
          qys = by
          seg = l3
        }
      }
      const f = seg > 0 ? Math.min(1, d / seg) : 1
      x = pxs + (qxs - pxs) * f
      y = pys + (qys - pys) * f
      hdx = qxs - pxs
      hdy = qys - pys
    }
    // Shared arc projection keeps HD drawing and collision geometry aligned.
    const projected = projectRobotOnCurve(level, r, x, y, hdx, hdy)
    // Keep the source-authored frame and the last VIC-projected integer
    // position together. The original updates sprite coordinates at source
    // IRQ boundaries; using the smooth HD interpolation here makes the sprite
    // edge land on different physical pixels as it moves, visibly changing
    // its apparent width at fractional output scales.
    const sourceTurnFrame = c64Mode
      ? r.c64SpriteFrame ?? (projected.curved
        ? c64TrainFrameForCurve(projected.incomingX, projected.incomingY,
            projected.outgoingX, projected.outgoingY, projected.progress)
        : undefined)
      : undefined
    x = c64Mode && r.c64SpriteX !== undefined ? r.c64SpriteX : projected.x
    y = c64Mode && r.c64SpriteY !== undefined ? r.c64SpriteY : projected.y
    hdx = projected.ux; hdy = projected.uy
    const len = Math.hypot(hdx, hdy) || 1
    const dx = hdx
    const dy = hdy
    // HD-only station framing: park 4px toward the entrance and fade that pull
    // over the first 4px of departure so the web rover does not snap backward.
    // C64 mode skips it below: `$6AE5` keeps sprite coordinates at the exact
    // station anchor, including throughout the initial hold.
    if (!c64Mode) {
      const stationPosition = stationRenderPosition(level, x, y, false)
      x = stationPosition.x
      y = stationPosition.y
    }
    if (c64Mode) {
      const draw = c64TrainDraws[c64TrainDrawCount] ?? (c64TrainDraws[c64TrainDrawCount] = {
        robot: r, x: 0, y: 0, headingX: 1, headingY: 0, showDestination: false, showBody: false,
      })
      draw.robot = r
      draw.x = x
      draw.y = y
      draw.headingX = dx / len
      draw.headingY = dy / len
      draw.showDestination = c64DestinationGlyphVisible(engine.params.destInfo, r.c64DestinationGlyphTicks) && r.c64SpritePositioned !== false
      draw.showBody = r.c64SpritePositioned !== false && r.c64BodyVisible !== false
      draw.sourceFrame = sourceTurnFrame
      c64TrainDrawCount++
    } else drawRobot(ctx, r, x, y, dx / len, dy / len, alpha, flashTime, engine.params.destInfo)
  }

  // sparks — NO per-frame strings: base fillStyle baked at spawn, the
  // fade goes through globalAlpha (template hsla() per spark per frame
  // was GC fodder)
  if (!c64Mode) for (const s of engine.sparks) {
    const a = Math.max(0, s.life / s.maxLife)
    ctx.fillStyle = s.style
    ctx.globalAlpha = a
    ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size)
    ctx.globalAlpha = 1
  }

  // floating texts
  ctx.font = 'bold 11px monospace'
  ctx.textAlign = 'center'
  if (!c64Mode) for (const f of engine.floats) {
    ctx.fillStyle = f.color
    ctx.globalAlpha = Math.min(1, f.life)
    ctx.fillText(f.text, f.x, f.y - (1.2 - f.life) * 18)
    ctx.globalAlpha = 1
  }

  // cursor / hover
  if (!c64Mode && opts.hoverJunction !== undefined && opts.hoverJunction >= 0) {
    const j = level.junctions[opts.hoverJunction]
    if (j) {
      ctx.strokeStyle = 'rgba(255,211,77,0.9)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(j.vertex.px, j.vertex.py, 10, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  if (!c64Mode && opts.cursor) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(opts.cursor.x - 8, opts.cursor.y)
    ctx.lineTo(opts.cursor.x + 8, opts.cursor.y)
    ctx.moveTo(opts.cursor.x, opts.cursor.y - 8)
    ctx.lineTo(opts.cursor.x, opts.cursor.y + 8)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(opts.cursor.x, opts.cursor.y, 5, 0, Math.PI * 2)
    ctx.stroke()
  }

  if (c64Mode && c64Raster) {
    // Keep all moving source sprites on the same 312x192 pixel grid as the
    // other dynamic artwork. Scaling each sprite separately at its moving
    // world position makes its backing width alternate by a pixel whenever
    // the rounded fractional endpoints straddle a physical-pixel boundary.
    const spriteCtx = c64Raster.getContext('2d')!
    for (let i = 0; i < c64TrainDrawCount; i++) {
      const draw = c64TrainDraws[i]
      drawC64Train(spriteCtx, draw.robot, draw.x, draw.y, draw.headingX, draw.headingY,
        draw.showDestination, draw.showBody, draw.sourceFrame)
    }
    const crashFraction = engine.c64RenderTickFraction(alpha)
    for (const sprite of engine.c64CrashSprites) drawC64CrashTrain(spriteCtx, sprite, crashFraction)
    // The original pointer is part of the native C64 raster too, so it remains
    // visible and pixel-aligned at every canvas scale (not a browser cursor icon).
    drawC64MouseCursor(spriteCtx, opts.cursor)
    blitC64Raster(outputCtx, c64Raster, canvas.width, canvas.height, {
      x: 0, y: 0, width: C64_ACTIVE_WIDTH, height: C64_ACTIVE_HEIGHT,
    })
  }
  if (opts.crt) renderC64Crt(canvas, c64Mode ? opts.crt : { ...opts.crt, palette: 'current' })
}


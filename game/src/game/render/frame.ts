/** FRAME RENDER (split from render.ts verbatim): the per-frame pass over the
 *  cached static layer — station chips, junction Y-atlas tiles, interpolated
 *  robots, sparks, floating texts, cursor. */
import type { Engine, Robot } from '../engine'
import type { LevelGraph, Vertex } from '../level'
import { groundPalette, stationHue, chipIdle, chipLetter, CHIP_GREEN } from './palette'
import { staticLayerStale, commitStaticLayer, getStaticLayer, invalidateStatic } from './state'
import { fileReady, ASSETS } from './assets'
import { TILE_K } from './tiles'
import { buildStatic } from './staticLayer'
import { nrmKey } from './util'
import { Y_CLASS, Y_CLASSES, Y_INDEX, JGEO, pushFallback, resetFallbacks, fallbackCount, fallbackAt, ensureYAtlas, drawYMerged } from './yatlas'
import type { Pt } from './util'
import { roundRect } from './util'
import { drawRobot } from './robot'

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

// committed robots per vertex for THIS frame: ONE pass over the (short)
// robot list replaces the old per-junction scan over robots (O(j x r) ->
// O(r + j)); array-order "first match" semantics preserved via !has()
const committedAt = new Map<Vertex, Robot>()

// Fit the compact board counter in a clear patch, preferring the centre.
// Custom boards get their own graph object, so the cache is safe after edits.
const counterPositions = new WeakMap<LevelGraph, { x: number; y: number }>()
export function boardCounterPosition(level: LevelGraph): { x: number; y: number } {
  const cached = counterPositions.get(level)
  if (cached) return cached
  const w = 24, h = 33, pad = 3
  let best = { x: 2, y: 2 }, bestScore = Infinity
  for (let y = 2; y <= level.heightPx - h - 2; y += 4) {
    for (let x = 2; x <= level.widthPx - w - 2; x += 4) {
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
  /** TRAINER: pulse-ring each robot's destination station in the robot's hue */
  showTargets?: boolean
  /** Gameplay only: remaining deliveries, crashes and time on the board. */
  showBoardCounter?: boolean
  infiniteTime?: boolean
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
  const ctx = canvas.getContext('2d')!
  // dpr<=2: with 256px ground tiles and 240px vector tiles every raster
  // operation is a downscale on any realistic device (24 x scale x dpr).
  // PIXEL BUDGET: the BACKING STORE (board px x scale x dpr, squared) is
  // capped at ~1.45MP — the old formula measured the board in board px and
  // NEVER fired, leaving a 4MP canvas that was cleared and blitted in full
  // every frame (the no-pixel-perfect rule: the eye cannot use the extra
  // pixels, the CPU/GPU pays for all of them)
  let dpr = Math.min(window.devicePixelRatio || 1, 2)

  const w = Math.ceil(level.widthPx * scale)
  const h = Math.ceil(level.heightPx * scale)
  {
    const budget = 1.45e6
    const need = w * scale * dpr * (h * scale * dpr)
    if (need > budget) dpr = Math.max(0.75, Math.sqrt(budget / (w * scale * h * scale)))
  }
  if (canvas.width !== Math.ceil(w * dpr) || canvas.height !== Math.ceil(h * dpr)) {
    canvas.width = Math.ceil(w * dpr)
    canvas.height = Math.ceil(h * dpr)
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    invalidateStatic()
  }
  // the cache key MUST include the scale: the menu preview and the game
  // render the same level at DIFFERENT scales and used to steal each
  // other's static layer (the menu came back zoomed to the game's scale)
  if (staticLayerStale(level.idx, scale)) {
    commitStaticLayer(buildStatic(level, scale * dpr), level.idx, scale)
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // NO clearRect: the static layer is an opaque full-size image and covers
  // every canvas pixel — the clear was a redundant full-buffer write
  ctx.drawImage(getStaticLayer()!, 0, 0)

  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)

  if (opts.showBoardCounter) {
    const { x, y } = boardCounterPosition(level)
    ctx.save()
    ctx.fillStyle = 'rgba(8, 13, 17, 0.92)'
    roundRect(ctx, x, y, 24, 33, 2.5)
    ctx.fill()
    ctx.strokeStyle = 'rgba(235, 240, 220, 0.6)'
    ctx.lineWidth = 0.7
    ctx.stroke()
    ctx.font = 'bold 7px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#94ee9c'
    ctx.fillText(String(Math.max(0, engine.params.orders - engine.delivered)), x + 12, y + 6.5)
    ctx.fillStyle = '#83cbff'
    ctx.fillText(String(engine.crashesLeft), x + 12, y + 16.5)
    ctx.fillStyle = '#ffdb75'
    ctx.fillText(opts.infiniteTime ? '∞' : String(Math.max(0, Math.ceil(engine.timeLeft))), x + 12, y + 26.5)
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
  ctx.font = 'bold 6.5px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const axes = stationAxes(level)
  for (const st of level.stations) {
    if (st.vertex.edges.length !== 1) continue
    const e0 = st.vertex.edges[0]
    const o = e0.a === st.vertex ? e0.b : e0.a
    const ex = o.px - st.px
    const ey = o.py - st.py
    const l = Math.hypot(ex, ey) || 1
    // chip centre: UNIFORM for every station — 8.4px from the tile centre
    // away from the entrance, mounted on the depot's far face. The parked
    // robot is pulled 4px toward the entrance (see the robot loop), so its
    // far reach ends at 4.25px in BOTH axes; the chip (half 3.8) starts at
    // 4.6px — never covered, identical geometry vertical vs horizontal.
    const off = 8.4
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
    roundRect(ctx, kx - 3.8, ky - 3.8, 7.6, 7.6, 2)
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

  // junctions = CANONICAL TILES from the Y-ATLAS (the REVOLVE generator
  // model: one tile per (orientation, open-pair), connections run from the
  // tile CENTRE to the edge midpoints, joint mitered at the centre with
  // INTERIOR normals). The tile interior owns the junction; static rails
  // stop at the boundary. A committed robot renders its frozen pair.
  resetFallbacks()
  committedAt.clear()
  for (const q of engine.robots) {
    if (!q.dead && q.committed && !committedAt.has(q.to)) committedAt.set(q.to, q)
  }
  // junctions: the arm geometry NEVER changes per junction, so the arm keys
  // and the Y class are computed once and cached (the old code mapped/sorted/
  // joined arrays and built a Set PER JUNCTION PER FRAME — GC fodder). The
  // active pair rides in two plain indices; fallback entries reuse pooled
  // objects.
  for (const j of level.junctions) {
    const v = j.vertex
    const pairing = j.pairings[j.state]
    let a0 = pairing[0]
    let a1 = pairing[1]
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
    let geo = JGEO.get(j)
    if (geo === undefined) {
      const arms = v.edges.map((e) => {
        const o = e.a === v ? e.b : e.a
        return nrmKey(o.px - v.px, o.py - v.py)
      })
      const cls0: number | undefined = Y_CLASS[[...arms].sort().join('')]
      const distinct = arms.length === 3 && arms[0] !== arms[1] && arms[0] !== arms[2] && arms[1] !== arms[2]
      geo = { arms, cls: cls0, distinct }
      JGEO.set(j, geo)
    }
    const cls = geo!.cls
    if (cls === undefined || !geo!.distinct) {
      pushFallback(j, a0, a1)
      continue
    }
    // closed arm = the present arm NOT in the active pair (plain scan)
    let closedArm: string | undefined
    for (let i = 0; i < 3; i++) {
      if (i !== a0 && i !== a1) {
        closedArm = geo.arms[i]
        break
      }
    }
    if (closedArm === undefined) {
      pushFallback(j, a0, a1)
      continue
    }
    // Y_INDEX is keyed by the closed arm's POSITION within the class string
    // (tiles were baked with closed = arms[k]); a letter key here used to
    // yield undefined -> drawImage(NaN) -> the tile silently never drew.
    const clsArr = Y_CLASSES[cls]
    const closedIdx = clsArr.indexOf(closedArm)
    const idx = closedIdx < 0 ? undefined : Y_INDEX[clsArr + closedIdx]
    if (idx === undefined) {
      pushFallback(j, a0, a1)
      continue
    }
    const yAtlasImg = ensureYAtlas()
    const sdY = scale * dpr
    const jx0 = Math.round((v.px - 12) * sdY) / sdY
    const jy0 = Math.round((v.py - 12) * sdY) / sdY
    const jx1 = Math.round((v.px + 12) * sdY) / sdY
    const jy1 = Math.round((v.py + 12) * sdY) / sdY
    ctx.drawImage(yAtlasImg, idx * 24 * TILE_K, 0, 24 * TILE_K, 24 * TILE_K, jx0, jy0, jx1 - jx0, jy1 - jy0)
  }
  // non-canonical junctions (should be none on the 108 boards): inline Y
  for (let fi = 0; fi < fallbackCount(); fi++) {
    const { j, pair } = fallbackAt(fi)
    const v = j.vertex
    const ea = v.edges[pair[0]]
    const eb = v.edges[pair[1]]
    if (!ea || !eb) continue
    const fa = ea.a === v ? ea.b : ea.a
    const fb = eb.a === v ? eb.b : eb.a
    const outU = (q: typeof fa): Pt => {
      const dx = q.px - v.px
      const dy = q.py - v.py
      const l = Math.hypot(dx, dy) || 1
      return { x: dx / l, y: dy / l }
    }
    const closed = v.edges.filter((_, i) => i !== pair[0] && i !== pair[1])
    const arm = (e: typeof ea | undefined) => e ? outU(e.a === v ? e.b : e.a) : undefined
    drawYMerged(ctx, v.px, v.py, outU(fa), outU(fb), arm(closed[0]), arm(closed[1]))
  }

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
    const len = Math.hypot(hdx, hdy) || 1
    const dx = hdx
    const dy = hdy
    // parked AT a station: the sprite holds 4px toward the ENTRANCE (short
    // of the platform, uniform for every orientation). The pull is a
    // CONTINUOUS ramp over the first 4px of travel — sprite position =
    // travel + pull = exactly 4px while parked AND while departing, so the
    // departure starts from the parked spot with no 4px snap-back (the old
    // binary pull vanished on the first moving frame and the rover visibly
    // reversed before moving off).
    for (const q of axes) {
      const d = (x - q.x) * q.ux + (y - q.y) * q.uy // signed distance along the entrance axis
      // PERPENDICULAR GATE: the projection alone also matches robots on ANY
      // other track that merely passes over the station axis window (e.g. a
      // parallel row) — each of them got yanked 4px sideways every time they
      // crossed that window (the constant stutter, render-space only: no sim
      // detector could see it). Only robots actually ON the entrance axis
      // (perp < 2px) may be pulled.
      const perp = Math.abs((x - q.x) * -q.uy + (y - q.y) * q.ux)
      if (d > -2 && d < 4.2 && perp < 2) {
        const pull = 4 * Math.max(0, 1 - Math.max(d, 0) / 4)
        x += q.ux * pull
        y += q.uy * pull
        break
      }
    }
    drawRobot(ctx, r, x, y, dx / len, dy / len, alpha, engine.time)
  }

  // sparks — NO per-frame strings: base fillStyle baked at spawn, the
  // fade goes through globalAlpha (template hsla() per spark per frame
  // was GC fodder)
  for (const s of engine.sparks) {
    const a = Math.max(0, s.life / s.maxLife)
    ctx.fillStyle = s.style
    ctx.globalAlpha = a
    ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size)
    ctx.globalAlpha = 1
  }

  // floating texts
  ctx.font = 'bold 11px monospace'
  ctx.textAlign = 'center'
  for (const f of engine.floats) {
    ctx.fillStyle = f.color
    ctx.globalAlpha = Math.min(1, f.life)
    ctx.fillText(f.text, f.x, f.y - (1.2 - f.life) * 18)
    ctx.globalAlpha = 1
  }

  // cursor / hover
  if (opts.hoverJunction !== undefined && opts.hoverJunction >= 0) {
    const j = level.junctions[opts.hoverJunction]
    if (j) {
      ctx.strokeStyle = 'rgba(255,211,77,0.9)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(j.vertex.px, j.vertex.py, 10, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  if (opts.cursor) {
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
}


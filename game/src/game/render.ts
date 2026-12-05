import { CELL, type Edge, type LevelGraph, type Vertex } from './level'
import type { Engine, Robot } from './engine'

export interface ViewTheme {
  bg: string
  gridLine: string
  bed: string
  rail: string
  tie: string
  stationBody: string
  stationRoof: string
  stationText: string
}

// MARS: transport routes of delivery rovers on the red planet.
// Single light source — the sun — fixed at NORTH-WEST; every highlight and
// shadow in every texture is consistent with it.
const THEME: ViewTheme = {
  bg: '#200f0b', // martian dusk soil
  gridLine: '#2c1712',
  bed: '#3d2118', // basalt ballast
  rail: '#e8d9c0', // sun-dusted rails
  tie: '#52301f',
  stationBody: '#41261c',
  stationRoof: '#e0703c',
  stationText: '#ffe2c4',
}

/** sun direction (NW) — all shading derives from this */
const SUN = { x: -0.66, y: -0.75 }

/** deterministic PRNG (mulberry32) for the procedural terrain tiles */
function marsRng(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Procedural martian terrain generator (tiles laid per 2x2-char cell):
 * regolith patches, dust dunes, craters and rocks — all shaded by the single
 * NW sun. Deterministic per level.
 */
function drawMarsGround(ctx: CanvasRenderingContext2D, level: LevelGraph) {
  ctx.fillStyle = THEME.bg
  ctx.fillRect(0, 0, level.widthPx, level.heightPx)
  const rnd = marsRng(level.idx * 7919 + 1013)
  const W = level.widthPx
  const H = level.heightPx
  // track tiles are sacred: no dunes/craters/rocks inside any switch or
  // station cell (curved rim arcs under the tiles read as phantom rails)
  const protectedTiles: { x: number; y: number }[] = []
  for (const j of level.junctions) protectedTiles.push({ x: j.vertex.px, y: j.vertex.py })
  for (const st of level.stations) protectedTiles.push({ x: st.px, y: st.py })
  const inTrackTile = (x: number, y: number) =>
    protectedTiles.some((t) => Math.abs(t.x - x) < CELL && Math.abs(t.y - y) < CELL)

  // regolith patches (2x2 tile blocks of slightly varying dust)
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(rnd() * (level.W / 2)) * 2 * CELL
    const y = Math.floor(rnd() * (level.H / 2)) * 2 * CELL
    const tone = rnd()
    ctx.fillStyle = tone > 0.5 ? 'rgba(255,140,90,0.055)' : 'rgba(40,10,6,0.10)'
    ctx.fillRect(x, y, 2 * CELL, 2 * CELL)
  }

  // dust dunes — elongated, lit on the NW side
  for (let i = 0; i < 46; i++) {
    const x = rnd() * W
    const y = rnd() * H
    if (inTrackTile(x, y)) continue
    const r = 10 + rnd() * 34
    const ang = Math.atan2(SUN.y, SUN.x) + Math.PI + (rnd() - 0.5) * 0.9
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(ang)
    ctx.fillStyle = 'rgba(255,150,100,0.045)'
    ctx.beginPath()
    ctx.ellipse(0, 0, r, r * 0.32, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(30,8,5,0.10)'
    ctx.beginPath()
    ctx.ellipse(0, r * 0.14, r * 0.9, r * 0.2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // craters — rim lit NW, floor shadowed SE (rim in dark RUST — never in the
  // rail colour, and never inside a track tile)
  for (let i = 0; i < 11; i++) {
    const x = 20 + rnd() * (W - 40)
    const y = 20 + rnd() * (H - 40)
    if (inTrackTile(x, y)) continue
    const r = 6 + rnd() * 16
    ctx.fillStyle = 'rgba(24,7,4,0.42)'
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * (0.72 + rnd() * 0.2), rnd() * 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(163,84,52,0.55)' // sun-facing rim (rust, not rail-cream)
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(x, y, r, Math.PI * 0.75, Math.PI * 1.75)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(0,0,0,0.34)' // shadow rim
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.arc(x, y, r, -Math.PI * 0.25, Math.PI * 0.75)
    ctx.stroke()
  }

  // rocks — dark boulders with NW highlight speck
  for (let i = 0; i < 60; i++) {
    const x = rnd() * W
    const y = rnd() * H
    if (inTrackTile(x, y)) continue
    const r = 1.2 + rnd() * 2.8
    ctx.fillStyle = 'rgba(18,6,3,0.6)'
    ctx.beginPath()
    ctx.arc(x + r * 0.25, y + r * 0.3, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,170,120,0.5)'
    ctx.beginPath()
    ctx.arc(x - r * 0.25, y - r * 0.3, r * 0.45, 0, Math.PI * 2)
    ctx.fill()
  }
}

let staticLayer: HTMLCanvasElement | null = null
let staticLevelIdx = -1
let staticScale = -1
let staticDirty = true

export function invalidateStatic() {
  staticDirty = true
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Draw the static board (rails, ties, stations, grid) into an offscreen layer. */
export function buildStatic(level: LevelGraph, scale: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(level.widthPx * scale)
  cv.height = Math.ceil(level.heightPx * scale)
  const ctx = cv.getContext('2d')!
  ctx.scale(scale, scale)

  // martian terrain (procedural tiles, single NW sun)
  drawMarsGround(ctx, level)

  // subtle grid
  ctx.strokeStyle = THEME.gridLine
  ctx.lineWidth = 1
  for (let x = 0; x <= level.W; x++) {
    ctx.beginPath()
    ctx.moveTo(x * CELL, 0)
    ctx.lineTo(x * CELL, level.heightPx)
    ctx.stroke()
  }
  for (let y = 0; y <= level.H; y++) {
    ctx.beginPath()
    ctx.moveTo(0, y * CELL)
    ctx.lineTo(level.widthPx, y * CELL)
    ctx.stroke()
  }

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
    // ballast bed with deterministic speckles (generated track tile)
    ctx.strokeStyle = THEME.bed
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    const srnd = marsRng((e.a.kx * 73856093) ^ (e.b.ky * 19349663) ^ level.idx)
    const speckles = Math.max(3, Math.round(len / 6))
    for (let i = 0; i < speckles; i++) {
      const t = srnd()
      const side = (srnd() - 0.5) * 5
      const lit = srnd() > 0.4
      const px = x1 + dx * t - uy * side
      const py = y1 + dy * t + ux * side
      ctx.fillStyle = lit ? 'rgba(255,178,130,0.20)' : 'rgba(12,4,2,0.30)'
      ctx.fillRect(px, py, 1.3, 1.3)
    }
    // sleepers — REGULAR, SYMMETRIC rhythm: 9,18,... px from EACH end, so
    // every vertex has sleepers at the same radii on all its edges and the
    // rows meet exactly across tile boundaries. Sleepers within a switch
    // tile are SKIPPED here — the switch tile paints its own (open route).
    ctx.strokeStyle = THEME.tie
    ctx.lineWidth = 2.6
    for (let d = 9; ; d += 9) {
      const d2 = len - d
      if (d2 < d) break
      for (const dd of d2 === d ? [d] : [d, d2]) {
        const mx = x1 + dx * (dd / len)
        const my = y1 + dy * (dd / len)
        if (level.junctions.some((jj) => Math.abs(jj.vertex.px - mx) < CELL / 2 + 1 && Math.abs(jj.vertex.py - my) < CELL / 2 + 1)) continue
        ctx.beginPath()
        ctx.moveTo(mx - uy * 4.2, my + ux * 4.2)
        ctx.lineTo(mx + uy * 4.2, my - ux * 4.2)
        ctx.stroke()
      }
    }
  }

  // rails as MITERED CHAINS: walk the maximal deg-2 chains of the graph and
  // stroke each rail side as ONE polyline — at corners canvas MITERS the
  // joint, so elbows are truly connected (no overshoot stubs, no notches);
  // chains end (butt) at stations, junctions, crossings and dead ends
  {
    const used = new Set<Edge>()
    const chains: { vs: Vertex[]; es: Edge[] }[] = []
    for (const e0 of level.edges) {
      if (used.has(e0)) continue
      used.add(e0)
      const es: Edge[] = [e0]
      const vsF: Vertex[] = []
      let last: Edge = e0
      let cur = e0.b
      while (cur.deg === 2 && cur.stationIdx < 0 && cur.junctionIdx < 0 && !cur.crossing) {
        const nxt = cur.edges.find((x) => x !== last)!
        used.add(nxt)
        es.push(nxt)
        vsF.push(nxt.a === cur ? nxt.b : nxt.a)
        last = nxt
        cur = nxt.a === cur ? nxt.b : nxt.a
      }
      const vsB: Vertex[] = []
      last = e0
      cur = e0.a
      while (cur.deg === 2 && cur.stationIdx < 0 && cur.junctionIdx < 0 && !cur.crossing) {
        const nxt = cur.edges.find((x) => x !== last)!
        used.add(nxt)
        es.unshift(nxt)
        vsB.unshift(nxt.a === cur ? nxt.b : nxt.a)
        last = nxt
        cur = nxt.a === cur ? nxt.b : nxt.a
      }
      chains.push({ vs: [...vsB, e0.a, e0.b, ...vsF], es })
    }
    const segDir = (e: Edge, at: Vertex) => {
      // direction of travel pointing AT `at` along e (traversal-consistent)
      const sx = e.a === at ? e.a.px - e.b.px : e.b.px - e.a.px
      const sy = e.a === at ? e.a.py - e.b.py : e.b.py - e.a.py
      const l = Math.hypot(sx, sy) || 1
      return { x: sx / l, y: sy / l }
    }
    ctx.strokeStyle = THEME.rail
    ctx.lineWidth = 1.5
    for (const side of [-1.7, 1.7]) {
      ctx.beginPath()
      for (const { vs, es } of chains) {
        for (let i = 0; i < vs.length; i++) {
          const v = vs[i]
          const eIn: Edge | undefined = es[i - 1]
          const eOut: Edge | undefined = es[i]
          let px: number
          let py: number
          if (eIn && eOut) {
            // internal point: normals from the TRAVERSAL direction (never
            // from the edge storage order — that flipped signs and wove
            // the rails into crosses at elbows)
            const d1 = segDir(eIn, v)
            const d2 = segDir(eOut, v)
            const n1 = { x: -d1.y, y: d1.x }
            const n2 = { x: -d2.y, y: d2.x }
            if (Math.abs(n1.x - n2.x) < 1e-6 && Math.abs(n1.y - n2.y) < 1e-6) {
              px = v.px + n1.x * side
              py = v.py + n1.y * side
            } else {
              // corner: the miter point of the two offset rail lines —
              // inner rail meets inner rail, outer meets outer
              px = v.px + (n1.x + n2.x) * side
              py = v.py + (n1.y + n2.y) * side
            }
          } else {
            const d = segDir((eIn ?? eOut)!, v)
            const n = { x: -d.y, y: d.x }
            if (v.junctionIdx >= 0 && v.deg === 3) {
              // rails stop at the switch-tile boundary — the tile interior
              // belongs to the junction's merged-route render
              px = v.px - d.x * (CELL / 2) + n.x * side
              py = v.py - d.y * (CELL / 2) + n.y * side
            } else {
              px = v.px + n.x * side
              py = v.py + n.y * side
            }
          }
          if (i === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
      }
      ctx.stroke()
    }
    // crossings: every incident branch's rails weave through the centre —
    // 1.7px stubs past the centre fill all four corner notches (the '#'
    // look of the original)
    for (const v of level.vertices) {
      if (!v.crossing) continue
      for (const e of v.edges) {
        const o = e.a === v ? e.b : e.a
        const ddx = v.px - o.px
        const ddy = v.py - o.py
        const l = Math.hypot(ddx, ddy) || 1
        const ux = ddx / l
        const uy = ddy / l
        for (const side of [-1.7, 1.7]) {
          ctx.beginPath()
          ctx.moveTo(v.px - uy * side, v.py + ux * side)
          ctx.lineTo(v.px + ux * 1.7 - uy * side, v.py + uy * 1.7 + ux * side)
          ctx.stroke()
        }
      }
    }
  }

  // stations: compact depot, aligned to the tile — body 20x20 centered on the
  // station vertex (= tile center), accent roof bar on top, letter inside
  for (const st of level.stations) {
    // platform apron hugging the tile
    ctx.fillStyle = 'rgba(20,17,31,0.85)'
    roundRect(ctx, st.px - 12, st.py - 12, 24, 24, 5)
    ctx.fill()
    // depot body
    ctx.fillStyle = THEME.stationBody
    roundRect(ctx, st.px - 10, st.py - 10, 20, 20, 4)
    ctx.fill()
    ctx.strokeStyle = '#544b6b'
    ctx.lineWidth = 1.4
    ctx.stroke()
    // roof bar (accent) — sits flush on the body's top edge
    ctx.fillStyle = THEME.stationRoof
    roundRect(ctx, st.px - 8, st.py - 13.5, 16, 4, 2)
    ctx.fill()
    // letter plate
    ctx.fillStyle = '#0d0b14'
    roundRect(ctx, st.px - 8, st.py - 6, 16, 14, 3)
    ctx.fill()
    ctx.fillStyle = THEME.stationText
    ctx.font = 'bold 14px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(st.letter, st.px, st.py + 1.5)
  }

  return cv
}

/** Draw one derelict robot. */
function drawRobot(ctx: CanvasRenderingContext2D, r: Robot, x: number, y: number, ux: number, uy: number, alpha: number, time: number) {
  const ang = r.angle ?? Math.atan2(uy, ux)
  const wobble = Math.sin(r.wobble) * 0.09

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ang + wobble * 0.3)

  const hue = (r.dest * 47) % 360
  const bodyHue = 210

  // derelict robots: gentle glow pulse, no positional shake
  // (suppressed when blocked — the blocked ring below is THE one ring)
  if (r.jitter > 0 && r.state !== 'blocked') {
    const pulse = 0.5 + 0.5 * Math.sin(r.wobble * 4)
    ctx.strokeStyle = `rgba(255,138,101,${(0.18 + 0.3 * pulse).toFixed(3)})`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, 12 + pulse * 2, 0, Math.PI * 2)
    ctx.stroke()
  }

  // shadow — cast to the SOUTH-EAST, consistent with the NW sun
  ctx.fillStyle = 'rgba(8,2,1,0.45)'
  ctx.beginPath()
  ctx.ellipse(3.5, 4, 9.5, 4.5, 0, 0, Math.PI * 2)
  ctx.fill()

  // backing plate — keeps the robot readable on any background
  ctx.fillStyle = 'rgba(8,6,14,0.55)'
  roundRect(ctx, -11, -9, 22, 19, 4)
  ctx.fill()

  // blocked robots: ONE ring, gentle slow breathing (never flickery)
  if (r.state === 'blocked') {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2)
    ctx.strokeStyle = `rgba(255,110,96,${(0.3 + 0.35 * pulse).toFixed(3)})`
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.arc(0, 0, 13, 0, Math.PI * 2)
    ctx.stroke()
  }

  // TRACKS: two caterpillar runs along the flanks (rover silhouette)
  for (const ty of [-6.2, 6.2]) {
    ctx.fillStyle = '#1a0f09'
    roundRect(ctx, -9.5, ty - 2.6, 19, 5.2, 2.2)
    ctx.fill()
    // road wheels
    for (let k = 0; k < 5; k++) {
      const wx = -7 + k * 3.5
      ctx.fillStyle = '#332014'
      ctx.beginPath()
      ctx.arc(wx, ty, 1.7, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,178,130,0.30)' // NW-lit wheel rim
      ctx.lineWidth = 0.7
      ctx.stroke()
    }
    // rolling tread marks (move with wobble — the crawler turns, not jumps)
    ctx.fillStyle = 'rgba(255,178,130,0.35)'
    const off = (r.wobble * 1.6) % 3.5
    for (let k = 0; k < 6; k++) {
      const tx = -9.5 + ((k * 3.5 + off) % 18)
      ctx.fillRect(tx, ty - 0.6, 1.4, 1.2)
    }
  }

  // hull between the tracks — low profile, dust-caked, NW-lit
  const grad = ctx.createLinearGradient(-9, -8, 9, 8)
  grad.addColorStop(0, `hsl(${bodyHue},30%,${36 + (r.jitter > 0 ? 8 : 0)}%)`) // sunlit face
  grad.addColorStop(0.55, `hsl(${bodyHue},20%,22%)`)
  grad.addColorStop(1, `hsl(${bodyHue},26%,12%)`) // shadowed face
  ctx.fillStyle = grad
  roundRect(ctx, -8.5, -4.2, 17, 8.4, 2.5)
  ctx.fill()
  // sun rim along the NW edge
  ctx.strokeStyle = 'rgba(255,196,140,0.8)'
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.moveTo(-8.5, -2.2)
  ctx.lineTo(-8.5, -4.2)
  ctx.moveTo(-7, -4.2)
  ctx.lineTo(4, -4.2)
  ctx.stroke()
  // SE shadowed edge
  ctx.strokeStyle = 'rgba(20,6,3,0.85)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(8.5, 0.5)
  ctx.lineTo(8.5, 2.4)
  ctx.moveTo(6.5, 4.2)
  ctx.lineTo(-5, 4.2)
  ctx.stroke()

  // sensor dome (no antenna mast) — small, on the front deck
  ctx.fillStyle = r.state === 'blocked' ? '#ff5d4d' : `hsl(${hue},90%,62%)`
  ctx.beginPath()
  ctx.arc(5, -0.4, 2.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,214,160,0.85)' // NW glint on the dome
  ctx.beginPath()
  ctx.arc(4.3, -1.1, 0.8, 0, Math.PI * 2)
  ctx.fill()

  // destination letter — small corner sticker, upright, on the hull's NW corner
  ctx.rotate(-ang)
  ctx.fillStyle = 'rgba(10,6,3,0.94)'
  roundRect(ctx, -9.2, -7.6, 9.4, 8.6, 2)
  ctx.fill()
  ctx.strokeStyle = `hsl(${hue},85%,62%)`
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = `hsl(${hue},95%,80%)`
  ctx.font = 'bold 9px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(r.destLetter ?? '?', -4.5, -3.3)

  // bonus package
  if (r.bonus) {
    ctx.fillStyle = '#ffd34d'
    ctx.fillRect(-3, -3, 6, 6)
    ctx.strokeStyle = '#8a6a1c'
    ctx.beginPath()
    ctx.moveTo(-3, 0)
    ctx.lineTo(3, 0)
    ctx.stroke()
  }

  // exhaust smoke puffs
  ctx.restore()
}

export interface RenderOpts {
  scale: number
  cursor?: { x: number; y: number } | null
  hoverJunction?: number // junction idx or -1
  levelPreviewLabel?: string
  /** TRAINER: pulse-ring each robot's destination station in the robot's hue */
  showTargets?: boolean
}

export function renderFrame(
  canvas: HTMLCanvasElement,
  engine: Engine,
  alpha: number,
  opts: RenderOpts,
) {
  const level = engine.level
  const scale = opts.scale
  const ctx = canvas.getContext('2d')!
  const dpr = Math.min(window.devicePixelRatio || 1, 3)

  const w = Math.ceil(level.widthPx * scale)
  const h = Math.ceil(level.heightPx * scale)
  if (canvas.width !== Math.ceil(w * dpr) || canvas.height !== Math.ceil(h * dpr)) {
    canvas.width = Math.ceil(w * dpr)
    canvas.height = Math.ceil(h * dpr)
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    staticDirty = true
  }
  // the cache key MUST include the scale: the menu preview and the game
  // render the same level at DIFFERENT scales and used to steal each
  // other's static layer (the menu came back zoomed to the game's scale)
  if (staticLevelIdx !== level.idx || staticScale !== scale || staticDirty || !staticLayer) {
    staticLayer = buildStatic(level, scale * dpr)
    staticLevelIdx = level.idx
    staticScale = scale
    staticDirty = false
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(staticLayer, 0, 0)

  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)

  // incoming-train announcement: the station blinks (C64 slot countdown)
  for (const p of engine.pendingEntries) {
    const st = level.stations[p.station]
    if (!st) continue
    const ph = engine.time * 9
    if (Math.sin(ph) < -0.25) continue
    const rr = 13 + Math.sin(ph) * 1.6
    ctx.strokeStyle = 'rgba(255,211,77,0.92)'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.arc(st.px, st.py, rr, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,211,77,0.92)'
    ctx.font = 'bold 9px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('IN', st.px, st.py - rr - 5)
  }

  // TRAINER: highlight each robot's destination station
  if (opts.showTargets) {
    for (const r of engine.robots) {
      if (r.dead) continue
      const st = level.stations[r.dest]
      if (!st) continue
      const hue = (r.dest * 47) % 360
      const pulse = 11 + Math.sin(engine.time * 4 + r.id * 1.3) * 2
      ctx.strokeStyle = `hsla(${hue},92%,66%,0.9)`
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.arc(st.px, st.py, pulse, 0, Math.PI * 2)
      ctx.stroke()
      // colored ray toward the station tinted with the same hue family
      ctx.fillStyle = `hsla(${hue},92%,70%,0.9)`
      ctx.font = 'bold 10px monospace'
      ctx.textAlign = 'center'
      ctx.fillText(r.destLetter ?? '?', st.px, st.py - pulse - 5)
    }
  }

  // junctions as ORIGINAL-STYLE TILES. The static layer stops every rail at
  // the switch-tile boundary, so this layer owns the tile interior:
  //  - the OPEN pair is drawn as a MERGED ROUTE: two rails (inner + outer)
  //    from boundary to boundary through a mitered centre — a proper Y with
  //    an inner and an outer track, never a weave of crossing lines;
  //  - the CLOSED branch stays EMPTY inside the tile (bare ballast, no
  //    rails) — the rail gap IS the closed signal, exactly like the C64;
  //  - a committed robot renders its frozen route as the open pair.
  for (const j of level.junctions) {
    const v = j.vertex
    const pairing = j.pairings[j.state]
    let active = new Set(pairing)
    const trav = engine.robots.find((q) => !q.dead && q.committed && q.to === j.vertex)
    const fex = trav?.forcedExit
    if (trav && fex) {
      const inIdx = v.edges.indexOf(trav.edge)
      const outIdx = v.edges.indexOf(fex)
      if (inIdx >= 0 && outIdx >= 0) active = new Set([inIdx, outIdx])
    }
    const ia = [...active][0]
    const ib = [...active][1]
    const ea = v.edges[ia]
    const eb = v.edges[ib]
    if (!ea || !eb) continue
    const fa = ea.a === v ? ea.b : ea.a
    const fb = eb.a === v ? eb.b : eb.a
    const norm2 = (x: number, y: number) => {
      const l = Math.hypot(x, y) || 1
      return { x: x / l, y: y / l }
    }
    const dA = norm2(v.px - fa.px, v.py - fa.py) // travel INTO the switch on branch A
    const dB = norm2(fb.px - v.px, fb.py - v.py) // travel OUT of the switch on branch B
    const nA = { x: -dA.y, y: dA.x }
    const nB = { x: -dB.y, y: dB.x }
    const straightPair = Math.abs(nA.x - nB.x) < 1e-6 && Math.abs(nA.y - nB.y) < 1e-6
    ctx.strokeStyle = THEME.rail
    ctx.lineWidth = 1.5
    for (const side of [-1.7, 1.7]) {
      const bax = v.px - dA.x * (CELL / 2) + nA.x * side
      const bay = v.py - dA.y * (CELL / 2) + nA.y * side
      const mx = straightPair ? v.px + nA.x * side : v.px + (nA.x + nB.x) * side
      const my = straightPair ? v.py + nA.y * side : v.py + (nA.y + nB.y) * side
      const bbx = v.px + dB.x * (CELL / 2) + nB.x * side
      const bby = v.py + dB.y * (CELL / 2) + nB.y * side
      ctx.beginPath()
      ctx.moveTo(bax, bay)
      ctx.lineTo(mx, my)
      ctx.lineTo(bbx, bby)
      ctx.stroke()
    }
    // sleepers on both open branches inside the tile (same rhythm)
    ctx.strokeStyle = THEME.tie
    ctx.lineWidth = 2.6
    for (const [far, dd] of [[fa, dA], [fb, dB]] as const) {
      const nn = { x: -dd.y, y: dd.x }
      for (const d of [5, 9]) {
        const cx = v.px - dd.x * d
        const cy = v.py - dd.y * d
        ctx.beginPath()
        ctx.moveTo(cx - nn.x * 4.2, cy + nn.y * 4.2)
        ctx.lineTo(cx + nn.x * 4.2, cy - nn.y * 4.2)
        ctx.stroke()
      }
    }
  }

  // robots (interpolated positions)
  for (const r of engine.robots) {
    if (r.dead) continue
    // interpolate from previous tick position
    const p = r.renderPrev ?? engine.robotPixel(r)
    const cur = engine.robotPixel(r)
    const x = p.x + (cur.x - p.x) * alpha
    const y = p.y + (cur.y - p.y) * alpha
    const dx = cur.x - p.x
    const dy = cur.y - p.y
    const len = Math.hypot(dx, dy) || 1
    drawRobot(ctx, r, x, y, dx / len, dy / len, alpha, engine.time)
  }

  // sparks
  for (const s of engine.sparks) {
    const a = Math.max(0, s.life / s.maxLife)
    ctx.fillStyle = `hsla(${s.hue},95%,${55 + 20 * a}%,${a})`
    ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size)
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

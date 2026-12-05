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
  if (!TILESET) TILESET = bakeTileset()
  for (const v of level.vertices) {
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
    ctx.drawImage(TILESET, id * 24 * TILE_K, 0, 24 * TILE_K, 24 * TILE_K, v.px - 12, v.py - 12, 24, 24)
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

// ---- CANONICAL TILESET (C64 charset model) ----
// All tiles are 24x24 board px, baked at TILE_K resolution. Connections at
// FIXED offsets (centre ±1.7 on each tile edge) => adjacent tiles always
// connect. Sleepers at 4/12/20 => uniform 8px rhythm forever (24 % 8 == 0).
const TILE_K = 4
let TILESET: HTMLCanvasElement | null = null

function drawStraightTile(ctx: CanvasRenderingContext2D, vertical: boolean, station: boolean) {
  ctx.strokeStyle = THEME.bed
  ctx.lineWidth = 7
  ctx.beginPath()
  if (vertical) { ctx.moveTo(12, 0); ctx.lineTo(12, 24) } else { ctx.moveTo(0, 12); ctx.lineTo(24, 12) }
  ctx.stroke()
  ctx.strokeStyle = THEME.rail
  ctx.lineWidth = 1.5
  const a0 = station ? 10 : 0
  for (const s of [-1.7, 1.7]) {
    ctx.beginPath()
    if (vertical) { ctx.moveTo(12 + s, a0); ctx.lineTo(12 + s, 24 - a0) } else { ctx.moveTo(a0, 12 + s); ctx.lineTo(24 - a0, 12 + s) }
    ctx.stroke()
  }
  // no sleepers on straights — clean double rails, matching the corner tiles
}

function drawCornerTile(ctx: CanvasRenderingContext2D, d1: Pt, d2: Pt, station: boolean) {
  const c = { x: 12, y: 12 }
  const perpToward = (u: Pt, toward: Pt) => {
    const p = { x: -u.y, y: u.x }
    return p.x * toward.x + p.y * toward.y > 0 ? p : { x: -p.x, y: -p.y }
  }
  const p1 = perpToward(d1, d2)
  const p2 = perpToward(d2, d1)
  const IP = { x: c.x + (p1.x + p2.x) * 1.7, y: c.y + (p1.y + p2.y) * 1.7 }
  ctx.strokeStyle = THEME.bed
  ctx.lineWidth = 7
  for (const d of [d1, d2]) {
    ctx.beginPath()
    ctx.moveTo(c.x, c.y)
    ctx.lineTo(c.x + d.x * 12, c.y + d.y * 12)
    ctx.stroke()
  }
  ctx.strokeStyle = THEME.rail
  ctx.lineWidth = 1.5
  // inner rail of each arm: edge midpoint -> inner corner point (or the
  // depot trim for stations)
  for (const [d, p] of [
    [d1, p1],
    [d2, p2],
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(c.x + d.x * 12 + p.x * 1.7, c.y + d.y * 12 + p.y * 1.7)
    if (station) ctx.lineTo(c.x + d.x * 10 + p.x * 1.7, c.y + d.y * 10 + p.y * 1.7)
    else ctx.lineTo(IP.x, IP.y)
    ctx.stroke()
  }
  if (station) return
  // outer rails: straight to the tangent points, quarter-arc between them
  for (const p of [p1, p2]) {
    ctx.beginPath()
    ctx.moveTo(c.x + (p === p1 ? d1 : d2).x * 12 - p.x * 1.7, c.y + (p === p1 ? d1 : d2).y * 12 - p.y * 1.7)
    ctx.lineTo(IP.x - p.x * 3.4, IP.y - p.y * 3.4)
    ctx.stroke()
  }
  const T1 = { x: IP.x - p1.x * 3.4, y: IP.y - p1.y * 3.4 }
  const T2 = { x: IP.x - p2.x * 3.4, y: IP.y - p2.y * 3.4 }
  const a1 = Math.atan2(T1.y - IP.y, T1.x - IP.x)
  const a2 = Math.atan2(T2.y - IP.y, T2.x - IP.x)
  let diff = a2 - a1
  while (diff > Math.PI) diff -= 2 * Math.PI
  while (diff < -Math.PI) diff += 2 * Math.PI
  ctx.beginPath()
  ctx.arc(IP.x, IP.y, 3.4, a1, a2, diff < 0)
  ctx.stroke()
}

function bakeTileset(): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = 13 * 24 * TILE_K
  cv.height = 24 * TILE_K
  const ctx = cv.getContext('2d')!
  const at = (i: number, fn: () => void) => {
    ctx.save()
    ctx.setTransform(TILE_K, 0, 0, TILE_K, i * 24 * TILE_K, 0)
    fn()
    ctx.restore()
  }
  at(0, () => drawStraightTile(ctx, false, false))
  at(1, () => drawStraightTile(ctx, true, false))
  const corners: [Pt, Pt][] = [
    [DIRS.N, DIRS.E],
    [DIRS.E, DIRS.S],
    [DIRS.S, DIRS.W],
    [DIRS.W, DIRS.N],
  ]
  corners.forEach(([d1, d2], k) => at(2 + k, () => drawCornerTile(ctx, d1, d2, false)))
  at(6, () => {
    drawStraightTile(ctx, false, false)
    drawStraightTile(ctx, true, false)
  })
  at(7, () => drawStraightTile(ctx, false, true))
  at(8, () => drawStraightTile(ctx, true, true))
  corners.forEach(([d1, d2], k) => at(9 + k, () => drawCornerTile(ctx, d1, d2, true)))
  return cv
}

// ---- Y-TILE ATLAS (REVOLVE generator model) ----
// 12 canonical 24x24 tiles: 4 arm classes (which 3 of N/E/S/W are present)
// x 3 closed arms. Connections run centre -> edge midpoints, the joint is
// mitered at the centre with INTERIOR normals (inner rail meets inner rail).
type Pt = { x: number; y: number }
const DIRS: Record<string, Pt> = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } }
const nrmKey = (x: number, y: number): string => {
  const l = Math.hypot(x, y) || 1
  const ux = x / l
  const uy = y / l
  if (uy < -0.5) return 'N'
  if (ux > 0.5) return 'E'
  if (uy > 0.5) return 'S'
  return 'W'
}
const Y_CLASSES = ['ENW', 'ENS', 'NSW', 'ESW'] // 3-of-4 arm sets (sorted)
const Y_CLASS: Record<string, number> = {}
Y_CLASSES.forEach((c, i) => (Y_CLASS[c] = i))
const Y_INDEX: Record<string, number> = {}
for (let ci = 0; ci < 4; ci++) for (let k = 0; k < 3; k++) Y_INDEX[Y_CLASSES[ci] + k] = ci * 3 + k

/** merged-Y rails + sleepers between two arms, centred at (cx,cy) — interior normals.
 *  closed (optional): the blocked arm's direction — gets a bare bed + end tie. */
function drawYMerged(ctx: CanvasRenderingContext2D, cx: number, cy: number, farA: Pt, farB: Pt, closed?: Pt) {
  // full-tile bed plate: the switch tile reads as solid track bed (never a
  // hole to the raw mars ground), with deterministic speckles
  ctx.fillStyle = THEME.bed
  ctx.fillRect(cx - 12, cy - 12, 24, 24)
  const srnd = marsRng(Math.round(cx * 7 + cy * 13))
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = srnd() > 0.45 ? 'rgba(255,178,130,0.16)' : 'rgba(12,4,2,0.25)'
    ctx.fillRect(cx - 11 + srnd() * 22, cy - 11 + srnd() * 22, 1.3, 1.3)
  }
  if (closed) {
    // CLOSED arm: bare bed (the rail gap IS the signal) + an end tie with a
    // buffer beam at the tile boundary — the blocked route is unmistakable
    const nn = { x: -closed.y, y: closed.x }
    ctx.strokeStyle = THEME.tie
    ctx.lineWidth = 2.6
    for (const d of [5, 9]) {
      const px = cx + closed.x * d
      const py = cy + closed.y * d
      ctx.beginPath()
      ctx.moveTo(px - nn.x * 4.2, py + nn.y * 4.2)
      ctx.lineTo(px + nn.x * 4.2, py - nn.y * 4.2)
      ctx.stroke()
    }
    ctx.fillStyle = '#3a2418'
    ctx.fillRect(cx + closed.x * 10 - Math.abs(nn.x) * 2 - Math.abs(closed.x) * 1, cy + closed.y * 10 - Math.abs(nn.y) * 2 - Math.abs(closed.y) * 1, Math.abs(nn.x) * 4 + Math.abs(closed.x) * 2 + 1.2, Math.abs(nn.y) * 4 + Math.abs(closed.y) * 2 + 1.2)
  }
  const nrm = (x: number, y: number): Pt => {
    const l = Math.hypot(x, y) || 1
    return { x: x / l, y: y / l }
  }
  const dA = nrm(cx - farA.x, cy - farA.y) // travel INTO the switch along A
  const dB = nrm(farB.x - cx, farB.y - cy) // travel OUT along B
  let nA = { x: -dA.y, y: dA.x }
  let nB = { x: -dB.y, y: dB.x }
  if (nA.x * dB.x + nA.y * dB.y < 0) nA = { x: -nA.x, y: -nA.y } // point toward B
  if (nB.x * dA.x + nB.y * dA.y < 0) nB = { x: -nB.x, y: -nB.y } // point toward A
  const straight = Math.abs(nA.x - nB.x) < 1e-6 && Math.abs(nA.y - nB.y) < 1e-6
  // bed inside the tile (the static bed stops at the boundary)
  ctx.strokeStyle = THEME.bed
  ctx.lineWidth = 7
  for (const [far, dd] of [
    [farA, dA],
    [farB, dB],
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx - dd.x * 12, cy - dd.y * 12)
    ctx.stroke()
  }
  ctx.strokeStyle = THEME.rail
  ctx.lineWidth = 1.5
  for (const side of [-1.7, 1.7]) {
    const bax = cx - dA.x * 12 + nA.x * side
    const bay = cy - dA.y * 12 + nA.y * side
    const mx = straight ? cx + nA.x * side : cx + (nA.x + nB.x) * side
    const my = straight ? cy + nA.y * side : cy + (nA.y + nB.y) * side
    const bbx = cx + dB.x * 12 + nB.x * side
    const bby = cy + dB.y * 12 + nB.y * side
    ctx.beginPath()
    ctx.moveTo(bax, bay)
    ctx.lineTo(mx, my)
    ctx.lineTo(bbx, bby)
    ctx.stroke()
  }
  // sleepers on both open arms (5/9 px from the centre)
  ctx.strokeStyle = THEME.tie
  ctx.lineWidth = 2.6
  for (const [far, dd] of [
    [farA, dA],
    [farB, dB],
  ] as const) {
    const nn = { x: -dd.y, y: dd.x }
    for (const d of [5, 9]) {
      const px = cx - dd.x * d
      const py = cy - dd.y * d
      ctx.beginPath()
      ctx.moveTo(px - nn.x * 4.2, py + nn.y * 4.2)
      ctx.lineTo(px + nn.x * 4.2, py - nn.y * 4.2)
      ctx.stroke()
    }
  }
}

let Y_ATLAS: HTMLCanvasElement | null = null
function buildYAtlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = 12 * 24 * TILE_K
  cv.height = 24 * TILE_K
  const ctx = cv.getContext('2d')!
  for (let ci = 0; ci < 4; ci++) {
    const arms = Y_CLASSES[ci].split('') // the 3 present dirs
    const centre = { x: 12, y: 12 }
    for (let k = 0; k < 3; k++) {
      const closed = arms[k]
      const open = arms.filter((d) => d !== closed)
      ctx.save()
      ctx.setTransform(TILE_K, 0, 0, TILE_K, (ci * 3 + k) * 24 * TILE_K, 0)
      drawYMerged(
        ctx,
        centre.x,
        centre.y,
        { x: centre.x - DIRS[open[0]].x * 12, y: centre.y - DIRS[open[0]].y * 12 },
        { x: centre.x - DIRS[open[1]].x * 12, y: centre.y - DIRS[open[1]].y * 12 },
        DIRS[closed],
      )
      ctx.restore()
    }
  }
  return cv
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

  // junctions = CANONICAL TILES from the Y-ATLAS (the REVOLVE generator
  // model: one tile per (orientation, open-pair), connections run from the
  // tile CENTRE to the edge midpoints, joint mitered at the centre with
  // INTERIOR normals). The tile interior owns the junction; static rails
  // stop at the boundary. A committed robot renders its frozen pair.
  const yFallbacks: { j: (typeof level.junctions)[number]; pair: [number, number] }[] = []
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
    const arms = v.edges.map((e) => {
      const o = e.a === v ? e.b : e.a
      return nrmKey(o.px - v.px, o.py - v.py)
    })
    const cls = Y_CLASS[[...arms].sort().join('')]
    if (cls === undefined || new Set(arms).size !== 3) {
      yFallbacks.push({ j, pair: [...active] as [number, number] })
      continue
    }
    // closed arm = the present arm NOT in the active pair
    const closedArm = arms.find((d) => ![...active].some((i) => v.edges[i] && nrmKey(
      (v.edges[i].a === v ? v.edges[i].b : v.edges[i].a).px - v.px,
      (v.edges[i].a === v ? v.edges[i].b : v.edges[i].a).py - v.py,
    ) === d))
    if (!closedArm) {
      yFallbacks.push({ j, pair: [...active] as [number, number] })
      continue
    }
    // Y_INDEX is keyed by the closed arm's POSITION within the class string
    // (tiles were baked with closed = arms[k]); a letter key here used to
    // yield undefined -> drawImage(NaN) -> the tile silently never drew.
    const closedIdx = Y_CLASSES[cls].indexOf(closedArm)
    const idx = closedIdx < 0 ? undefined : Y_INDEX[Y_CLASSES[cls] + closedIdx]
    if (idx === undefined) {
      yFallbacks.push({ j, pair: [...active] as [number, number] })
      continue
    }
    if (!Y_ATLAS) Y_ATLAS = buildYAtlas()
    ctx.drawImage(Y_ATLAS, idx * 24 * TILE_K, 0, 24 * TILE_K, 24 * TILE_K, v.px - 12, v.py - 12, 24, 24)
  }
  // non-canonical junctions (should be none on the 108 boards): inline Y
  for (const { j, pair } of yFallbacks) {
    const v = j.vertex
    const ea = v.edges[pair[0]]
    const eb = v.edges[pair[1]]
    if (!ea || !eb) continue
    const fa = ea.a === v ? ea.b : ea.a
    const fb = eb.a === v ? eb.b : eb.a
    const third = v.edges.find((x) => x !== ea && x !== eb)
    let closedDir: Pt | undefined
    if (third) {
      const o = third.a === v ? third.b : third.a
      const kk = nrmKey(o.px - v.px, o.py - v.py)
      closedDir = DIRS[kk]
    }
    drawYMerged(ctx, v.px, v.py, { x: fa.px, y: fa.py }, { x: fb.px, y: fb.py }, closedDir)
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

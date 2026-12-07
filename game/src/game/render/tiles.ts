/** CANONICAL TILESET (split from render.ts verbatim): C64 charset model — one
 *  24x24 tile per object, connections at FIXED edge offsets, baked at TILE_K. */
import { THEME, chipIdle } from './palette'
import { fileReady, ASSETS } from './assets'
import { DIRS, Pt, roundRect } from './util'

export const TILE_K = 10 // vector tiles baked at 240px: always downsampled to the screen

function drawStraightTile(ctx: CanvasRenderingContext2D, vertical: boolean, station: boolean, railsOnly = false) {
  // SLEEPERS under the rails — switch-tie geometry (half 3.4, width 2.2,
  // same colour) at 12±5.2 and 12±9.8 PLUS one on the tile centre (12):
  // every track gets ties, INCLUDING the station rails
  ctx.strokeStyle = '#241407'
  ctx.lineWidth = 2.2
  ctx.lineCap = 'butt'
  // EVEN 4.8px pitch: gaps identical WITHIN the tile (4.8) and ACROSS the
  // seam ((24-21.6)+2.4 = 4.8)
  // railsOnly: skip the ties (the CROSS tile overlays two straights — two
  // tie sets at 90° read as a solid dark blob; one set + both rail sets)
  if (!railsOnly) for (const c of [2.4, 7.2, 12, 16.8, 21.6]) {
    ctx.beginPath()
    if (vertical) { ctx.moveTo(12 - 3.4, c); ctx.lineTo(12 + 3.4, c) } else { ctx.moveTo(c, 12 - 3.4); ctx.lineTo(c, 12 + 3.4) }
    ctx.stroke()
  }
  ctx.strokeStyle = THEME.rail
  ctx.lineWidth = 1.1
  for (const s of [-1.7, 1.7]) {
    ctx.beginPath()
    if (vertical) { ctx.moveTo(12 + s, 0); ctx.lineTo(12 + s, 24) } else { ctx.moveTo(0, 12 + s); ctx.lineTo(24, 12 + s) }
    ctx.stroke()
  }
}

function drawCornerTile(ctx: CanvasRenderingContext2D, d1: Pt, d2: Pt, station: boolean) {
  const c = { x: 12, y: 12 }
  // the elbow bend: inner rails meet at the inner point IP, outer rails run
  // to the tangent points of the quarter-arc r=3.4 centred at IP.
  const perpToward = (u: Pt, toward: Pt) => {
    const p = { x: -u.y, y: u.x }
    return p.x * toward.x + p.y * toward.y > 0 ? p : { x: -p.x, y: -p.y }
  }
  const p1 = perpToward(d1, d2)
  const p2 = perpToward(d2, d1)
  const IP = { x: c.x + (p1.x + p2.x) * 1.7, y: c.y + (p1.y + p2.y) * 1.7 }
  // arm ties: 2.4 / 7.2 from each seam — the straights' even 4.8 pitch
  // across both seams; station corners included (ties live under every
  // track).
  ctx.strokeStyle = '#241407'
  ctx.lineWidth = 2.2
  ctx.lineCap = 'butt'
  for (const d of [d1, d2]) {
    for (const dist of [9.6, 4.8]) {
      const tx = c.x + d.x * dist
      const ty = c.y + d.y * dist
      ctx.beginPath()
      ctx.moveTo(tx - d.y * 3.4, ty + d.x * 3.4)
      ctx.lineTo(tx + d.y * 3.4, ty - d.x * 3.4)
      ctx.stroke()
    }
  }
  // the bend tie: ONE radial tie on the bisector spanning the full track
  // band — passes under BOTH rails and protrudes 1.15 past each rail edge,
  // like a straight tie.
  {
    const sx = p1.x + p2.x
    const sy = p1.y + p2.y
    const l = Math.hypot(sx, sy) || 1
    const u = { x: -sx / l, y: -sy / l }
    // full straight-tie length (6.8) along the bisector: 1.7 inside the
    // inner rail to 5.1 out — protrudes 1.15 past each rail edge
    ctx.beginPath()
    ctx.moveTo(IP.x - u.x * 1.7, IP.y - u.y * 1.7)
    ctx.lineTo(IP.x + u.x * 5.1, IP.y + u.y * 5.1)
    ctx.stroke()
  }
  // each rail ONE continuous path with a tangent fillet at the joint
  // (arcTo): outer r=3.4 (vertex = the outer corner where the two edge rays
  // meet), inner r=1.7 — no miter, no butt-cap gap.
  ctx.strokeStyle = THEME.rail
  ctx.lineWidth = 1.1
  const IA = { x: c.x + d1.x * 12 + p1.x * 1.7, y: c.y + d1.y * 12 + p1.y * 1.7 }
  const IB = { x: c.x + d2.x * 12 + p2.x * 1.7, y: c.y + d2.y * 12 + p2.y * 1.7 }
  ctx.beginPath()
  ctx.moveTo(IA.x, IA.y)
  ctx.arcTo(IP.x, IP.y, IB.x, IB.y, 1.7)
  ctx.lineTo(IB.x, IB.y)
  ctx.stroke()
  const OA = { x: c.x + d1.x * 12 - p1.x * 1.7, y: c.y + d1.y * 12 - p1.y * 1.7 }
  const OB = { x: c.x + d2.x * 12 - p2.x * 1.7, y: c.y + d2.y * 12 - p2.y * 1.7 }
  const OC = { x: IP.x - (p1.x + p2.x) * 3.4, y: IP.y - (p1.y + p2.y) * 3.4 }
  ctx.beginPath()
  ctx.moveTo(OA.x, OA.y)
  ctx.arcTo(OC.x, OC.y, OB.x, OB.y, 3.4)
  ctx.lineTo(OB.x, OB.y)
  ctx.stroke()
}

/** STATION palette icon: the in-game station tile (FULL straight track) with
 *  the chip plate on the FAR face — AWAY from the entry edge, exactly like the
 *  in-game nameplate (mounted opposite the entrance). The EMPTY side of the
 *  plate faces the entry rails, so the entry direction still reads clearly. */
export function bakeStationIcon(entry: 'N' | 'E' | 'S' | 'W'): HTMLCanvasElement {
  const d: Pt = entry === 'N' ? DIRS.N : entry === 'E' ? DIRS.E : entry === 'S' ? DIRS.S : DIRS.W
  const cv = document.createElement('canvas')
  cv.width = 24 * TILE_K
  cv.height = 24 * TILE_K
  const ctx = cv.getContext('2d')!
  ctx.setTransform(TILE_K, 0, 0, TILE_K, 0, 0)
  drawStraightTile(ctx, entry === 'N' || entry === 'S', true)
  // FAR-face rule from the game renderer (8.4px opposite the entrance),
  // pulled to 7.4 so the plate stays inside the icon tile
  const cx = 12 - d.x * 7.4
  const cy = 12 - d.y * 7.4
  ctx.fillStyle = chipIdle(210)
  roundRect(ctx, cx - 3.8, cy - 3.8, 7.6, 7.6, 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(10,6,3,0.75)'
  ctx.lineWidth = 1
  ctx.stroke()
  return cv
}

export function bakeTileset(): HTMLCanvasElement {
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
    // BOTH tie ladders: E-W vertical ties + N-S horizontal ties — the C64
    // '#' look. (The 50gj railsOnly experiment fought the boundary-vert
    // bug, fixed properly in 50gt; the perpendicular set is what the
    // vertical track needs — without it the N-S rails run bare.)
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
// PURE C64: rails only — the closed arm is a gap; bed comes from per-edge.
/** lazy TILESET selection: the real PNG file once it loads (content-verified),
 *  the runtime bake as the fallback — the exact conditions buildStatic used */
let TILESET: CanvasImageSource | null = null
export function ensureTileset(): CanvasImageSource {
  if (fileReady(ASSETS.tileset)) TILESET = ASSETS.tileset
  else if (!TILESET) TILESET = bakeTileset()
  return TILESET!
}

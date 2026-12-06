/** JUNCTION Y-ATLAS (split from render.ts verbatim): the canonical Y tile
 *  classes, the merged-Y rail drawing and the runtime atlas bake. */
import type { Junction } from '../level'
import { TILE_K } from './tiles'
import { THEME } from './palette'
import { fileReady, ASSETS } from './assets'
import { DIRS, Pt } from './util'

export const Y_CLASSES = ['ENW', 'ENS', 'NSW', 'ESW'] // 3-of-4 arm sets (sorted)
export const Y_CLASS: Record<string, number> = {}
Y_CLASSES.forEach((c, i) => (Y_CLASS[c] = i))
export const Y_INDEX: Record<string, number> = {}
for (let ci = 0; ci < 4; ci++) for (let k = 0; k < 3; k++) Y_INDEX[Y_CLASSES[ci] + k] = ci * 3 + k

/** merged-Y rails between the two OPEN arms, centred at (cx,cy).
 *  oA/oB: OUTWARD unit directions of the open arms (toward the tile edges) —
 *  ONE convention for both arms (the old mixed into/out convention mirrored
 *  arm B, so the split pointed at the closed/empty side). PURE C64: rails
 *  only — the closed arm is simply a gap; the ballast comes from the
 *  per-edge layer. The joint is mitered at the centre with INTERIOR normals,
 *  the same IP math as the corner tiles (offset ±1.7), so all tiles connect
 *  by construction. */
export function drawYMerged(ctx: CanvasRenderingContext2D, cx: number, cy: number, oA: Pt, oB: Pt, oC?: Pt) {
  let nA = { x: -oA.y, y: oA.x } // perpendicular of A...
  if (nA.x * oB.x + nA.y * oB.y < 0) nA = { x: -nA.x, y: -nA.y } // ...pointing TOWARD arm B
  let nB = { x: -oB.y, y: oB.x }
  if (nB.x * oA.x + nB.y * oA.y < 0) nB = { x: -nB.x, y: -nB.y } // ...pointing TOWARD arm A
  const straight = oA.x * oB.x + oA.y * oB.y < -0.5 // opposite arms: straight through
  const bn = straight ? nA : nB // across the centre the side flips for a straight pair

  // BED UNDER THE RAILS (switch tiles only): a dark soil channel that
  // FOLLOWS the track centreline — the d34d97f shape (centre stroke under
  // the rails), NOT a full-tile slab (never wanted). Warm dark brown,
  // clearly darker than the texture but never black; the grain reads through.
  // ALL THREE arms get the channel: the two open ones under the rails AND
  // the CLOSED branch (rails only gap there) — the dark channel is what
  // tells the player the route continues that way once the switch is
  // thrown; bare texture read as "no way through".
  // OPAQUE warm brown (never black): a translucent channel would stack
  // darker where the arm strokes overlap at the joint. Each arm is stroked
  // separately with a BUTT cap so the bed ends FLUSH at the tile edge —
  // round caps bulged half-discs of soil onto the neighbouring tiles (the
  // blobs). A filled disc at the centre rounds the joint. Width 6.4px:
  // the soil rim shows LESS past the rails than the tie ends do (ties
  // reach ±3.4), per the user.
  ctx.strokeStyle = '#4a331d'
  ctx.fillStyle = '#4a331d'
  ctx.lineWidth = 4.8
  ctx.lineCap = 'butt'
  for (const o of [oA, oB, oC] as const) {
    if (!o) continue
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + o.x * 12, cy + o.y * 12)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(cx, cy, 2.4, 0, Math.PI * 2)
  ctx.fill()

  // ROTATOR HUB (the revolve turntable cue): a round plate centred on the
  // switch's centre point — flat disc, two-tone NW-lit rim, four lug bolts
  // on the diagonals, centre axle. Perfectly symmetric (no offset shadow
  // blob); reads as "this element rotates" like revolve's rotator tiles.
  ctx.fillStyle = '#4e3318'
  ctx.beginPath()
  ctx.arc(cx, cy, 4.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#6d4b26'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.arc(cx, cy, 4.1, Math.PI * 0.75, Math.PI * 1.85) // lit NW rim
  ctx.stroke()
  ctx.strokeStyle = '#2a180b'
  ctx.beginPath()
  ctx.arc(cx, cy, 4.1, Math.PI * 1.85, Math.PI * 2.75) // shaded SE rim
  ctx.stroke()
  for (const k of [0, 1, 2, 3]) {
    const a = Math.PI / 4 + (k * Math.PI) / 2
    const lx = cx + Math.cos(a) * 2.7
    const ly = cy + Math.sin(a) * 2.7
    ctx.fillStyle = '#241407'
    ctx.beginPath()
    ctx.arc(lx, ly, 0.8, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,214,170,0.45)' // bolt glint, NW
    ctx.beginPath()
    ctx.arc(lx - 0.25, ly - 0.25, 0.3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#1c1108'
  ctx.beginPath()
  ctx.arc(cx, cy, 0.95, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,222,180,0.6)'
  ctx.beginPath()
  ctx.arc(cx - 0.3, cy - 0.3, 0.32, 0, Math.PI * 2)
  ctx.fill()

  // C64 SLEEPERS: sparse brown ties under the open track — the switch
  // tile's distinguishing feature (plain straight/corner tiles stay bare).
  // Two ties per open arm, rails drawn ON TOP of them; the closed arm keeps
  // its pure rail gap. Drawn under the rails, so they never read as bars.
  // Mid warm brown: clearly visible ON the dark bed (a near-black tie would
  // vanish into it).
  // Ties DARKER than the bed (#664422); length back to the long-standing
  // half 3.4 — the +2px-per-side experiment read as massively longer on
  // screen (~4x display scale) and was reverted.
  ctx.strokeStyle = '#241407'
  ctx.lineWidth = 2.2
  ctx.lineCap = 'butt'
  const tie = (d: Pt, dist: number) => {
    const tx = cx + d.x * dist
    const ty = cy + d.y * dist
    const half = 3.4
    ctx.beginPath()
    ctx.moveTo(tx - d.y * half, ty + d.x * half)
    ctx.lineTo(tx + d.y * half, ty - d.x * half)
    ctx.stroke()
  }
  tie(oA, 5.2)
  tie(oA, 9.8)
  tie(oB, 5.2)
  tie(oB, 9.8)

  // switch rails: THE SAME light metallic steel as every other rail —
  // always referenced from THEME so plain and switch rails can never drift
  // into two different colours again
  ctx.strokeStyle = THEME.rail
  ctx.lineWidth = 1.1
  if (straight) {
    for (const side of [-1.7, 1.7]) {
      const ax = cx + oA.x * 12 + nA.x * side
      const ay = cy + oA.y * 12 + nA.y * side
      const bx = cx + oB.x * 12 + bn.x * side
      const by = cy + oB.y * 12 + bn.y * side
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.lineTo(cx + nA.x * side, cy + nA.y * side)
      ctx.lineTo(bx, by)
      ctx.stroke()
    }
  } else {
    // TURNING SWITCH = REAL ARC, exactly the corner-tile geometry: the
    // inner rails meet at the inner point IP, the outer rails run to the
    // tangent points, and a quarter-arc (radius 3.4, centred at IP) closes
    // the curve — the same bend as every plain corner tile on the board.
    const IP = { x: cx + (nA.x + nB.x) * 1.7, y: cy + (nA.y + nB.y) * 1.7 }
    for (const [o, n] of [[oA, nA], [oB, nB]] as const) {
      // inner rail: edge midpoint -> inner point
      ctx.beginPath()
      ctx.moveTo(cx + o.x * 12 + n.x * 1.7, cy + o.y * 12 + n.y * 1.7)
      ctx.lineTo(IP.x, IP.y)
      ctx.stroke()
      // outer rail: edge midpoint -> tangent point
      ctx.beginPath()
      ctx.moveTo(cx + o.x * 12 - n.x * 1.7, cy + o.y * 12 - n.y * 1.7)
      ctx.lineTo(IP.x - n.x * 3.4, IP.y - n.y * 3.4)
      ctx.stroke()
    }
    const T1 = { x: IP.x - nA.x * 3.4, y: IP.y - nA.y * 3.4 }
    const T2 = { x: IP.x - nB.x * 3.4, y: IP.y - nB.y * 3.4 }
    const a1 = Math.atan2(T1.y - IP.y, T1.x - IP.x)
    const a2 = Math.atan2(T2.y - IP.y, T2.x - IP.x)
    let diff = a2 - a1
    while (diff > Math.PI) diff -= 2 * Math.PI
    while (diff < -Math.PI) diff += 2 * Math.PI
    ctx.beginPath()
    ctx.arc(IP.x, IP.y, 3.4, a1, a2, diff < 0)
    ctx.stroke()
  }
}
// per-junction cached geometry (arm keys + Y class) — computed once
export const JGEO = new Map<Junction, { arms: string[]; cls: number | undefined; distinct: boolean }>()
// reusable fallback-entry pool (fallbacks should never fire on real boards;
// four slots are ample and the objects are never reallocated)
const FALLBACK_POOL: { j: Junction; pair: [number, number] }[] = Array.from({ length: 4 }, () => ({ j: null as unknown as Junction, pair: [0, 0] as [number, number] }))
let fallbackN = 0
export function pushFallback(j: Junction, p0: number, p1: number) {
  const e = FALLBACK_POOL[fallbackN] ?? FALLBACK_POOL[FALLBACK_POOL.length - 1]
  e.j = j
  e.pair[0] = p0
  e.pair[1] = p1
  if (fallbackN < FALLBACK_POOL.length) fallbackN++
}

export function buildYAtlas(): HTMLCanvasElement {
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
      drawYMerged(ctx, centre.x, centre.y, DIRS[open[0]], DIRS[open[1]], DIRS[closed])
      ctx.restore()
    }
  }
  return cv
}
/** lazy Y-ATLAS selection: the real PNG file once it loads, the runtime bake
 *  as the fallback — the exact conditions the frame loop used */
let Y_ATLAS_MOVED: CanvasImageSource | null = null
export function ensureYAtlas(): CanvasImageSource {
  if (fileReady(ASSETS.yatlas)) Y_ATLAS_MOVED = ASSETS.yatlas
  else if (!Y_ATLAS_MOVED) Y_ATLAS_MOVED = buildYAtlas()
  return Y_ATLAS_MOVED!
}

/** fallback bookkeeping used by the frame loop (module-private state) */
export function resetFallbacks() {
  fallbackN = 0
}
export function fallbackCount(): number {
  return fallbackN
}
export function fallbackAt(i: number) {
  return FALLBACK_POOL[i]
}

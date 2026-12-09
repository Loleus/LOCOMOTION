/** JUNCTION Y-ATLAS (split from render.ts verbatim): the canonical Y tile
 *  classes, the merged-Y rail drawing and the runtime atlas bake. */
import type { Junction } from '../level'
import { TILE_K } from './tiles'
import { THEME } from './palette'
import { fileReady, ASSETS } from './assets'
import { DIRS, Pt } from './util'
import { drawTrackCurve } from './trackCurve'

export const Y_CLASSES = ['ENW', 'ENS', 'NSW', 'ESW'] // 3-of-4 arm sets (sorted)
export const Y_CLASS: Record<string, number> = {}
Y_CLASSES.forEach((c, i) => (Y_CLASS[c] = i))
export const Y_INDEX: Record<string, number> = {}
for (let ci = 0; ci < 4; ci++) for (let k = 0; k < 3; k++) Y_INDEX[Y_CLASSES[ci] + k] = ci * 3 + k

/** merged-Y rails between the two OPEN arms, centred at (cx,cy).
 *  oA/oB: OUTWARD unit directions of the open arms (toward the tile edges),
 *  ONE convention for both arms. PURE C64: rails
 *  only — the closed arm is simply a gap; the ballast comes from the
 *  per-edge layer. A curved pair uses the same quarter-circle as corner
 *  tiles; the alternate Y route is dimmed and a four-way switch stays straight. */
export function drawYMerged(ctx: CanvasRenderingContext2D, cx: number, cy: number, oA: Pt, oB: Pt, oC?: Pt, oD?: Pt, stem?: Pt) {
  const straight = oA.x * oB.x + oA.y * oB.y < -0.5
  // Bright rails show the only traversable connection; dim rails preview
  // the alternate setting without permitting a turn on a four-way switch.
  // A three-arm switch has a common stem. Show its alternate route as
  // subdued rails beneath the active route, so the tile reads as a Y while
  // the bright uninterrupted rails identify the selected path.
  if (stem && oC && !oD) {
    ctx.save()
    ctx.globalAlpha *= 0.32
    drawYMerged(ctx, cx, cy, stem, oC)
    ctx.restore()
  }
  // Four-way switches also preview the other straight track in the same
  // subdued style. Only the bright pair is traversable in the current state.
  if (oC && oD) {
    ctx.save()
    ctx.globalAlpha *= 0.32
    drawYMerged(ctx, cx, cy, oC, oD)
    ctx.restore()
  }
  for (const d of [stem || oD ? undefined : oC]) {
    if (!d) continue
    ctx.strokeStyle = '#241407'; ctx.lineWidth = 2.2
    ctx.beginPath(); ctx.moveTo(cx + d.x * 9.6 - d.y * 3.4, cy + d.y * 9.6 + d.x * 3.4)
    ctx.lineTo(cx + d.x * 9.6 + d.y * 3.4, cy + d.y * 9.6 - d.x * 3.4); ctx.stroke()
    ctx.strokeStyle = THEME.rail; ctx.lineWidth = 1.1
    for (const side of [-1.7, 1.7]) {
      ctx.beginPath(); ctx.moveTo(cx + d.x * 12 - d.y * side, cy + d.y * 12 + d.x * side)
      ctx.lineTo(cx + d.x * 8 - d.y * side, cy + d.y * 8 + d.x * side); ctx.stroke()
    }
  }
  if (!straight) {
    drawTrackCurve(ctx, cx, cy, oA, oB)
  } else {
    ctx.strokeStyle = '#241407'; ctx.lineWidth = 2.2
    for (const dist of [-9.6, -4.8, 0, 4.8, 9.6]) {
      ctx.beginPath(); ctx.moveTo(cx + oA.x * dist - oA.y * 3.4, cy + oA.y * dist + oA.x * 3.4)
      ctx.lineTo(cx + oA.x * dist + oA.y * 3.4, cy + oA.y * dist - oA.x * 3.4); ctx.stroke()
    }
    ctx.strokeStyle = THEME.rail; ctx.lineWidth = 1.1
    for (const side of [-1.7, 1.7]) {
      ctx.beginPath(); ctx.moveTo(cx - oA.x * 12 - oA.y * side, cy - oA.y * 12 + oA.x * side)
      ctx.lineTo(cx + oA.x * 12 - oA.y * side, cy + oA.y * 12 + oA.x * side); ctx.stroke()
    }
  }
}
// per-junction cached geometry (arm keys + Y class) — computed once
export const JGEO = new Map<Junction, { arms: string[]; cls: number | undefined; distinct: boolean }>()
// Reused draw entries: up to 80 tile centres per board.
const FALLBACK_POOL: { j: Junction; pair: [number, number] }[] = Array.from({ length: 128 }, () => ({ j: null as unknown as Junction, pair: [0, 0] as [number, number] }))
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
      const stem = arms.includes('N') && arms.includes('S') ? 'N' : 'W'
      const shownStem = open.includes(stem) ? DIRS[stem] : undefined
      drawYMerged(ctx, centre.x, centre.y, DIRS[open[0]], DIRS[open[1]], DIRS[closed], undefined, shownStem)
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

/** JUNCTION Y-ATLAS (split from render.ts verbatim): the canonical Y tile
 *  classes, the merged-Y rail drawing and the runtime atlas bake. */
import type { Junction } from '../level'
import { TILE_K } from './tiles'
import { THEME, SLEEPER_COLOR } from './palette'
import { fileReady, ASSETS } from './assets'
import { DIRS, Pt } from './util'
import { drawTrackCurve } from './trackCurve'

export const Y_CLASSES = ['ENW', 'ENS', 'NSW', 'ESW'] // 3-of-4 arm sets (sorted)
export const Y_CLASS: Record<string, number> = {}
Y_CLASSES.forEach((c, i) => (Y_CLASS[c] = i))
export const Y_INDEX: Record<string, number> = {}
for (let ci = 0; ci < 4; ci++) for (let k = 0; k < 3; k++) Y_INDEX[Y_CLASSES[ci] + k] = ci * 3 + k

// Cache rails-only ghost tiles. Alpha fades to full opacity at the tile edge,
// so ghost rails join adjacent solid rails without a visible colour seam.
const ghostTiles = new Map<string, HTMLCanvasElement>()
function ghostTile(a: Pt, b: Pt): HTMLCanvasElement {
  const key = `${a.x},${a.y}:${b.x},${b.y}`
  const cached = ghostTiles.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  const size = 24 * TILE_K
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  g.scale(TILE_K, TILE_K)
  drawYMerged(g, 12, 12, a, b, undefined, undefined, undefined, true)
  const image = g.getImageData(0, 0, size, size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const distance = Math.min(x + 0.5, y + 0.5, size - x - 0.5, size - y - 0.5) / TILE_K
    const t = Math.min(1, distance / 5)
    const smooth = t * t * (3 - 2 * t)
    const i = (y * size + x) * 4 + 3
    image.data[i] = Math.round(image.data[i] * (1 - 0.24 * smooth))
  }
  g.putImageData(image, 0, 0)
  ghostTiles.set(key, canvas)
  return canvas
}

/** merged-Y rails between the two OPEN arms, centred at (cx,cy).
 *  oA/oB: OUTWARD unit directions of the open arms (toward the tile edges),
 *  ONE convention for both arms. PURE C64: rails
 *  only — the closed arm is simply a gap; the ballast comes from the
 *  per-edge layer. A curved pair uses the same quarter-circle as corner
 *  tiles; the alternate route has no sleepers and fades at the tile edges. */
export function drawYMerged(ctx: CanvasRenderingContext2D, cx: number, cy: number, oA: Pt, oB: Pt, oC?: Pt, oD?: Pt, stem?: Pt, ghost = false) {
  const straight = oA.x * oB.x + oA.y * oB.y < -0.5
  // Alternate rails are slightly transparent inside the tile and fully
  // opaque at its edges. Only the selected route has sleepers.
  if (stem && oC && !oD) {
    ctx.save()
    ctx.drawImage(ghostTile(stem, oC), cx - 12, cy - 12, 24, 24)
    ctx.restore()
  }
  // Four-way switches show the alternate straight route without sleepers.
  if (oC && oD) {
    ctx.save()
    ctx.drawImage(ghostTile(oC, oD), cx - 12, cy - 12, 24, 24)
    ctx.restore()
  }
  for (const d of [stem || oD ? undefined : oC]) {
    if (!d) continue

    ctx.strokeStyle = THEME.rail; ctx.lineWidth = 1.1
    for (const side of [-1.7, 1.7]) {
      ctx.beginPath(); ctx.moveTo(cx + d.x * 12 - d.y * side, cy + d.y * 12 + d.x * side)
      ctx.lineTo(cx + d.x * 8 - d.y * side, cy + d.y * 8 + d.x * side); ctx.stroke()
    }
  }
  if (!straight) {
    drawTrackCurve(ctx, cx, cy, oA, oB, !ghost)
  } else {
    ctx.strokeStyle = SLEEPER_COLOR; ctx.lineWidth = 2.2
    if (!ghost) for (const dist of [-9.6, -4.8, 0, 4.8, 9.6]) {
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

/** Shared route renderer used by gameplay and the editor's live tile previews.
 *  It preserves the selected pair, alternate ghost route and common stem. */
export function drawJunctionPair(ctx: CanvasRenderingContext2D, j: Junction, pair: readonly [number, number]) {
  const v = j.vertex
  const ea = v.edges[pair[0]]
  const eb = v.edges[pair[1]]
  if (!ea || !eb) return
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
  const stemIdx = v.deg === 3 ? j.pairings[0].find(i => j.pairings[1].includes(i)) : undefined
  const stem = stemIdx === undefined ? undefined : arm(v.edges[stemIdx])
  drawYMerged(ctx, v.px, v.py, outU(fa), outU(fb), arm(closed[0]), arm(closed[1]), stem)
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

import type { LevelGraph, Vertex, Edge } from '../level'

// Sample the ground once per image, then use a uniform opaque colour. This
// keeps the board's palette while hiding its decorative pattern under rails.
const colors = new WeakMap<HTMLImageElement, string>()
export function trackBedColor(image: HTMLImageElement | null, fallback: string): string {
  if (!image) return fallback
  const cached = colors.get(image)
  if (cached) return cached
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0, 1, 1)
    const rgb = ctx.getImageData(0, 0, 1, 1).data
    const result = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
    colors.set(image, result)
    return result
  } catch { return fallback }
}

/** Fine deterministic grain in the ground's average colour, not the board
 * image. Keep variation low so the track bed blends into each theme. */
export function trackBedTexture(ctx: CanvasRenderingContext2D, image: HTMLImageElement | null, fallback: string): CanvasPattern | string {
  const color = trackBedColor(image, fallback)
  if (!image) return color
  const match = color.match(/^rgb\((\d+),(\d+),(\d+)\)$/)
  if (!match) return color
  const rgb = match.slice(1).map(Number)
  const tile = document.createElement('canvas')
  tile.width = tile.height = 64
  const g = tile.getContext('2d')!
  const pixels = g.createImageData(64, 64)
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const n = ((x * 73 + y * 151 + x * y * 19) % 7) - 3
    const i = (y * 64 + x) * 4
    pixels.data[i] = rgb[0] + n; pixels.data[i+1] = rgb[1] + n; pixels.data[i+2] = rgb[2] + n; pixels.data[i+3] = 255
  }
  g.putImageData(pixels, 0, 0)
  return ctx.createPattern(tile, 'repeat') ?? color
}

// The solid station bed meets the inner edge of the depot, 5 px from the rail centre.
export const STATION_BED_HALF_WIDTH = 5

/** Paint the union of all possible track routes under the tile artwork. */
export function drawTrackBed(ctx: CanvasRenderingContext2D, level: LevelGraph, color: CanvasPattern | string, width = 8.4, stationWidth = 11) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'butt'
  const direction = (v: Vertex, e: Edge) => {
    const o = e.a === v ? e.b : e.a
    const dx = o.px - v.px, dy = o.py - v.py, len = Math.hypot(dx, dy) || 1
    return {x: dx / len, y: dy / len}
  }
  for (const v of level.vertices) {
    if (v.kx % 2 === 0 || v.ky % 2 === 0 || v.deg === 0) continue
    let pairs: [number, number][]
    if (v.junctionIdx >= 0) pairs = level.junctions[v.junctionIdx].pairings
    else if (v.deg === 2) pairs = [[0, 1]]
    else if (v.deg >= 4) pairs = [[0, 1], [2, 3]]
    else pairs = []
    if (!pairs.length) {
      const d = direction(v, v.edges[0])
      if (v.stationIdx >= 0) {
        // Widen both sides of this station tile, leaving the ordinary track
        // width untouched. The mask union keeps the edge joins seamless.
        if (Math.abs(d.x) >= Math.abs(d.y)) ctx.fillRect(v.px - 12, v.py - stationWidth / 2, 24, stationWidth)
        else ctx.fillRect(v.px - stationWidth / 2, v.py - 12, stationWidth, 24)
      }
      ctx.beginPath(); ctx.moveTo(v.px - 12*d.x, v.py - 12*d.y); ctx.lineTo(v.px + 12*d.x, v.py + 12*d.y); ctx.stroke()
      continue
    }
    for (const [i, j] of pairs) {
      if (i < 0 || j < 0 || !v.edges[i] || !v.edges[j]) continue
      const a = direction(v, v.edges[i]), b = direction(v, v.edges[j])
      ctx.beginPath()
      if (a.x*b.x + a.y*b.y < -0.5) {
        ctx.moveTo(v.px + 12*a.x, v.py + 12*a.y)
        ctx.lineTo(v.px + 12*b.x, v.py + 12*b.y)
      } else {
        const ox = v.px + 12*(a.x+b.x), oy = v.py + 12*(a.y+b.y)
        const start = Math.atan2(-b.y,-b.x), end = Math.atan2(-a.y,-a.x)
        ctx.arc(ox, oy, 12, start, end, b.x*a.y-b.y*a.x < 0)
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** Opaque core and a narrow blurred alpha fringe, composited as one union. */
export function drawFeatheredTrackBed(ctx: CanvasRenderingContext2D, level: LevelGraph, paint: CanvasPattern | string, scale: number) {
  const width = ctx.canvas.width, height = ctx.canvas.height
  const mask = document.createElement('canvas'); mask.width = width; mask.height = height
  const mg = mask.getContext('2d')!; mg.scale(scale, scale)
  drawTrackBed(mg, level, '#fff')
  const layer = document.createElement('canvas'); layer.width = width; layer.height = height
  const g = layer.getContext('2d')!
  g.filter = `blur(${0.8 * scale}px)`
  g.drawImage(mask, 0, 0)
  g.filter = 'none'
  g.scale(scale, scale)
  drawTrackBed(g, level, '#fff', 6.2, STATION_BED_HALF_WIDTH * 2)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = paint
  g.fillRect(0, 0, level.widthPx, level.heightPx)
  g.globalCompositeOperation = 'source-over'
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0); ctx.restore()
}

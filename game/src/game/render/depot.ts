import type { LevelGraph } from '../level'

// One upright sprite is shared by every station, independent of track direction.
const DEPOT_SIZE = 6.3
let sprite: HTMLCanvasElement | null = null
function depotSprite(): HTMLCanvasElement {
  if (sprite) return sprite
  const cv = document.createElement('canvas')
  cv.width = cv.height = 126
  const ctx = cv.getContext('2d')!
  ctx.scale(20, 20)
  ctx.fillStyle = '#635e5a'
  ctx.fillRect(0, 0, 6.3, 6.3)
  ctx.fillStyle = '#a69a8e'
  ctx.fillRect(0.3, 0.3, 5.7, 5.4)
  ctx.fillStyle = '#754342'
  ctx.fillRect(0.45, 1.2, 5.4, 4.4)
  ctx.fillStyle = '#793333'
  ctx.fillRect(0.2, 0.1, 5.9, 2.8)
  ctx.fillStyle = '#ae5951'
  ctx.fillRect(0.45, 0.2, 5.4, 0.7)
  ctx.fillStyle = '#e2c898'
  ctx.fillRect(1.6, 3.3, 0.8, 1.5)
  ctx.fillRect(3.9, 3.3, 0.8, 1.5)
  sprite = cv
  return cv
}

/** Horizontal tracks: above; vertical tracks: to the right. Never rotate the roof. */
export function depotPosition(dx: number, dy: number): { x: number; y: number } {
  return Math.abs(dx) >= Math.abs(dy) ? { x: -DEPOT_SIZE / 2, y: -11.3 } : { x: 5, y: -DEPOT_SIZE / 2 }
}

/** Overlay the same sprite alongside each station, without adding station tiles. */
export function drawStationDepots(ctx: CanvasRenderingContext2D, level: LevelGraph) {
  for (const station of level.stations) {
    const v = station.vertex
    if (v.edges.length !== 1) continue
    const e = v.edges[0], other = e.a === v ? e.b : e.a
    const { x, y } = depotPosition(other.px - v.px, other.py - v.py)
    ctx.drawImage(depotSprite(), v.px + x, v.py + y, DEPOT_SIZE, DEPOT_SIZE)
  }
}

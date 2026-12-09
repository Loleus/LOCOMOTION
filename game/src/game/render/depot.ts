import type { LevelGraph } from '../level'

// One shared sprite at the original 11.2 x 6.3 size, with its roof at the top.
export const DEPOT_WIDTH = 11.2
const WIDTH = DEPOT_WIDTH, HEIGHT = 6.3
let sprite: HTMLCanvasElement | null = null
function depotSprite(): HTMLCanvasElement {
  if (sprite) return sprite
  const cv = document.createElement('canvas')
  cv.width = 224; cv.height = 126
  const ctx = cv.getContext('2d')!
  ctx.scale(20, 20)
  ctx.translate(5.6, -5)
  ctx.fillStyle = '#635e5a'
  ctx.fillRect(-5.6, 5.0, 11.2, 6.3)
  ctx.fillStyle = '#a69a8e'
  ctx.fillRect(-5.1, 5.3, 10.2, 5.4)
  ctx.fillStyle = '#754342'
  ctx.fillRect(-4.8, 6.2, 9.6, 4.4)
  ctx.fillStyle = '#793333'
  ctx.fillRect(-5.2, 5.1, 10.4, 2.8)
  ctx.fillStyle = '#ae5951'
  ctx.fillRect(-4.8, 5.2, 9.6, 0.7)
  ctx.fillStyle = '#e2c898'
  ctx.fillRect(-2.5, 8.3, 1.3, 1.5)
  ctx.fillRect(1.2, 8.3, 1.3, 1.5)
  sprite = cv
  return cv
}

/** Sprite centre and clockwise rotation, relative to the station centre.
 *  Opposite track directions share a placement; the roof faces away from the rails. */
export function depotPlacement(dx: number, dy: number): { x: number; y: number; angle: number } {
  return Math.abs(dx) >= Math.abs(dy)
    ? { x: 0, y: -8.15, angle: 0 }
    : { x: 8.15, y: 0, angle: Math.PI / 2 }
}

/** Overlay the same sprite alongside each station, without adding station tiles. */
export function drawStationDepots(ctx: CanvasRenderingContext2D, level: LevelGraph) {
  for (const station of level.stations) {
    const v = station.vertex
    if (v.edges.length !== 1) continue
    const e = v.edges[0], other = e.a === v ? e.b : e.a
    const { x, y, angle } = depotPlacement(other.px - v.px, other.py - v.py)
    ctx.save()
    ctx.translate(v.px + x, v.py + y)
    ctx.rotate(angle)
    ctx.drawImage(depotSprite(), -WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT)
    ctx.restore()
  }
}

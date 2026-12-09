import type { LevelGraph } from '../level'
import { STATION_BED_HALF_WIDTH } from './trackBed'

// A single platform image, reused on all stations. Length is 80% of a 24px tile.
export const PLATFORM_LENGTH = 24 * 0.8
export const PLATFORM_WIDTH = 4.5
let sprite: HTMLCanvasElement | null = null
function platformSprite(): HTMLCanvasElement {
  if (sprite) return sprite
  const cv = document.createElement('canvas')
  cv.width = 192; cv.height = 45
  const g = cv.getContext('2d')!
  g.scale(10, 10)
  // Upper edge faces the track. A pale safety line and subtle paving make it
  // distinct from the gravel while keeping the original compact proportions.
  g.fillStyle = '#665f59'; g.fillRect(0, 0, PLATFORM_LENGTH, PLATFORM_WIDTH)
  g.fillStyle = '#b4a69a'; g.fillRect(0.2, 0.25, PLATFORM_LENGTH - 0.4, 3.7)
  g.fillStyle = '#e0c9a5'; g.fillRect(0.25, 0.45, PLATFORM_LENGTH - 0.5, 0.55)
  g.strokeStyle = 'rgba(82,73,66,0.38)'; g.lineWidth = 0.12
  for (let x = 2.4; x < PLATFORM_LENGTH; x += 2.4) {
    g.beginPath(); g.moveTo(x, 1.2); g.lineTo(x, 3.85); g.stroke()
  }
  sprite = cv
  return cv
}

/** Horizontal: below the rails; vertical: left of the rails. */
export function platformAngle(dx: number, dy: number): number {
  return Math.abs(dx) >= Math.abs(dy) ? 0 : Math.PI / 2
}

export function drawStationPlatforms(ctx: CanvasRenderingContext2D, level: LevelGraph) {
  for (const station of level.stations) {
    const v = station.vertex
    if (v.edges.length !== 1) continue
    const e = v.edges[0], other = e.a === v ? e.b : e.a
    ctx.save()
    ctx.translate(v.px, v.py)
    ctx.rotate(platformAngle(other.px - v.px, other.py - v.py))
    ctx.drawImage(platformSprite(), -PLATFORM_LENGTH / 2, STATION_BED_HALF_WIDTH, PLATFORM_LENGTH, PLATFORM_WIDTH)
    ctx.restore()
  }
}

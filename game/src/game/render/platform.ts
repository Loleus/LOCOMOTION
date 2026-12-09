import type { LevelGraph } from '../level'
import { STATION_BED_HALF_WIDTH } from './trackBed'
import { DEPOT_WIDTH } from './depot'

// Keep the original 80%-tile platform's entry end, but align the other end
// with the depot. One sprite is shared for all four directions.
export const PLATFORM_ENTRY_REACH = 24 * 0.8 / 2
export const PLATFORM_LETTER_REACH = DEPOT_WIDTH / 2
export const PLATFORM_LENGTH = PLATFORM_ENTRY_REACH + PLATFORM_LETTER_REACH
export const PLATFORM_WIDTH = 4.5
let sprite: HTMLCanvasElement | null = null
function platformSprite(): HTMLCanvasElement {
  if (sprite) return sprite
  const cv = document.createElement('canvas')
  cv.width = Math.round(PLATFORM_LENGTH * 10); cv.height = 45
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

/** In the rotated sprite frame, positive x is right or down along the rail. */
export function platformStart(dx: number, dy: number): number {
  const entry = Math.abs(dx) >= Math.abs(dy) ? dx : dy
  return entry >= 0 ? -PLATFORM_LETTER_REACH : -PLATFORM_ENTRY_REACH
}

export function drawStationPlatforms(ctx: CanvasRenderingContext2D, level: LevelGraph) {
  for (const station of level.stations) {
    const v = station.vertex
    if (v.edges.length !== 1) continue
    const e = v.edges[0], other = e.a === v ? e.b : e.a
    const dx = other.px - v.px, dy = other.py - v.py
    ctx.save()
    ctx.translate(v.px, v.py)
    ctx.rotate(platformAngle(dx, dy))
    ctx.drawImage(platformSprite(), platformStart(dx, dy), STATION_BED_HALF_WIDTH, PLATFORM_LENGTH, PLATFORM_WIDTH)
    ctx.restore()
  }
}

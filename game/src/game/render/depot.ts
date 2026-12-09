import type { LevelGraph } from '../level'

/** Small platform-side depot, confined to the station tile and clear of rails. */
export function drawStationDepots(ctx: CanvasRenderingContext2D, level: LevelGraph) {
  for (const station of level.stations) {
    const v = station.vertex
    if (v.edges.length !== 1) continue
    const e = v.edges[0], other = e.a === v ? e.b : e.a
    const dx = other.px - v.px, dy = other.py - v.py
    const length = Math.hypot(dx, dy) || 1
    ctx.save()
    ctx.translate(v.px, v.py)
    ctx.rotate(Math.atan2(dy / length, dx / length))
    // Alongside, rather than across, the station track: a narrow concrete
    // platform, brick walls and a low red roof reminiscent of the DOS depot.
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
    ctx.restore()
  }
}

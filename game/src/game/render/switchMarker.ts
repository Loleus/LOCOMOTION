import type { LevelGraph } from '../level'

/** Baked onto the ballast, before any sleepers or rails are drawn. */
export function drawSwitchMarkers(ctx: CanvasRenderingContext2D, level: LevelGraph) {
  ctx.save()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
  for (const { vertex } of level.junctions) {
    ctx.beginPath()
    ctx.arc(vertex.px, vertex.py, 4.1, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

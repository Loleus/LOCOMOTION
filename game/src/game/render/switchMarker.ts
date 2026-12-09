import type { LevelGraph } from '../level'

/** Baked onto the ballast, before any sleepers or rails are drawn. */
export function drawSwitchMarkers(ctx: CanvasRenderingContext2D, level: LevelGraph) {
  ctx.save()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
  ctx.lineWidth = 0.7
  for (const { vertex } of level.junctions) {
    ctx.beginPath()
    ctx.arc(vertex.px, vertex.py, 3, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

import type { Pt } from './util'
import { THEME, SLEEPER_COLOR } from './palette'

/** Quarter-circle centerline between edge midpoints, with radial sleepers. */
export function drawTrackCurve(ctx: CanvasRenderingContext2D, cx: number, cy: number, a: Pt, b: Pt, sleepers = true) {
  const ox = cx + 12 * (a.x + b.x), oy = cy + 12 * (a.y + b.y)
  const start = Math.atan2(-b.y, -b.x), end = Math.atan2(-a.y, -a.x)
  const cross = b.x * a.y - b.y * a.x
  ctx.lineCap = 'butt'
  ctx.strokeStyle = SLEEPER_COLOR; ctx.lineWidth = 2.2
  if (sleepers) for (const p of [0.16, 0.38, 0.62, 0.84]) {
    const t = start + (cross < 0 ? -1 : 1) * Math.PI / 2 * p
    const ux = Math.cos(t), uy = Math.sin(t)
    ctx.beginPath(); ctx.moveTo(ox + ux * 8.6, oy + uy * 8.6); ctx.lineTo(ox + ux * 15.4, oy + uy * 15.4); ctx.stroke()
  }
  ctx.strokeStyle = THEME.rail; ctx.lineWidth = 1.1
  for (const radius of [10.3, 13.7]) {
    ctx.beginPath(); ctx.arc(ox, oy, radius, start, end, cross < 0); ctx.stroke()
  }
}

/** Point and unit tangent on the same curve used by the tile renderer. */
export function curvePoint(cx: number, cy: number, ax: number, ay: number, bx: number, by: number, progress: number) {
  const p = Math.max(0, Math.min(1, progress)), t = p * Math.PI / 2
  const c = Math.cos(t), s = Math.sin(t)
  return { x: cx + 12 * (ax + bx - bx * c - ax * s), y: cy + 12 * (ay + by - by * c - ay * s),
    ux: bx * s - ax * c, uy: by * s - ay * c }
}

/** SMALL SHARED UTILITIES (split from render.ts verbatim): the Pt point type,
 *  the rounded-rect path helper, the 4 compass unit vectors and the normal-key
 *  string used by the arm/class tables. */
export type Pt = { x: number; y: number }
export const DIRS: Record<string, Pt> = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } }
export const nrmKey = (x: number, y: number): string => {
  const l = Math.hypot(x, y) || 1
  const ux = x / l
  const uy = y / l
  if (uy < -0.5) return 'N'
  if (ux > 0.5) return 'E'
  if (uy > 0.5) return 'S'
  return 'W'
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}


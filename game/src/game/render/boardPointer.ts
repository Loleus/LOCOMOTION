/** Draw the shared HD-style board pointer in board coordinates. */
export function drawJunctionHover(
  ctx: CanvasRenderingContext2D,
  junction: { vertex: { px: number; py: number } } | undefined,
): void {
  if (!junction) return
  ctx.strokeStyle = 'rgba(255,211,77,0.9)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(junction.vertex.px, junction.vertex.py, 10, 0, Math.PI * 2)
  ctx.stroke()
}

export function drawBoardPointer(
  ctx: CanvasRenderingContext2D,
  cursor: { x: number; y: number } | null | undefined,
): void {
  if (!cursor) return
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(cursor.x - 8, cursor.y)
  ctx.lineTo(cursor.x + 8, cursor.y)
  ctx.moveTo(cursor.x, cursor.y - 8)
  ctx.lineTo(cursor.x, cursor.y + 8)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cursor.x, cursor.y, 5, 0, Math.PI * 2)
  ctx.stroke()
}

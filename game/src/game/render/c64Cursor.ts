/** Original VIC-II sprite 7 mouse pointer from the unpacked C64 program
 *  (sprite data at $0E00, pointer colour register = white). The 24x21 source
 *  sprite has a transparent margin; its visible 7x13 shape starts at (11, 8).
 *  Draw on the native 312x192 C64 raster so it scales pixel-perfectly with it. */
export const C64_MOUSE_SPRITE_BYTES = Uint8Array.from([
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x10, 0x00, 0x00, 0x18, 0x00, 0x00, 0x1c, 0x00, 0x00, 0x1e, 0x00,
  0x00, 0x1f, 0x00, 0x00, 0x1f, 0x80, 0x00, 0x1f, 0xc0, 0x00, 0x1e, 0x00,
  0x00, 0x13, 0x00, 0x00, 0x03, 0x00, 0x00, 0x01, 0x80, 0x00, 0x01, 0x80,
  0x00, 0x00, 0xc0,
])

export const C64_MOUSE_SPRITE_WIDTH = 24
export const C64_MOUSE_SPRITE_HEIGHT = 21
// The first visible source pixel is the arrow tip, while VIC sprite coordinates
// refer to the sprite's top-left corner. Browser pointer coordinates represent
// that visible tip, so offset the bitmap origin by the source hotspot.
export const C64_MOUSE_HOTSPOT_X = 11
export const C64_MOUSE_HOTSPOT_Y = 8

type SpriteRun = { x: number; y: number; width: number }

/** Precomputed horizontal runs avoid allocating or scanning a mask per frame. */
export const C64_MOUSE_SPRITE_RUNS: SpriteRun[] = (() => {
  const runs: SpriteRun[] = []
  for (let y = 0; y < C64_MOUSE_SPRITE_HEIGHT; y++) {
    let x = 0
    while (x < C64_MOUSE_SPRITE_WIDTH) {
      const bit = y * C64_MOUSE_SPRITE_WIDTH + x
      if (!(C64_MOUSE_SPRITE_BYTES[Math.floor(bit / 8)] & (0x80 >> (bit % 8)))) {
        x++
        continue
      }
      const start = x++
      while (x < C64_MOUSE_SPRITE_WIDTH) {
        const nextBit = y * C64_MOUSE_SPRITE_WIDTH + x
        if (!(C64_MOUSE_SPRITE_BYTES[Math.floor(nextBit / 8)] & (0x80 >> (nextBit % 8)))) break
        x++
      }
      runs.push({ x: start, y, width: x - start })
    }
  }
  return runs
})()

/** Rasterize at source resolution; the final C64 blit scales each pixel. */
export function drawC64MouseCursor(
  ctx: CanvasRenderingContext2D,
  cursor: { x: number; y: number } | null | undefined,
): void {
  if (!cursor) return
  const left = Math.round(cursor.x) - C64_MOUSE_HOTSPOT_X
  const top = Math.round(cursor.y) - C64_MOUSE_HOTSPOT_Y
  ctx.fillStyle = '#fff'
  for (const run of C64_MOUSE_SPRITE_RUNS) {
    ctx.fillRect(left + run.x, top + run.y, run.width, 1)
  }
}

/** Both graphics modes draw their own pointer over the game canvas. Hiding the
 *  browser cursor here is canvas-scoped; the normal system pointer remains
 *  visible everywhere outside the game canvas. */
export function gameCanvasCursor(_graphicsMode: 'c64' | 'hd'): string {
  return 'none'
}

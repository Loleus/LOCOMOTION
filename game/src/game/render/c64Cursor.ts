/** Original VIC-II sprite 7 mouse pointer from the unpacked C64 program
 *  (sprite data at $0E00, pointer colour register = white). Keep the 24x21
 *  sprite canvas, including its transparent margin: the visible 7x13 pointer
 *  starts at (11, 8), just as it does in the source raster. */
export const C64_MOUSE_SPRITE_BYTES = Uint8Array.from([
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x10, 0x00, 0x00, 0x18, 0x00, 0x00, 0x1c, 0x00, 0x00, 0x1e, 0x00,
  0x00, 0x1f, 0x00, 0x00, 0x1f, 0x80, 0x00, 0x1f, 0xc0, 0x00, 0x1e, 0x00,
  0x00, 0x13, 0x00, 0x00, 0x03, 0x00, 0x00, 0x01, 0x80, 0x00, 0x01, 0x80,
  0x00, 0x00, 0xc0,
])

const SPRITE_WIDTH = 24
const SPRITE_HEIGHT = 21

function spriteSvg(): string {
  const pixels: string[] = []
  for (let y = 0; y < SPRITE_HEIGHT; y++) {
    for (let x = 0; x < SPRITE_WIDTH; x++) {
      const bit = y * SPRITE_WIDTH + x
      if (C64_MOUSE_SPRITE_BYTES[Math.floor(bit / 8)] & (0x80 >> (bit % 8))) {
        pixels.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`)
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SPRITE_WIDTH}" height="${SPRITE_HEIGHT}" viewBox="0 0 ${SPRITE_WIDTH} ${SPRITE_HEIGHT}"><g fill="#fff">${pixels.join('')}</g></svg>`
}

const svgDataUri = `data:image/svg+xml,${encodeURIComponent(spriteSvg())}`

/** Use the C64 mouse sprite only on the C64 Authentic graphics canvas. */
export function gameCanvasCursor(graphicsMode: 'c64' | 'hd'): string | undefined {
  return graphicsMode === 'c64' ? `url("${svgDataUri}") 0 0, auto` : undefined
}

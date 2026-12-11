/** C64 train glyphs and colours recovered from the real $6AE5 materializer.
 *  $6AE5 copies the complemented 8x6 glyph at $C678 + 8*destination into the
 *  middle byte of VIC sprite rows; $6B4A selects each train's VIC palette
 *  colour. The masks below are the exact visible bits for destinations A-L. */
import type { Robot } from '../engine/types'

export const C64_TRAIN_GLYPHS: Record<string, readonly number[]> = {
  A: [0x0c, 0x33, 0x33, 0x3f, 0x33, 0x33],
  B: [0x3c, 0x33, 0x3c, 0x33, 0x33, 0x3c],
  C: [0x0c, 0x33, 0x30, 0x30, 0x33, 0x0c],
  D: [0x3c, 0x33, 0x33, 0x33, 0x33, 0x3c],
  E: [0x3f, 0x30, 0x3c, 0x30, 0x30, 0x3f],
  F: [0x3f, 0x30, 0x3c, 0x30, 0x30, 0x30],
  G: [0x0c, 0x30, 0x33, 0x33, 0x33, 0x0c],
  H: [0x33, 0x33, 0x3f, 0x33, 0x33, 0x33],
  I: [0x0c, 0x0c, 0x0c, 0x0c, 0x0c, 0x0c],
  J: [0x03, 0x03, 0x03, 0x03, 0x33, 0x0c],
  K: [0x33, 0x33, 0x3c, 0x33, 0x33, 0x33],
  L: [0x30, 0x30, 0x30, 0x30, 0x30, 0x3f],
}

// Palette entries are the same fixed $6B93 station palette used by the C64
// sprite-colour register. Indices 11/12 are unused in the source table.
const C64_STATION_PALETTE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15]
const C64_RGB = [
  '#000000', '#ffffff', '#883932', '#73e4ee', '#bf57bf', '#65cd65', '#5759e4', '#e2e256',
  '#dd8831', '#8e592e', '#ed7b62', '#5b5b5b', '#aaaaaa', '#adffad', '#75ddff', '#e2e2e2',
]

export function c64TrainColor(destination: number): string {
  const idx = C64_STATION_PALETTE[Math.max(0, Math.min(C64_STATION_PALETTE.length - 1, destination))]
  return C64_RGB[idx]
}

/** Pixel-exact letter sprite; no gradients, rotation or HD decoration. */
export function drawC64Train(ctx: CanvasRenderingContext2D, robot: Robot, x: number, y: number) {
  const glyph = C64_TRAIN_GLYPHS[robot.destLetter] ?? C64_TRAIN_GLYPHS.A
  const left = Math.round(x) - 4
  const top = Math.round(y) - 3
  ctx.fillStyle = c64TrainColor(robot.dest)
  for (let row = 0; row < glyph.length; row++) {
    const bits = glyph[row]
    for (let col = 0; col < 8; col++) {
      if (bits & (0x80 >> col)) ctx.fillRect(left + col, top + row, 1, 1)
    }
  }
}

/** Original 24x21 C64 train sprite.
 *
 * $71AF selects frame $20 and $C875 copies the body from $0800 into sprite
 * $39; $6AE5 writes the destination's complemented 8x6 glyph into its spare
 * right-hand byte. The bit pairs below are the original VIC multicolor-sprite
 * pixels (each pair is two screen pixels).
 */
import type { Robot } from '../engine/types'
import trainSprite from '../../data/c64TrainSprite.json'

export const C64_TRAIN_SPRITE: readonly number[] = trainSprite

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

// The source advances this palette per materialized train ($6B93/$6B94), not
// by destination. Robot IDs are allocated in the same successful-spawn order.
const C64_TRAIN_PALETTE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15]
const C64_RGB = [
  '#000000', '#ffffff', '#883932', '#73e4ee', '#bf57bf', '#65cd65', '#5759e4', '#e2e256',
  '#dd8831', '#8e592e', '#ed7b62', '#5b5b5b', '#aaaaaa', '#adffad', '#75ddff', '#e2e2e2',
]
const SOURCE_SHARED_1 = C64_RGB[0] // VIC $D025 = black
const SOURCE_SHARED_2 = C64_RGB[1] // VIC $D026 = white

export function c64TrainColor(spawnOrder: number): string {
  const index = C64_TRAIN_PALETTE[((spawnOrder % C64_TRAIN_PALETTE.length) + C64_TRAIN_PALETTE.length) % C64_TRAIN_PALETTE.length]
  return C64_RGB[index]
}

function drawPackedByte(ctx: CanvasRenderingContext2D, packed: number, left: number, y: number, trainColor: string) {
  for (let pair = 0; pair < 4; pair++) {
    const colorCode = (packed >> (6 - pair * 2)) & 3
    if (colorCode === 0) continue // transparent VIC sprite pixel
    ctx.fillStyle = colorCode === 1 ? SOURCE_SHARED_1 : colorCode === 2 ? trainColor : SOURCE_SHARED_2
    ctx.fillRect(left + pair * 2, y, 2, 1)
  }
}

export function drawC64Train(ctx: CanvasRenderingContext2D, robot: Robot, x: number, y: number, headingX = 1, headingY = 0, showDestination = true) {
  const glyph = C64_TRAIN_GLYPHS[robot.destLetter] ?? C64_TRAIN_GLYPHS.A
  const left = Math.round(x) - 8
  const top = Math.round(y) - 13
  const trainColor = c64TrainColor(robot.c64PaletteIndex ?? robot.id - 1)

  // The source VIC frame is natively vertical (24x21). Leave it vertical on
  // north/south rails; rotate it by a quarter-turn on east/west rails. The
  // destination glyph is written separately by $6AE5 and stays upright above
  // the sprite's right edge, independent of the train's travel direction.
  const horizontal = Math.abs(headingX) > Math.abs(headingY)
  if (!horizontal) {
    for (let row = 0; row < 21; row++) {
      const rowOffset = row * 3
      for (let byte = 0; byte < 3; byte++) {
        drawPackedByte(ctx, C64_TRAIN_SPRITE[rowOffset + byte], left + byte * 8, top + row, trainColor)
      }
    }
  } else {
    // Rotate the source bitmap at the pixel level rather than through the
    // canvas transform: odd-height sprite centers otherwise land on half
    // pixels and blur the original C64 multicolor pixels.
    const rotatedLeft = Math.round(x) - 10
    const rotatedTop = Math.round(y) - 12
    for (let row = 0; row < 21; row++) {
      for (let byte = 0; byte < 3; byte++) {
        const packed = C64_TRAIN_SPRITE[row * 3 + byte]
        for (let pair = 0; pair < 4; pair++) {
          const colorCode = (packed >> (6 - pair * 2)) & 3
          if (colorCode === 0) continue
          ctx.fillStyle = colorCode === 1 ? SOURCE_SHARED_1 : colorCode === 2 ? trainColor : SOURCE_SHARED_2
          for (let pixel = 0; pixel < 2; pixel++) {
            const sourceX = byte * 8 + pair * 2 + pixel
            const dx = headingX >= 0 ? 20 - row : row
            const dy = headingX >= 0 ? sourceX : 23 - sourceX
            ctx.fillRect(rotatedLeft + dx, rotatedTop + dy, 1, 1)
          }
        }
      }
    }
  }

  // $6AE5 starts at byte $E45 (row 1, third byte), then advances by three
  // bytes per glyph row. The font mask's 1 bits become multicolor code 3.
  if (showDestination) {
    for (let row = 0; row < glyph.length; row++) {
      drawPackedByte(ctx, glyph[row], left + 16, top + row + 1, trainColor)
    }
  }
}

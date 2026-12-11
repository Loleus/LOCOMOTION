/** Original C64 VIC train sprites and turn frames.
 *
 * $71AF feeds each slot's $70,X frame to $C875; the track script selects
 * frames $20-$33 as the train turns. These bitmaps are extracted by executing
 * that original sprite-copy routine, not transformed with a canvas rotation.
 * $6AE5 writes the destination glyph separately in the reserved right byte.
 */
import type { Robot } from '../engine/types'
import trainFrames from '../../data/c64TrainFrames.json'

export const C64_TRAIN_FRAMES = trainFrames as Record<string, readonly number[]>
export const C64_TRAIN_SPRITE = C64_TRAIN_FRAMES['20']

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

const C64_TRAIN_PALETTE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15]
const C64_RGB = [
  '#000000', '#ffffff', '#883932', '#73e4ee', '#bf57bf', '#65cd65', '#5759e4', '#e2e256',
  '#dd8831', '#8e592e', '#ed7b62', '#5b5b5b', '#aaaaaa', '#adffad', '#75ddff', '#e2e2e2',
]
const SOURCE_SHARED_1 = C64_RGB[0]
const SOURCE_SHARED_2 = C64_RGB[1]

export function c64TrainColor(spawnOrder: number): string {
  const index = C64_TRAIN_PALETTE[((spawnOrder % C64_TRAIN_PALETTE.length) + C64_TRAIN_PALETTE.length) % C64_TRAIN_PALETTE.length]
  return C64_RGB[index]
}

/** Source $6BAF alternates a pending station's color between palette 7 and 10. */
export function c64StationWarningColor(count: number, phase: number): string | null {
  if (count <= 0) return null
  return (phase & 255) < 15 ? C64_RGB[7] : C64_RGB[10]
}

function drawPackedByte(ctx: CanvasRenderingContext2D, packed: number, left: number, y: number, trainColor: string) {
  for (let pair = 0; pair < 4; pair++) {
    const colorCode = (packed >> (6 - pair * 2)) & 3
    if (colorCode === 0) continue
    ctx.fillStyle = colorCode === 1 ? SOURCE_SHARED_1 : colorCode === 2 ? trainColor : SOURCE_SHARED_2
    ctx.fillRect(left + pair * 2, y, 2, 1)
  }
}

/** Paint one of the original $6AE5 station/destination glyphs. The source
 * glyphs are packed as multicolour sprite bytes; keep that 2-pixel encoding
 * rather than substituting a browser font. */
export function drawC64StationGlyph(ctx: CanvasRenderingContext2D, letter: string, centerX: number, centerY: number, color = '#ffffff') {
  const glyph = C64_TRAIN_GLYPHS[letter] ?? C64_TRAIN_GLYPHS.A
  const left = Math.round(centerX) - 4
  const top = Math.round(centerY) - 3
  ctx.fillStyle = '#000000'
  ctx.fillRect(left - 1, top - 1, 10, 8)
  for (let row = 0; row < glyph.length; row++) {
    for (let pair = 0; pair < 4; pair++) {
      if (((glyph[row] >> (6 - pair * 2)) & 3) === 3) {
        ctx.fillStyle = color
        ctx.fillRect(left + pair * 2, top + row, 2, 1)
      }
    }
  }
}

/** Draw the original C64 sprite continuously aligned to the travel tangent.
 * The game updates headings throughout a curve, so rotating source frame $20
 * smoothly avoids the snaps from choosing the nearest stored turn frame. The
 * `$6AE5` destination glyph occupies the reserved third byte but is drawn as
 * a separate, upright overlay; it must not rotate with the train body. */
export function drawC64Train(ctx: CanvasRenderingContext2D, robot: Robot, x: number, y: number, headingX = 1, headingY = 0, showDestination = true) {
  const glyph = C64_TRAIN_GLYPHS[robot.destLetter] ?? C64_TRAIN_GLYPHS.A
  const trainColor = c64TrainColor(robot.c64PaletteIndex ?? robot.id - 1)
  if (Math.abs(headingX) + Math.abs(headingY) < 1e-8) {
    headingX = Math.cos(robot.angle ?? Math.PI / 2)
    headingY = Math.sin(robot.angle ?? Math.PI / 2)
  }
  const angle = Math.atan2(headingY, headingX) - Math.PI / 2
  const frame = C64_TRAIN_SPRITE
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  ctx.rotate(angle)
  // Frame $20 has a two-byte-wide train body and a reserved third byte for
  // the goal glyph. Center the body (16 px) on the rail path, not the full
  // 24 px hardware sprite; the old -12 origin shifted the body 4 px sideways.
  const left = -8
  const top = -10
  for (let row = 0; row < 21; row++) {
    for (let byte = 0; byte < 3; byte++) {
      drawPackedByte(ctx, frame[row * 3 + byte], left + byte * 8, top + row, trainColor)
    }
  }
  ctx.restore()
  if (showDestination) {
    // The source keeps the destination character upright in sprite byte 3.
    // It is positioned at that byte's native screen offset, but outside the
    // body transform so it never rotates on curves.
    const glyphLeft = Math.round(x) + 8
    const glyphTop = Math.round(y) - 10
    for (let row = 0; row < glyph.length; row++) {
      drawPackedByte(ctx, glyph[row], glyphLeft, glyphTop + row, trainColor)
    }
  }
}

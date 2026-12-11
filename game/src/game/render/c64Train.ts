/** Source-derived C64 sprite data and its browser rasterizer.
 *
 * Body frames are exported by executing $C875/$71AF against the unpacked
 * program; glyphs, train color order and VIC palette are exported from
 * $C678/$6AE5/$6B93 and the original palette. Keep the browser layer limited
 * to mapping those bytes onto canvas pixels and world coordinates. */
import type { Robot } from '../engine/types'
import trainFrames from '../../data/c64TrainFrames.json'
import trainGlyphData from '../../data/c64TrainGlyphs.json'

export const C64_TRAIN_FRAMES = trainFrames as Record<string, readonly number[]>
export const C64_TRAIN_SPRITE = C64_TRAIN_FRAMES['20']
export const C64_TRAIN_GLYPHS = trainGlyphData.glyphs as Record<string, readonly number[]>
export const C64_TRAIN_PALETTE: readonly number[] = trainGlyphData.paletteIndices
export const C64_TRAIN_GLYPH_PLACEMENT = trainGlyphData.glyphPlacement
export const C64_PALETTE_RGB = trainGlyphData.paletteRgb.map(rgb =>
  `#${rgb.map(channel => channel.toString(16).padStart(2, '0')).join('')}`,
)

const SOURCE_SHARED_1 = C64_PALETTE_RGB[0]
const SOURCE_SHARED_2 = C64_PALETTE_RGB[1]

export function c64TrainColor(spawnOrder: number): string {
  const index = C64_TRAIN_PALETTE[((spawnOrder % C64_TRAIN_PALETTE.length) + C64_TRAIN_PALETTE.length) % C64_TRAIN_PALETTE.length]
  return C64_PALETTE_RGB[index]
}

/** Source $6BAF alternates a pending station's color between palette 7 and 10. */
export function c64StationWarningColor(count: number, phase: number): string | null {
  if (count <= 0) return null
  return (phase & 255) < 15 ? C64_PALETTE_RGB[7] : C64_PALETTE_RGB[10]
}

function drawPackedByte(ctx: CanvasRenderingContext2D, packed: number, left: number, y: number, trainColor: string) {
  for (let pair = 0; pair < 4; pair++) {
    const colorCode = (packed >> (6 - pair * 2)) & 3
    if (colorCode === 0) continue
    ctx.fillStyle = colorCode === 1 ? SOURCE_SHARED_1 : colorCode === 2 ? trainColor : SOURCE_SHARED_2
    ctx.fillRect(left + pair * 2, y, 2, 1)
  }
}

/** Paint a source $6AE5 station/destination glyph using its VIC multicolor
 * byte; the art bytes themselves are generated from the original program. */
export function drawC64StationGlyph(ctx: CanvasRenderingContext2D, letter: string, centerX: number, centerY: number, color = C64_PALETTE_RGB[1]) {
  const glyph = C64_TRAIN_GLYPHS[letter] ?? C64_TRAIN_GLYPHS.A
  const left = Math.round(centerX) - 4
  const top = Math.round(centerY) - 3
  ctx.fillStyle = C64_PALETTE_RGB[0]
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

/** Draw source frame $20 continuously aligned to the travel tangent. The
 * sprite bitmap/glyph/palette are extracted from the original; only body
 * orientation is smoothly interpolated for the browser's continuous motion.
 * The `$6AE5` goal glyph remains upright in its source-declared sprite byte. */
export function drawC64Train(ctx: CanvasRenderingContext2D, robot: Robot, x: number, y: number, headingX = 1, headingY = 0, showDestination = true) {
  const glyph = C64_TRAIN_GLYPHS[robot.destLetter] ?? C64_TRAIN_GLYPHS.A
  const trainColor = c64TrainColor(robot.c64PaletteIndex ?? robot.id - 1)
  if (Math.abs(headingX) + Math.abs(headingY) < 1e-8) {
    headingX = Math.cos(robot.angle ?? Math.PI / 2)
    headingY = Math.sin(robot.angle ?? Math.PI / 2)
  }
  const angle = Math.atan2(headingY, headingX) - Math.PI / 2
  const frame = C64_TRAIN_SPRITE
  // Sprite $20's third byte is reserved for the separate source glyph. The
  // first 16 px are the train body; center those source pixels on the track.
  const left = -8
  const top = -10
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  ctx.rotate(angle)
  for (let row = 0; row < 21; row++) {
    for (let byte = 0; byte < 2; byte++) {
      drawPackedByte(ctx, frame[row * 3 + byte], left + byte * 8, top + row, trainColor)
    }
  }
  ctx.restore()
  if (showDestination) {
    const glyphLeft = Math.round(x) + left + C64_TRAIN_GLYPH_PLACEMENT.byteColumn * 8
    const glyphTop = Math.round(y) + top + C64_TRAIN_GLYPH_PLACEMENT.rowOffset
    for (let row = 0; row < glyph.length; row++) {
      drawPackedByte(ctx, glyph[row], glyphLeft, glyphTop + row, trainColor)
    }
  }
}

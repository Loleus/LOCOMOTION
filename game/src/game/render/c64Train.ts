/** Source-derived C64 sprite data and its browser rasterizer.
 *
 * Body frames are exported by executing $C875/$71AF against the unpacked
 * program; glyphs, train color order and VIC palette are exported from
 * $C678/$6AE5/$6B93 and the original palette. Keep the browser layer limited
 * to mapping those bytes onto canvas pixels and world coordinates. */
import type { C64CrashSprite, Robot } from '../engine/types'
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

function sourceTrainColorAt(frame: readonly number[], x: number, y: number, trainColor: string): string | null {
  if (x < 0 || x >= 16 || y < 0 || y >= 21) return null
  const byte = frame[y * 3 + Math.floor(x / 8)]
  const pair = Math.floor((x % 8) / 2)
  const colorCode = (byte >> (6 - pair * 2)) & 3
  if (colorCode === 0) return null
  return colorCode === 1 ? SOURCE_SHARED_1 : colorCode === 2 ? trainColor : SOURCE_SHARED_2
}

/** Nearest-pixel rotation of the original 16x21 body. Canvas vector rotation
 * antialiases sprite edges into blended colors and leaves hairline seams; the
 * source C64 raster has only palette colors, so inverse-sample to solid pixels. */
function drawRotatedSourceBody(ctx: CanvasRenderingContext2D, frame: readonly number[], x: number, y: number, angle: number, trainColor: string) {
  const cosine = Math.cos(angle), sine = Math.sin(angle)
  const corners = [[-8, -10], [8, -10], [-8, 11], [8, 11]] as const
  const rotated = corners.map(([px, py]) => ({x: cosine * px - sine * py, y: sine * px + cosine * py}))
  const minX = Math.floor(Math.min(...rotated.map(point => point.x)))
  const maxX = Math.ceil(Math.max(...rotated.map(point => point.x)))
  const minY = Math.floor(Math.min(...rotated.map(point => point.y)))
  const maxY = Math.ceil(Math.max(...rotated.map(point => point.y)))
  const originX = Math.round(x), originY = Math.round(y)

  for (let destY = minY; destY < maxY; destY++) {
    let runColor: string | null = null
    let runStart = minX
    for (let destX = minX; destX <= maxX; destX++) {
      let color: string | null = null
      if (destX < maxX) {
        const dx = destX + 0.5, dy = destY + 0.5
        const sourceX = Math.floor(cosine * dx + sine * dy + 8)
        const sourceY = Math.floor(-sine * dx + cosine * dy + 10)
        color = sourceTrainColorAt(frame, sourceX, sourceY, trainColor)
      }
      if (color !== runColor) {
        if (runColor) {
          ctx.fillStyle = runColor
          ctx.fillRect(originX + runStart, originY + destY, destX - runStart, 1)
        }
        runColor = color
        runStart = destX
      }
    }
  }
}

/** Paint a source $6AE5 station/destination glyph using its VIC multicolor
 * byte; the art bytes themselves are generated from the original program. */
export function drawC64StationGlyph(ctx: CanvasRenderingContext2D, letter: string, centerX: number, centerY: number, color = C64_PALETTE_RGB[1]) {
  const glyph = C64_TRAIN_GLYPHS[letter] ?? C64_TRAIN_GLYPHS.A
  const left = Math.round(centerX) - 4
  const top = Math.round(centerY) - 3
  // $6AE5 writes an opaque multicolor glyph into the train's third sprite
  // byte. Keep only the local-color (11) pairs; the rest remain transparent.
  ctx.fillStyle = color
  for (let row = 0; row < glyph.length; row++) {
    for (let pair = 0; pair < 4; pair++) {
      if (((glyph[row] >> (6 - pair * 2)) & 3) === 3) {
        ctx.fillRect(left + pair * 2, top + row, 2, 1)
      }
    }
  }
}

/** Draw one original 24x21 VIC collision frame without rotation. $7053
 * changes the sprite bitmap itself while the two trains move in opposite
 * source-selected diagonal directions. */
export function drawC64CrashTrain(ctx: CanvasRenderingContext2D, sprite: C64CrashSprite, alpha = 1) {
  const frame = C64_TRAIN_FRAMES[sprite.frame.toString(16).padStart(2, '0')]
  if (!frame) return
  const x = Math.round(sprite.previousX + (sprite.x - sprite.previousX) * alpha) - 8
  const y = Math.round(sprite.previousY + (sprite.y - sprite.previousY) * alpha) - 10
  const trainColor = c64TrainColor(sprite.paletteIndex)
  for (let row = 0; row < 21; row++) {
    for (let column = 0; column < 3; column++) {
      drawPackedByte(ctx, frame[row * 3 + column], x + column * 8, y + row, trainColor)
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
  // Sprite $20's third byte is reserved for the separate source glyph. Draw
  // the original body with nearest-pixel rotation; never blend C64 colors.
  const left = -8
  const top = -10
  drawRotatedSourceBody(ctx, frame, x, y, angle, trainColor)
  if (showDestination) {
    const glyphLeft = Math.round(x) + left + C64_TRAIN_GLYPH_PLACEMENT.byteColumn * 8
    const glyphTop = Math.round(y) + top + C64_TRAIN_GLYPH_PLACEMENT.rowOffset
    for (let row = 0; row < glyph.length; row++) {
      drawPackedByte(ctx, glyph[row], glyphLeft, glyphTop + row, trainColor)
    }
  }
}

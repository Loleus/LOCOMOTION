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

/** Position of the original station-letter plate relative to its terminal
 * rail. A1's captured bitmap pins vertical-track labels to the left and
 * horizontal-track labels above the rail. */
export function c64StationMarkerPosition(stationX: number, stationY: number, trackX: number, trackY: number): { x: number; y: number } {
  return Math.abs(trackX) >= Math.abs(trackY)
    ? { x: Math.round(stationX), y: Math.round(stationY) - 9 }
    : { x: Math.round(stationX) - 8, y: Math.round(stationY) - 1 }
}

function drawPackedByte(ctx: CanvasRenderingContext2D, packed: number, left: number, y: number, trainColor: string) {
  for (let pair = 0; pair < 4; pair++) {
    const colorCode = (packed >> (6 - pair * 2)) & 3
    if (colorCode === 0) continue
    ctx.fillStyle = colorCode === 1 ? SOURCE_SHARED_1 : colorCode === 2 ? trainColor : SOURCE_SHARED_2
    ctx.fillRect(left + pair * 2, y, 2, 1)
  }
}

type SourceFrameOrientation = { id: number; frame: readonly number[]; centerX: number; centerY: number; radians: number }

/** The source `$C875` frames already rasterize their own turn angles. Derive
 * the major axis from each bitmap so heading selection remains tied to the
 * extracted C64 art rather than an independently guessed frame-number table. */
function sourceFrameOrientation(id: number, frame: readonly number[]): SourceFrameOrientation {
  let count = 0, sumX = 0, sumY = 0
  let minX = 24, minY = 21, maxX = -1, maxY = -1
  for (let y = 0; y < 21; y++) for (let x = 0; x < 24; x++) {
    const packed = frame[y * 3 + Math.floor(x / 8)]
    const pair = Math.floor((x % 8) / 2)
    if (((packed >> (6 - pair * 2)) & 3) === 0) continue
    count++
    sumX += x + 0.5
    sumY += y + 0.5
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  const centerX = (minX + maxX + 1) / 2, centerY = (minY + maxY + 1) / 2
  let xx = 0, yy = 0, xy = 0
  for (let y = 0; y < 21; y++) for (let x = 0; x < 24; x++) {
    const packed = frame[y * 3 + Math.floor(x / 8)]
    const pair = Math.floor((x % 8) / 2)
    if (((packed >> (6 - pair * 2)) & 3) === 0) continue
    const dx = x + 0.5 - centerX, dy = y + 0.5 - centerY
    xx += dx * dx
    yy += dy * dy
    xy += dx * dy
  }
  let radians = Math.atan2(2 * xy, xx - yy) / 2
  radians = ((radians % Math.PI) + Math.PI) % Math.PI
  return { id, frame, centerX, centerY, radians }
}

const SOURCE_FRAME_ORIENTATIONS = Object.entries(C64_TRAIN_FRAMES).map(([hex, frame]) =>
  sourceFrameOrientation(Number.parseInt(hex, 16), frame),
)

/** Select the closest of the original `$20-$33` bitmaps. Pixel-rotating `$20`
 * does not reproduce the source turn shapes, even with nearest-neighbour
 * sampling; it changes silhouettes and invents pixel clusters. */
export function c64TrainFrameForHeading(headingX: number, headingY: number): number {
  if (Math.hypot(headingX, headingY) < 1e-8) return 0x20
  let radians = Math.atan2(headingY, headingX) % Math.PI
  if (radians < 0) radians += Math.PI
  let selected = SOURCE_FRAME_ORIENTATIONS[0]
  let closest = Infinity
  for (const candidate of SOURCE_FRAME_ORIENTATIONS) {
    const direct = Math.abs(radians - candidate.radians)
    const distance = Math.min(direct, Math.PI - direct)
    if (distance < closest) {
      selected = candidate
      closest = distance
    }
  }
  return selected.id
}

/** Keep the bonus parcel adjacent to the train in every cardinal direction.
 * Northbound uses the requested upper-left corner at the destination-letter
 * row; the other headings rotate the badge to a clear tile corner instead of
 * leaving a stray mark behind the letter. */
export function c64TrainArtifactPosition(x: number, y: number, headingX: number, headingY: number): { x: number; y: number } | null {
  if (Math.hypot(headingX, headingY) < 0.5) return null
  const tileLeft = Math.floor(x / 24) * 24
  const tileTop = Math.floor(y / 24) * 24
  if (Math.abs(headingY) >= Math.abs(headingX)) {
    if (headingY < 0) {
      const frameId = c64TrainFrameForHeading(headingX, headingY)
      const layout = SOURCE_FRAME_ORIENTATIONS.find(candidate => candidate.id === frameId) ?? SOURCE_FRAME_ORIENTATIONS[0]
      return {
        x: tileLeft + 1,
        y: Math.round(y - layout.centerY) + C64_TRAIN_GLYPH_PLACEMENT.rowOffset,
      }
    }
    return { x: tileLeft + 18, y: tileTop + 18 }
  }
  return headingX > 0
    ? { x: tileLeft + 18, y: tileTop + 1 }
    : { x: tileLeft + 1, y: tileTop + 18 }
}

/** Draw a compact pixel-art parcel without smoothing or covering the train's
 * own destination glyph. This bonus badge is a UI adaptation, not source C64 art. */
export function drawC64TrainArtifact(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save()
  // Five-by-five parcel, using the original palette's gold and brown tones.
  ctx.fillStyle = C64_PALETTE_RGB[9]
  ctx.fillRect(x + 1, y, 3, 1)
  ctx.fillRect(x, y + 1, 5, 3)
  ctx.fillRect(x + 1, y + 4, 3, 1)
  ctx.fillStyle = C64_PALETTE_RGB[7]
  ctx.fillRect(x + 1, y + 1, 3, 3)
  ctx.fillStyle = C64_PALETTE_RGB[9]
  ctx.fillRect(x + 2, y + 1, 1, 3)
  ctx.fillRect(x + 1, y + 2, 3, 1)
  ctx.fillStyle = C64_PALETTE_RGB[1]
  ctx.fillRect(x + 1, y + 1, 1, 1)
  ctx.restore()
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

/** Station markers in the captured board are yellow glyphs on a black plate;
 * train destination letters keep using the transparent sprite glyph above. */
export function drawC64StationMarker(ctx: CanvasRenderingContext2D, letter: string, centerX: number, centerY: number, color = C64_PALETTE_RGB[7]) {
  const left = Math.round(centerX) - 4
  const top = Math.round(centerY) - 3
  ctx.save()
  ctx.fillStyle = C64_PALETTE_RGB[0]
  ctx.fillRect(left, top, 8, 6)
  ctx.restore()
  drawC64StationGlyph(ctx, letter, centerX, centerY, color)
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

/** Draw the nearest source-authored train frame for the travel tangent. The
 * `$6AE5` goal glyph remains upright in its source-declared sprite byte. */
export function drawC64Train(ctx: CanvasRenderingContext2D, robot: Robot, x: number, y: number, headingX = 1, headingY = 0, showDestination = true, showArtifact = true) {
  const glyph = C64_TRAIN_GLYPHS[robot.destLetter] ?? C64_TRAIN_GLYPHS.A
  const trainColor = c64TrainColor(robot.c64PaletteIndex ?? robot.id - 1)
  if (Math.abs(headingX) + Math.abs(headingY) < 1e-8) {
    headingX = Math.cos(robot.angle ?? Math.PI / 2)
    headingY = Math.sin(robot.angle ?? Math.PI / 2)
  }
  const frameId = c64TrainFrameForHeading(headingX, headingY)
  const layout = SOURCE_FRAME_ORIENTATIONS.find(candidate => candidate.id === frameId) ?? SOURCE_FRAME_ORIENTATIONS[0]
  const frame = layout.frame
  // Keep the source-authored pixels intact, but center each frame's opaque
  // body on the route point. Byte three stays reserved for the upright glyph.
  const left = Math.round(x - layout.centerX)
  const top = Math.round(y - layout.centerY)
  for (let row = 0; row < 21; row++) {
    for (let column = 0; column < 3; column++) {
      drawPackedByte(ctx, frame[row * 3 + column], left + column * 8, top + row, trainColor)
    }
  }
  if (showDestination) {
    // The goal glyph is byte three of the same hardware sprite. Apply the
    // frame's centering offset to it too; a fixed `$20` anchor leaves a
    // detached glyph/ghost tile when a differently bounded turn frame is used.
    const glyphLeft = left + C64_TRAIN_GLYPH_PLACEMENT.byteColumn * 8
    const glyphTop = top + C64_TRAIN_GLYPH_PLACEMENT.rowOffset
    for (let row = 0; row < glyph.length; row++) {
      drawPackedByte(ctx, glyph[row], glyphLeft, glyphTop + row, trainColor)
    }
  }
  // The requested train artifact is a visual marker, not the gameplay bonus
  // flag: it appears beside every train in a direction-specific tile corner.
  if (showArtifact) {
    const artifact = c64TrainArtifactPosition(x, y, headingX, headingY)
    if (artifact) drawC64TrainArtifact(ctx, artifact.x, artifact.y)
  }
}

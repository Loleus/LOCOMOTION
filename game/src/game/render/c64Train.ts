/** Source-derived C64 sprite data and its browser rasterizer.
 *
 * Body frames are exported by executing $C875/$71AF against the unpacked
 * program; glyphs, train color order and VIC palette are exported from
 * $C678/$6AE5/$6B93 and the original palette. Keep the browser layer limited
 * to mapping those bytes onto canvas pixels and world coordinates. */
import type { C64CrashSprite, Robot } from '../engine/types'
import { sourceRobotRingByte } from '../engine/c64RandomMemory'
import trainFrames from '../../data/c64TrainFrames.json'
import trainFrameOverrides from '../../data/c64TrainFrameOverrides.json'
import trainGlyphData from '../../data/c64TrainGlyphs.json'

/** Raw FLT extraction remains available for source-oracle parity checks. */
export const C64_TRAIN_FRAMES = trainFrames as Record<string, readonly number[]>
/** Frame bytes captured from the exact VICE `[I]` reference are separate from
 * the FLT extraction, so rendering uses the observed source rather than a
 * per-pixel cleanup rule. */
export const C64_TRAIN_RENDER_FRAMES = {
  ...C64_TRAIN_FRAMES,
  ...(trainFrameOverrides.frames as Record<string, readonly number[]>),
} as Record<string, readonly number[]>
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
  // $6AE5 uses the current ring head, then rotates $6B93-$6B9F so the next
  // spawn takes the old tail (15, then 14, ...), not the table's static order.
  const index = sourceRobotRingByte(0, spawnOrder)
  return C64_PALETTE_RGB[index]
}

/** Source $6BAF alternates a pending station's color between palette 7 and 10. */
export function c64StationWarningColor(count: number, phase: number): string | null {
  if (count <= 0) return null
  return (phase & 255) < 15 ? C64_PALETTE_RGB[7] : C64_PALETTE_RGB[10]
}

/** A1's recovered source fixes the 8x8 station-cell anchor relative to its
 * terminal rail. The original `$7321` scan stamps this cell through `$7465`; its
 * dynamic equivalent must restore the full opaque cell before drawing warnings. */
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

/** Exact per-tick frame scripts extracted from the original $750E tile
 * programs. Each row is keyed by the train's cardinal incoming/outgoing
 * directions; the legacy heading selector cannot represent this progression. */
const C64_TURN_FRAME_SEQUENCES: Record<string, readonly number[]> = {
  'W>S': [0x2a,0x29,0x29,0x28,0x27,0x26,0x25,0x25,0x24,0x24,0x23,0x22,0x21,0x21,0x20],
  'N>E': [0x20,0x21,0x21,0x22,0x23,0x24,0x25,0x25,0x26,0x26,0x27,0x28,0x29,0x29,0x2a],
  'N>W': [0x20,0x32,0x32,0x31,0x30,0x2f,0x2e,0x2e,0x2d,0x2d,0x2c,0x2b,0x2a,0x2a,0x2a],
  'E>S': [0x2a,0x2b,0x2b,0x2c,0x2d,0x2e,0x2f,0x2f,0x30,0x30,0x31,0x32,0x33,0x33,0x20],
  'S>E': [0x20,0x32,0x32,0x31,0x30,0x2f,0x2e,0x2e,0x2d,0x2d,0x2c,0x2b,0x2a,0x2a,0x2a],
  'W>N': [0x2a,0x2b,0x2b,0x2c,0x2d,0x2e,0x2f,0x2f,0x30,0x30,0x31,0x32,0x33,0x33,0x20],
  'S>W': [0x20,0x21,0x21,0x22,0x23,0x24,0x25,0x25,0x26,0x26,0x27,0x28,0x29,0x29,0x2a],
  'E>N': [0x2a,0x29,0x29,0x28,0x27,0x26,0x25,0x25,0x24,0x24,0x23,0x22,0x21,0x21,0x20],
}

// The source curve routine does not advance the visual turn parameter in 1/15
// increments. Its 15 movement calls follow a fixed cardinal/diagonal pixel path;
// converting each cumulative position to the quarter-circle parameter yields
// these nonuniform update points. Extracted from all 24 $750E tile traces.
const C64_TURN_PROGRESS_BY_SOURCE_TICK = [
  0.052929352119179755, 0.11449829409740037, 0.16950131892286419, 0.24223788318168682,
  0.32282893443419053, 0.3743340836219976, 0.45762139073010721, 0.5423786092698929,
  0.6256659163780024, 0.67717106556580953, 0.75776211681831318, 0.83049868107713587,
  0.88550170590259969, 0.94707064788082018, 1,
] as const

function cardinalDirection(x: number, y: number): string {
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'W' : 'E'
  return y < 0 ? 'N' : 'S'
}

/** Source sprite frame at normalized quarter-turn progress. Source `$70`
 * updates at the actual 15 movement-path positions, not evenly spaced in the
 * projected quarter-circle parameter. Keep each committed frame until the
 * next source position threshold. */
export function c64TrainFrameForCurve(incomingX: number, incomingY: number, outgoingX: number, outgoingY: number, progress: number): number | undefined {
  const sequence = C64_TURN_FRAME_SEQUENCES[`${cardinalDirection(incomingX, incomingY)}>${cardinalDirection(outgoingX, outgoingY)}`]
  if (!sequence) return undefined
  const p = Math.max(0, Math.min(1, progress))
  let tick = 0
  while (tick + 1 < sequence.length && p >= C64_TURN_PROGRESS_BY_SOURCE_TICK[tick + 1]) tick++
  return sequence[tick]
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

/** Reproduce the station-cell part of original `$7321` → `$7465`: the
 * source redraws one opaque 8x8 bitmap character at each station, then `$6BAF`
 * changes the glyph color. The exported static board capture stops before
 * `$7321`, so this exact source cell must be drawn over it. */
export function drawC64StationMarker(ctx: CanvasRenderingContext2D, letter: string, centerX: number, centerY: number, color = C64_PALETTE_RGB[7]) {
  const left = Math.round(centerX) - 4
  const top = Math.round(centerY) - 3
  ctx.fillStyle = C64_PALETTE_RGB[0]
  ctx.fillRect(left, top, 8, 8)
  drawC64StationGlyph(ctx, letter, centerX, centerY, color)
}

/** Draw one original 24x21 VIC collision frame without rotation. $7053
 * changes the sprite bitmap at PAL logic ticks; project its next one-pixel
 * recoil between ticks so the effect doesn't inherit the render loop's 60 Hz
 * alpha (which is out of phase with the source divider). */
export function drawC64CrashTrain(ctx: CanvasRenderingContext2D, sprite: C64CrashSprite, tickFraction = 0) {
  const frame = C64_TRAIN_RENDER_FRAMES[sprite.frame.toString(16).padStart(2, '0')]
  if (!frame) return
  let dx = 0, dy = 0
  if (sprite.x !== 0 && sprite.x !== 255 && sprite.y !== 0 && sprite.y !== 255) {
    if (sprite.direction & 0x02) dx++
    if (sprite.direction & 0x08) dx--
    if (sprite.direction & 0x04) dy++
    if (sprite.direction & 0x01) dy--
  }
  const x = Math.round(sprite.x + dx * tickFraction) - 8
  const y = Math.round(sprite.y + dy * tickFraction) - 10
  const trainColor = c64TrainColor(sprite.paletteIndex)
  for (let row = 0; row < 21; row++) {
    for (let column = 0; column < 3; column++) {
      drawPackedByte(ctx, frame[row * 3 + column], x + column * 8, y + row, trainColor)
    }
  }
}

/** Draw a source-authored train frame. Curves pass the original per-tick
 * movement-script frame; straight segments use the nearest source bitmap for
 * their tangent. The `$6AE5` goal glyph remains upright in its reserved byte.
 * At birth the source uses blank body frame `$34`, so `showBody` may be false
 * while the destination glyph remains visible. */
export function drawC64Train(ctx: CanvasRenderingContext2D, robot: Robot, x: number, y: number, headingX = 1, headingY = 0, showDestination = true, showBody = true, sourceFrame?: number) {
  const glyph = C64_TRAIN_GLYPHS[robot.destLetter] ?? C64_TRAIN_GLYPHS.A
  const trainColor = c64TrainColor(robot.c64PaletteIndex ?? robot.id - 1)
  if (Math.abs(headingX) + Math.abs(headingY) < 1e-8) {
    headingX = Math.cos(robot.angle ?? Math.PI / 2)
    headingY = Math.sin(robot.angle ?? Math.PI / 2)
  }
  const frameId = sourceFrame ?? c64TrainFrameForHeading(headingX, headingY)
  const layout = SOURCE_FRAME_ORIENTATIONS.find(candidate => candidate.id === frameId) ?? SOURCE_FRAME_ORIENTATIONS[0]
  const frame = C64_TRAIN_RENDER_FRAMES[frameId.toString(16)] ?? layout.frame
  // $6AE5's A1 spawn coordinates and the VIC visible-window origin place the
  // native sprite at route-point (-8,-13). The 24x21 source frames are already
  // authored around that fixed anchor; re-centering each opaque bbox moves the
  // reserved glyph byte vertically (notably by 2.5px in frame $20).
  const left = Math.round(x) - 8
  const top = Math.round(y) - 13
  if (showBody) {
    for (let row = 0; row < 21; row++) {
      for (let column = 0; column < 3; column++) {
        drawPackedByte(ctx, frame[row * 3 + column], left + column * 8, top + row, trainColor)
      }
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
}

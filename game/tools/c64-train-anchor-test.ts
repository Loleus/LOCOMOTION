import { createCanvas, loadImage } from '@napi-rs/canvas'
import { resolve } from 'node:path'
import { buildLevel } from '../src/game/level'
import { stationRenderPosition } from '../src/game/render/frame'
import { C64_PALETTE_RGB, C64_TRAIN_FRAMES, C64_TRAIN_GLYPHS, c64TrainColor, c64TrainFrameForHeading, drawC64Train } from '../src/game/render/c64Train'

const frame = c64TrainFrameForHeading(0, -1)
if (frame !== 0x20) throw new Error(`source northbound frame should be $20, got $${frame.toString(16)}`)

// Source $6AE5 enables each newborn sprite at the exact station anchor. The
// 4px station approach ramp is a web/HD convenience and must not leak into C64
// raster placement (especially on northbound births, where it shifts glyphs up).
const a1 = buildLevel(0)
const northboundSpawn = stationRenderPosition(a1, 60.48, 107.52, true)
if (Math.round(northboundSpawn.x) !== 60 || Math.round(northboundSpawn.y) !== 108) {
  throw new Error(`C64 B-station spawn must round to source anchor (60,108), got (${northboundSpawn.x},${northboundSpawn.y})`)
}
const hdNorthboundSpawn = stationRenderPosition(a1, 60.48, 107.52, false)
if (Math.round(hdNorthboundSpawn.x) !== 60 || Math.round(hdNorthboundSpawn.y) !== 104) {
  throw new Error(`HD station approach ramp should remain active, got (${hdNorthboundSpawn.x},${hdNorthboundSpawn.y})`)
}

const pixels: Array<{ color: string; rect: number[] }> = []
const ctx = {
  fillStyle: '',
  fillRect(x: number, y: number, w: number, h: number) {
    pixels.push({ color: this.fillStyle, rect: [x, y, w, h] })
  },
} as unknown as CanvasRenderingContext2D

// A1 station B's route point is (60,108); source frame $20 is anchored at
// bitmap-space top-left (52,95). Check a body pixel and the independently
// source-written A glyph top row in byte 3, row 1 (x=72..73, y=96).
drawC64Train(ctx, { id: 1, destLetter: 'A', c64PaletteIndex: 0 } as never, 60, 108, 0, -1)
const sourceBodyPixel = pixels.find(({ color, rect }) =>
  color === C64_PALETTE_RGB[1] && JSON.stringify(rect) === JSON.stringify([54, 95, 2, 1]))
if (!sourceBodyPixel) throw new Error('northbound body is not drawn at the source sprite anchor (52,95)')
const glyphTopPixel = pixels.find(({ color, rect }) =>
  color === C64_PALETTE_RGB[1] && JSON.stringify(rect) === JSON.stringify([72, 96, 2, 1]))
if (!glyphTopPixel) throw new Error('destination-A glyph top row is missing from the source third-byte lane')

console.log('C64 northbound body anchor and the two-pixel destination-A glyph top row match the source sprite placement')

// A 180-degree reversal selects the same source body frame and leaves the
// independently authored third-byte destination glyph in the same screen lane.
if (c64TrainFrameForHeading(1, 0) !== c64TrainFrameForHeading(-1, 0)) throw new Error('east/west reversal unexpectedly changes the source horizontal frame')
if (c64TrainFrameForHeading(0, 1) !== c64TrainFrameForHeading(0, -1)) throw new Error('north/south reversal unexpectedly changes the source vertical frame')
const reverseHeadingRaster = (headingX: number, headingY: number) => {
  const canvas = createCanvas(64, 64), ctx = canvas.getContext('2d')
  drawC64Train(ctx as unknown as CanvasRenderingContext2D, { id: 1, destLetter: 'B', c64PaletteIndex: 0 } as never, 32, 32, headingX, headingY, true, true)
  return ctx.getImageData(0, 0, 64, 64).data
}
const eastboundRaster = reverseHeadingRaster(1, 0)
const westboundRaster = reverseHeadingRaster(-1, 0)
const northboundRaster = reverseHeadingRaster(0, -1)
const southboundRaster = reverseHeadingRaster(0, 1)
if (!eastboundRaster.every((pixel, index) => pixel === westboundRaster[index])) throw new Error('180-degree horizontal reversal flips or shifts the C64 train glyph/body')
if (!northboundRaster.every((pixel, index) => pixel === southboundRaster[index])) throw new Error('180-degree vertical reversal flips or shifts the C64 train glyph/body')
console.log('C64 180-degree heading reversal keeps native frame and glyph pixels fixed')

// Source trace at the first east-to-north turn records a software $70 change
// before VIC's live sprite RAM/registers catch up. Compare the renderer at the
// two *displayed* poses, not just at the software frame-table transition.
function assertNaturalTurnEntryPose(frameId: number, vicX: number, vicY: number) {
  const expectedCanvas = createCanvas(320, 200)
  const expectedCtx = expectedCanvas.getContext('2d')
  const frame = C64_TRAIN_FRAMES[frameId.toString(16)]
  const glyph = C64_TRAIN_GLYPHS.B
  const trainColor = c64TrainColor(0)
  const left = vicX - 24, top = vicY - 50
  for (let row = 0; row < 21; row++) for (let x = 0; x < 24; x++) {
    const packed = frame[row * 3 + Math.floor(x / 8)]
    let code = (packed >> (6 - 2 * Math.floor((x % 8) / 2))) & 3
    const glyphRow = row - 1, glyphColumn = x - 16
    if (glyphRow >= 0 && glyphRow < glyph.length && glyphColumn >= 0 && glyphColumn < 8) {
      const glyphCode = (glyph[glyphRow] >> (6 - 2 * Math.floor(glyphColumn / 2))) & 3
      if (glyphCode !== 0) code = glyphCode
    }
    if (code === 0) continue
    expectedCtx.fillStyle = code === 1 ? C64_PALETTE_RGB[0] : code === 2 ? trainColor : C64_PALETTE_RGB[1]
    expectedCtx.fillRect(left + x, top + row, 1, 1)
  }
  const actualCanvas = createCanvas(320, 200)
  const actualCtx = actualCanvas.getContext('2d')
  drawC64Train(actualCtx as unknown as CanvasRenderingContext2D,
    { id: 1, destLetter: 'B', c64PaletteIndex: 0 } as never,
    vicX - 16, vicY - 37, 0, 1, true, true, frameId)
  const expected = expectedCtx.getImageData(0, 0, 320, 200).data
  const actual = actualCtx.getImageData(0, 0, 320, 200).data
  if (!expected.every((value, index) => value === actual[index])) {
    const mismatch = Array.from({ length: 320 * 200 }, (_, pixel) => pixel)
      .find(pixel => expected[pixel * 4 + 3] !== actual[pixel * 4 + 3]
        || expected[pixel * 4] !== actual[pixel * 4]
        || expected[pixel * 4 + 1] !== actual[pixel * 4 + 1]
        || expected[pixel * 4 + 2] !== actual[pixel * 4 + 2])
    throw new Error(`natural turn-entry phase $${frameId.toString(16)} mismatch at pixel ${mismatch}`)
  }
}
assertNaturalTurnEntryPose(0x2A, 185, 145) // IRQs 2536–2537: VIC still displays the old pose
assertNaturalTurnEntryPose(0x29, 186, 144) // IRQ 2538: VIC position and body update together
console.log('Natural turn-entry VIC poses $2A@[185,145] and $29@[186,144] match exact source frame/glyph pixels')

// Compare the renderer against a naturally captured source turn. VIC coordinates
// [196,130] and [52,78] map back to route anchors [180,93] and [36,41]. The
// source layer also contains cursor slot 7, so exclude its known 7x13 footprint.
const sourceLayer = await loadImage(resolve(process.cwd(), '../tools/visuals/c64-game-first-train-first-turn-sprites.png'))
const sourceCanvas = createCanvas(320, 200)
const sourceCtx = sourceCanvas.getContext('2d')
sourceCtx.drawImage(sourceLayer, 0, 0)
const expected = sourceCtx.getImageData(0, 0, 320, 200).data
const portCanvas = createCanvas(320, 200)
const portCtx = portCanvas.getContext('2d')
drawC64Train(portCtx as unknown as CanvasRenderingContext2D, { id: 1, destLetter: 'B', c64PaletteIndex: 0 } as never, 180, 93, 0, 1, true, true, 0x20)
drawC64Train(portCtx as unknown as CanvasRenderingContext2D, { id: 2, destLetter: 'C', c64PaletteIndex: 1 } as never, 36, 41, 0, 1, true, true, 0x20)
const actual = portCtx.getImageData(0, 0, 320, 200).data
let trainPixels = 0
for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
  if (x >= 11 && x <= 17 && y >= 8 && y <= 20) continue
  const offset = (y * 320 + x) * 4
  const expectedOpaque = expected[offset + 3] !== 0
  const actualOpaque = actual[offset + 3] !== 0
  if (expectedOpaque || actualOpaque) trainPixels++
  if (expectedOpaque !== actualOpaque) throw new Error(`natural turn sprite mask mismatch at (${x},${y})`)
  if (expectedOpaque && (expected[offset] !== actual[offset] || expected[offset + 1] !== actual[offset + 1] || expected[offset + 2] !== actual[offset + 2])) {
    throw new Error(`natural turn sprite color mismatch at (${x},${y})`)
  }
}
if (trainPixels !== 368) throw new Error(`expected 368 naturally visible train pixels, got ${trainPixels}`)
console.log('Natural C64 turn sprite render matches source mask and RGB exactly (368 opaque train pixels; cursor excluded)')

// The first captured natural body-visible frame still uses the original $2A
// angled frame while the second train remains northbound in $20. This checks
// the actual arrival phase, not only later settled turn snapshots.
const firstMoveSourceLayer = await loadImage(resolve(process.cwd(), '../tools/visuals/c64-game-first-train-first-move-sprites.png'))
const firstMoveSourceCanvas = createCanvas(320, 200)
const firstMoveSourceCtx = firstMoveSourceCanvas.getContext('2d')
firstMoveSourceCtx.drawImage(firstMoveSourceLayer, 0, 0)
const firstMoveExpected = firstMoveSourceCtx.getImageData(0, 0, 320, 200).data
const firstMovePortCanvas = createCanvas(320, 200)
const firstMovePortCtx = firstMovePortCanvas.getContext('2d')
drawC64Train(firstMovePortCtx as unknown as CanvasRenderingContext2D, { id: 1, destLetter: 'B', c64PaletteIndex: 0 } as never, 112, 108, 1, 0, true, true, 0x2A)
drawC64Train(firstMovePortCtx as unknown as CanvasRenderingContext2D, { id: 2, destLetter: 'C', c64PaletteIndex: 1 } as never, northboundSpawn.x, northboundSpawn.y, 0, -1, true, true, 0x20)
const firstMoveActual = firstMovePortCtx.getImageData(0, 0, 320, 200).data
let firstMoveTrainPixels = 0
for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
  if (x >= 11 && x <= 17 && y >= 8 && y <= 20) continue
  const offset = (y * 320 + x) * 4
  const expectedOpaque = firstMoveExpected[offset + 3] !== 0
  const actualOpaque = firstMoveActual[offset + 3] !== 0
  if (expectedOpaque || actualOpaque) firstMoveTrainPixels++
  if (expectedOpaque !== actualOpaque) throw new Error(`first natural body-visible sprite mask mismatch at (${x},${y})`)
  if (expectedOpaque && (firstMoveExpected[offset] !== firstMoveActual[offset] || firstMoveExpected[offset + 1] !== firstMoveActual[offset + 1] || firstMoveExpected[offset + 2] !== firstMoveActual[offset + 2])) {
    throw new Error(`first natural body-visible sprite color mismatch at (${x},${y})`)
  }
}
if (firstMoveTrainPixels !== 348) throw new Error(`expected 348 first-move train pixels, got ${firstMoveTrainPixels}`)
// The C glyph top-row pair is multicolor code 11, so VIC shared color $D026
// makes it white even though this second train's local sprite color is not.
const glyphWhitePixel = (96 * 320 + 72) * 4
if (c64TrainColor(1) === C64_PALETTE_RGB[1]) throw new Error('second train local color should differ from the white destination glyph')
if (![...firstMoveExpected.slice(glyphWhitePixel, glyphWhitePixel + 3)].every((value, i) => value === [255,255,255][i])) {
  throw new Error('natural C64 destination-glyph top row is not shared-color white')
}
if (![...firstMoveActual.slice(glyphWhitePixel, glyphWhitePixel + 3)].every((value, i) => value === [255,255,255][i])) {
  throw new Error('renderer must keep the destination glyph white rather than applying the train local color')
}
console.log('First natural body-visible $2A/$20 pose matches the source exactly; C glyph stays shared-color white while train 2 has a different local color')

// A second natural curve returns the same train from vertical to horizontal.
// Its settled source frame is $2B at VIC [211,74]; train 1 is $20 at [52,61].
const secondSourceLayer = await loadImage(resolve(process.cwd(), '../tools/visuals/c64-game-first-train-second-turn-sprites.png'))
const secondSourceCanvas = createCanvas(320, 200)
const secondSourceCtx = secondSourceCanvas.getContext('2d')
secondSourceCtx.drawImage(secondSourceLayer, 0, 0)
const secondExpected = secondSourceCtx.getImageData(0, 0, 320, 200).data
const secondPortCanvas = createCanvas(320, 200)
const secondPortCtx = secondPortCanvas.getContext('2d')
drawC64Train(secondPortCtx as unknown as CanvasRenderingContext2D, { id: 1, destLetter: 'B', c64PaletteIndex: 0 } as never, 195, 37, 1, 0, true, true, 0x2B)
drawC64Train(secondPortCtx as unknown as CanvasRenderingContext2D, { id: 2, destLetter: 'C', c64PaletteIndex: 1 } as never, 36, 24, 0, 1, true, true, 0x20)
const secondActual = secondPortCtx.getImageData(0, 0, 320, 200).data
let secondTrainPixels = 0
for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
  if (x >= 11 && x <= 17 && y >= 8 && y <= 20) continue
  const offset = (y * 320 + x) * 4
  const expectedOpaque = secondExpected[offset + 3] !== 0
  const actualOpaque = secondActual[offset + 3] !== 0
  if (expectedOpaque || actualOpaque) secondTrainPixels++
  if (expectedOpaque !== actualOpaque) throw new Error(`second natural turn sprite mask mismatch at (${x},${y})`)
  if (expectedOpaque && (secondExpected[offset] !== secondActual[offset] || secondExpected[offset + 1] !== secondActual[offset + 1] || secondExpected[offset + 2] !== secondActual[offset + 2])) {
    throw new Error(`second natural turn sprite color mismatch at (${x},${y})`)
  }
}
if (secondTrainPixels !== 348) throw new Error(`expected 348 second-turn train pixels, got ${secondTrainPixels}`)
console.log('Second natural C64 turn sprite render also matches source mask and RGB exactly (348 opaque train pixels; cursor excluded)')

// In the natural birth, the glyph is visible for one IRQ before the body bytes
// are copied: frame data is still $34, and only the B destination glyph exists.
const firstVisibleLayer = await loadImage(resolve(process.cwd(), '../tools/visuals/c64-game-first-natural-train-first-visible-sprites.png'))
const firstVisibleSourceCanvas = createCanvas(320, 200)
const firstVisibleSourceCtx = firstVisibleSourceCanvas.getContext('2d')
firstVisibleSourceCtx.drawImage(firstVisibleLayer, 0, 0)
const firstVisibleExpected = firstVisibleSourceCtx.getImageData(0, 0, 320, 200).data
const firstVisiblePortCanvas = createCanvas(320, 200)
const firstVisiblePortCtx = firstVisiblePortCanvas.getContext('2d')
const firstBirthPosition = stationRenderPosition(a1, 108.48, 108, true) // Engine spawn t=0.02; source $6AE5 anchor is (108,108)
drawC64Train(firstVisiblePortCtx as unknown as CanvasRenderingContext2D, { id: 1, destLetter: 'B', c64PaletteIndex: 0 } as never, firstBirthPosition.x, firstBirthPosition.y, 1, 0, true, false, 0x34)
const firstVisibleActual = firstVisiblePortCtx.getImageData(0, 0, 320, 200).data
let firstVisiblePixels = 0
for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
  if (x >= 11 && x <= 17 && y >= 8 && y <= 20) continue
  const offset = (y * 320 + x) * 4
  const expectedOpaque = firstVisibleExpected[offset + 3] !== 0
  const actualOpaque = firstVisibleActual[offset + 3] !== 0
  if (expectedOpaque || actualOpaque) firstVisiblePixels++
  if (expectedOpaque !== actualOpaque) throw new Error(`birth glyph-only mask mismatch at (${x},${y})`)
  if (expectedOpaque && (firstVisibleExpected[offset] !== firstVisibleActual[offset] || firstVisibleExpected[offset + 1] !== firstVisibleActual[offset + 1] || firstVisibleExpected[offset + 2] !== firstVisibleActual[offset + 2])) {
    throw new Error(`birth glyph-only color mismatch at (${x},${y})`)
  }
}
if (firstVisiblePixels !== 24) throw new Error(`expected 24 glyph-only birth pixels, got ${firstVisiblePixels}`)
console.log('Natural birth glyph-only sprite also matches the port exactly (24 pixels before body appears)')

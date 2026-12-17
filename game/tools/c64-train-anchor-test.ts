import { createCanvas, Image, loadImage } from '@napi-rs/canvas'
import { resolve } from 'node:path'
import { Engine } from '../src/game/engine/Engine'
import { buildLevel } from '../src/game/level'
import { renderFrame, stationRenderPosition } from '../src/game/render/frame'
import { preloadC64Art } from '../src/game/render/c64Art'
import { C64_PALETTE_RGB, C64_TRAIN_RENDER_FRAMES, C64_TRAIN_GLYPHS, c64TrainColor, c64TrainFrameForHeading, drawC64Train, drawC64TrainAtScale } from '../src/game/render/c64Train'

class TestImage extends Image {
  set src(value: string) { super.src = resolve(process.cwd(), 'public', value.split('?')[0]) }
  get src() { return '' }
}
;(globalThis as any).Image = TestImage
;(globalThis as any).window = { devicePixelRatio: 1 }
;(globalThis as any).document = { createElement: (tag: string) => tag === 'canvas' ? createCanvas(1, 1) : {} }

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

// A1's A station is only 12px below the top of the 320x200 screen. The
// source VIC origin is y=-1; the byte-3 destination glyph starts at y=0 and
// remains fully visible. Verify the clipped runtime raster rather than
// assuming the source RAM bytes outside the viewport become visible pixels.
const topEdgeSpawn = stationRenderPosition(a1, 228.48, 12.48, true)
if (Math.round(topEdgeSpawn.x) !== 228 || Math.round(topEdgeSpawn.y) !== 12) {
  throw new Error(`C64 A-station spawn should retain screen-edge anchor (228,12), got (${topEdgeSpawn.x},${topEdgeSpawn.y})`)
}
const topEdgeCanvas = createCanvas(320, 200)
const topEdgeCtx = topEdgeCanvas.getContext('2d')
drawC64Train(topEdgeCtx as unknown as CanvasRenderingContext2D,
  { id: 1, destLetter: 'B', c64PaletteIndex: 0 } as never,
  topEdgeSpawn.x, topEdgeSpawn.y, 0, 1, true, false, 0x34)
const topEdgeRaster = topEdgeCtx.getImageData(0, 0, 320, 200).data
const topEdgePixels: [number, number][] = []
for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
  if (topEdgeRaster[(y * 320 + x) * 4 + 3] !== 0) topEdgePixels.push([x, y])
}
if (topEdgePixels.length !== 24) throw new Error(`A-station birth should expose only 24 B-glyph pixels, got ${topEdgePixels.length}`)
if (Math.min(...topEdgePixels.map(([x]) => x)) !== 238 || Math.max(...topEdgePixels.map(([x]) => x)) !== 243 ||
    Math.min(...topEdgePixels.map(([, y]) => y)) !== 0 || Math.max(...topEdgePixels.map(([, y]) => y)) !== 5) {
  throw new Error(`A-station destination glyph should fit at x=238..243,y=0..5, got ${JSON.stringify(topEdgePixels)}`)
}
if (topEdgePixels.filter(([, y]) => y === 0).length !== 4) {
  throw new Error('A-station destination glyph top row should begin exactly at screen row 0')
}

// Exercise the complete production frame path at A's upper screen edge. Compare
// the same frame with/without the newborn robot so the static PNG, HUD, marker,
// native dynamic raster, and final blit are all part of the regression oracle.
await preloadC64Art()
const events = { onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {} }
const topEdgeEngine = new Engine(1, 0, events, () => 0.5, { ghost: true })
topEdgeEngine.setPhase('running')
topEdgeEngine.params.destInfo = true
const topStation = topEdgeEngine.level.stations.find((st) => st.letter === 'A')!
const topEdge = topStation.vertex.edges[0]
const topOther = topEdge.a === topStation.vertex ? topEdge.b : topEdge.a
if (!topEdgeEngine.spawnRobot()) throw new Error('could not create A-station full-frame test robot')
const topRobot = topEdgeEngine.robots[0]
topRobot.edge = topEdge; topRobot.from = topStation.vertex; topRobot.to = topOther
topRobot.t = 0.02; topRobot.rpX = 228; topRobot.rpY = 12; topRobot.bendN = 0
topRobot.destLetter = 'B'; topRobot.dest = 1; topRobot.c64PaletteIndex = 0
topRobot.c64SpriteX = 228; topRobot.c64SpriteY = 12; topRobot.c64SpriteFrame = 0x20
topRobot.c64SpritePositioned = false; topRobot.c64BodyVisible = false; topRobot.holdT = 0
const fullFrameCanvas: any = createCanvas(320, 200)
fullFrameCanvas.dataset = {}; fullFrameCanvas.style = {}
topEdgeEngine.robots.length = 0
renderFrame(fullFrameCanvas, topEdgeEngine, 0, { scale: 1, graphicsMode: 'c64' })
const withoutTrain = fullFrameCanvas.getContext('2d').getImageData(0, 0, 320, 200).data.slice()
topEdgeEngine.robots.push(topRobot)
renderFrame(fullFrameCanvas, topEdgeEngine, 0, { scale: 1, graphicsMode: 'c64' })
const beforeVicProjection = fullFrameCanvas.getContext('2d').getImageData(0, 0, 320, 200).data
if (!beforeVicProjection.every((value, index) => value === withoutTrain[index])) {
  throw new Error('full C64 render must keep a newborn sprite invisible until the next IRQ projects its VIC X/Y')
}
topRobot.c64SpritePositioned = true
renderFrame(fullFrameCanvas, topEdgeEngine, 0, { scale: 1, graphicsMode: 'c64' })
const withTrain = fullFrameCanvas.getContext('2d').getImageData(0, 0, 320, 200).data
const trainDelta: [number, number][] = []
for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
  const i = (y * 320 + x) * 4
  if (withoutTrain[i] !== withTrain[i] || withoutTrain[i + 1] !== withTrain[i + 1] ||
      withoutTrain[i + 2] !== withTrain[i + 2] || withoutTrain[i + 3] !== withTrain[i + 3]) trainDelta.push([x, y])
}
if (trainDelta.length !== 24 || Math.min(...trainDelta.map(([x]) => x)) !== 238 ||
    Math.max(...trainDelta.map(([x]) => x)) !== 243 || Math.min(...trainDelta.map(([, y]) => y)) !== 0 ||
    Math.max(...trainDelta.map(([, y]) => y)) !== 5 ||
    trainDelta.some(([x, y]) => {
      const i = (y * 320 + x) * 4
      return withTrain[i] !== 255 || withTrain[i + 1] !== 255 || withTrain[i + 2] !== 255
    })) {
  throw new Error(`after VIC projection, full C64 render must add only the 24 clipped-in B glyph pixels at x=238..243,y=0..5; got ${JSON.stringify(trainDelta)}`)
}
console.log('Full C64 render at top-edge A station adds exactly 24 destination-glyph pixels at x=238..243,y=0..5; static screen and dynamic layer stay aligned')

// Keep the source-authored frame but move the visible train between slower
// source IRQ position writes, matching the continuous engine track pose.
topRobot.t = 0.5
renderFrame(fullFrameCanvas, topEdgeEngine, 0, { scale: 1, graphicsMode: 'c64' })
const betweenSourceIrqsStart = fullFrameCanvas.getContext('2d').getImageData(0, 0, 320, 200).data.slice()
renderFrame(fullFrameCanvas, topEdgeEngine, 0.5, { scale: 1, graphicsMode: 'c64' })
const betweenSourceIrqsMiddle = fullFrameCanvas.getContext('2d').getImageData(0, 0, 320, 200).data.slice()
renderFrame(fullFrameCanvas, topEdgeEngine, 1, { scale: 1, graphicsMode: 'c64' })
const betweenSourceIrqsEnd = fullFrameCanvas.getContext('2d').getImageData(0, 0, 320, 200).data
const differs = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.some((value, index) => value !== b[index])
if (!differs(betweenSourceIrqsStart, betweenSourceIrqsMiddle) || !differs(betweenSourceIrqsMiddle, betweenSourceIrqsEnd)) {
  throw new Error('positioned C64 sprite/glyph must advance across render alpha between source IRQ writes')
}
topRobot.t = 0.02

// At fractional scale the sprite is rasterized on the output pixel grid, so
// the pose also advances there without rebuilding or resizing the game canvas.
const fractionalScaleCanvas: any = createCanvas(1, 1)
fractionalScaleCanvas.dataset = {}; fractionalScaleCanvas.style = {}
topRobot.c64SpritePositioned = true
topRobot.c64BodyVisible = true
topRobot.t = 0.5
renderFrame(fractionalScaleCanvas, topEdgeEngine, 0, { scale: 1.25, graphicsMode: 'c64' })
const fractionalStartPose = fractionalScaleCanvas.getContext('2d').getImageData(
  0, 0, fractionalScaleCanvas.width, fractionalScaleCanvas.height).data.slice()
renderFrame(fractionalScaleCanvas, topEdgeEngine, 0.5, { scale: 1.25, graphicsMode: 'c64' })
const fractionalMiddlePose = fractionalScaleCanvas.getContext('2d').getImageData(
  0, 0, fractionalScaleCanvas.width, fractionalScaleCanvas.height).data.slice()
renderFrame(fractionalScaleCanvas, topEdgeEngine, 1, { scale: 1.25, graphicsMode: 'c64' })
const fractionalEndPose = fractionalScaleCanvas.getContext('2d').getImageData(
  0, 0, fractionalScaleCanvas.width, fractionalScaleCanvas.height).data
if (!differs(fractionalStartPose, fractionalMiddlePose) || !differs(fractionalMiddlePose, fractionalEndPose)) {
  throw new Error('fractional-scale C64 train/glyph must advance across render alpha between source IRQ writes')
}
console.log('Fractional-scale C64 train and glyph advance over successive render alpha values')
topRobot.t = 0.02

// Moving sprites keep a fixed physical footprint at fractional scales, and
// cached sprite colors key by the resolved VIC color (not raw spawn modulo 16).
const measureScaledSprite = (x: number, spawnOrder: number) => {
  const canvas = createCanvas(128, 96)
  const ctx = canvas.getContext('2d')
  const robot = { id: 1, c64PaletteIndex: spawnOrder, dest: 0, destLetter: 'A' } as never
  drawC64TrainAtScale(ctx as unknown as CanvasRenderingContext2D, robot, x, 48, 1.27, 1.13,
    1, 0, false, true, 0x2a)
  const pixels = ctx.getImageData(0, 0, 128, 96).data
  let minX = 128, minY = 96, maxX = -1, maxY = -1
  const expected = c64TrainColor(spawnOrder).slice(1).match(/.{2}/g)!.map(v => Number.parseInt(v, 16))
  let hasTrainColor = false
  for (let y = 0; y < 96; y++) for (let px = 0; px < 128; px++) {
    const i = (y * 128 + px) * 4
    if (pixels[i + 3] === 0) continue
    minX = Math.min(minX, px); minY = Math.min(minY, y)
    maxX = Math.max(maxX, px); maxY = Math.max(maxY, y)
    if (pixels[i] === expected[0] && pixels[i + 1] === expected[1] && pixels[i + 2] === expected[2]) hasTrainColor = true
  }
  return { width: maxX - minX + 1, height: maxY - minY + 1, hasTrainColor }
}
const footprintWidths = [32, 32.2, 32.4, 32.6, 32.8].map(x => measureScaledSprite(x, 2).width)
if (!footprintWidths.every(width => width === footprintWidths[0])) {
  throw new Error(`fractional-scale train width must remain fixed while moving: ${footprintWidths.join(',')}`)
}
if (c64TrainColor(2) === c64TrainColor(18)) throw new Error('selected spawn-ring entries must exercise different VIC colors')
if (!measureScaledSprite(32, 2).hasTrainColor) throw new Error('spawn order 2 must keep its resolved C64 color in the sprite cache')
if (!measureScaledSprite(32, 18).hasTrainColor) throw new Error('spawn order 18 must not reuse order 2 color despite matching modulo 16')
console.log('Fractional C64 sprite footprint stays constant and cached colors match the 13-entry source ring')

// Next source-visible frame: the body origin is still y=-1, so row 0 must be
// clipped while the glyph remains on-screen. Compare every final pixel against
// an independently drawn native sprite over the same static full-screen frame.
topRobot.c64BodyVisible = true
renderFrame(fullFrameCanvas, topEdgeEngine, 0, { scale: 1, graphicsMode: 'c64' })
const withVisibleBody = fullFrameCanvas.getContext('2d').getImageData(0, 0, 320, 200).data
const directSpriteCanvas = createCanvas(320, 200)
drawC64Train(directSpriteCanvas.getContext('2d') as unknown as CanvasRenderingContext2D,
  topRobot, topEdgeSpawn.x, topEdgeSpawn.y, 0, 1, true, true, 0x20)
const directSprite = directSpriteCanvas.getContext('2d').getImageData(0, 0, 320, 200).data
let changedBodyPixels = 0
for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
  const i = (y * 320 + x) * 4
  const expected = directSprite[i + 3] !== 0 ? directSprite : withoutTrain
  if (withVisibleBody[i] !== expected[i] || withVisibleBody[i + 1] !== expected[i + 1] ||
      withVisibleBody[i + 2] !== expected[i + 2] || withVisibleBody[i + 3] !== expected[i + 3]) {
    throw new Error(`top-edge full frame differs from clipped native sprite at (${x},${y})`)
  }
  if (withoutTrain[i] !== withVisibleBody[i] || withoutTrain[i + 1] !== withVisibleBody[i + 1] ||
      withoutTrain[i + 2] !== withVisibleBody[i + 2] || withoutTrain[i + 3] !== withVisibleBody[i + 3]) changedBodyPixels++
}
if (changedBodyPixels <= 24) throw new Error(`expected visible body pixels below the clipped first row, got ${changedBodyPixels}`)
console.log(`Full C64 render at top-edge A matches the clipped $20 sprite exactly (${changedBodyPixels} changed pixels); no offscreen row leaks into the frame`)

const pixels: Array<{ color: string; rect: number[] }> = []
const ctx = {
  fillStyle: '',
  fillRect(x: number, y: number, w: number, h: number) {
    pixels.push({ color: this.fillStyle, rect: [x, y, w, h] })
  },
} as unknown as CanvasRenderingContext2D

// A1 station B's route point is (60,108); source frame $20 is anchored at
// bitmap-space top-left (52,95). The original [I] live frame has a blank
// first byte, so check the first body pixel at row 5 plus the independently
// source-written A glyph top row in byte 3, row 1 (x=72..73, y=96).
drawC64Train(ctx, { id: 1, destLetter: 'A', c64PaletteIndex: 0 } as never, 60, 108, 0, -1)
const sourceBodyPixel = pixels.find(({ color, rect }) =>
  color === c64TrainColor(0) && JSON.stringify(rect) === JSON.stringify([58, 100, 2, 1]))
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

// In the captured original [I] VICE frame $20, byte 0 at the sprite anchor is
// blank even though the raw FLT frame table contains `$3C`. Recognize precisely
// those four source-vs-FLT pixels in older natural-capture fixtures.
function isViceBlankFrame20BytePixel(x: number, y: number, anchorX: number, anchorY: number) {
  const left = Math.round(anchorX) - 8
  const top = Math.round(anchorY) - 13
  return y === top && x >= left + 2 && x <= left + 5
}

// Source trace at the first east-to-north turn records a software $70 change
// before VIC's live sprite RAM/registers catch up. Compare the renderer at the
// two *displayed* poses, not just at the software frame-table transition.
function assertNaturalTurnEntryPose(frameId: number, vicX: number, vicY: number) {
  const expectedCanvas = createCanvas(320, 200)
  const expectedCtx = expectedCanvas.getContext('2d')
  const frame = C64_TRAIN_RENDER_FRAMES[frameId.toString(16)]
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
let viceBlankFirstBytePixels = 0
for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
  if (x >= 11 && x <= 17 && y >= 8 && y <= 20) continue
  const offset = (y * 320 + x) * 4
  const expectedOpaque = expected[offset + 3] !== 0
  const actualOpaque = actual[offset + 3] !== 0
  if (expectedOpaque || actualOpaque) trainPixels++
  if (expectedOpaque !== actualOpaque) {
    if (expectedOpaque && !actualOpaque && (
      isViceBlankFrame20BytePixel(x, y, 180, 93) || isViceBlankFrame20BytePixel(x, y, 36, 41)
    )) {
      viceBlankFirstBytePixels++
      continue
    }
    throw new Error(`natural turn sprite mask mismatch at (${x},${y})`)
  }
  if (expectedOpaque && (expected[offset] !== actual[offset] || expected[offset + 1] !== actual[offset + 1] || expected[offset + 2] !== actual[offset + 2])) {
    throw new Error(`natural turn sprite color mismatch at (${x},${y})`)
  }
}
if (trainPixels !== 368) throw new Error(`expected 368 naturally visible train pixels, got ${trainPixels}`)
if (viceBlankFirstBytePixels !== 8) throw new Error(`expected eight FLT-only pixels (two frame-$20 sprites) to be absent, got ${viceBlankFirstBytePixels}`)
console.log('Natural C64 turn scene matches source mask/RGB except four FLT-only pixels per $20 sprite absent in original [I] VICE')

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
let firstMoveViceBlankPixels = 0
for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
  if (x >= 11 && x <= 17 && y >= 8 && y <= 20) continue
  const offset = (y * 320 + x) * 4
  const expectedOpaque = firstMoveExpected[offset + 3] !== 0
  const actualOpaque = firstMoveActual[offset + 3] !== 0
  if (expectedOpaque || actualOpaque) firstMoveTrainPixels++
  if (expectedOpaque !== actualOpaque) {
    if (expectedOpaque && !actualOpaque && isViceBlankFrame20BytePixel(x, y, northboundSpawn.x, northboundSpawn.y)) {
      firstMoveViceBlankPixels++
      continue
    }
    throw new Error(`first natural body-visible sprite mask mismatch at (${x},${y})`)
  }
  if (expectedOpaque && (firstMoveExpected[offset] !== firstMoveActual[offset] || firstMoveExpected[offset + 1] !== firstMoveActual[offset + 1] || firstMoveExpected[offset + 2] !== firstMoveActual[offset + 2])) {
    throw new Error(`first natural body-visible sprite color mismatch at (${x},${y})`)
  }
}
if (firstMoveTrainPixels !== 348) throw new Error(`expected 348 first-move train pixels, got ${firstMoveTrainPixels}`)
if (firstMoveViceBlankPixels !== 4) throw new Error(`expected four first-move FLT-only pixels to be absent, got ${firstMoveViceBlankPixels}`)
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
let secondViceBlankPixels = 0
for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) {
  if (x >= 11 && x <= 17 && y >= 8 && y <= 20) continue
  const offset = (y * 320 + x) * 4
  const expectedOpaque = secondExpected[offset + 3] !== 0
  const actualOpaque = secondActual[offset + 3] !== 0
  if (expectedOpaque || actualOpaque) secondTrainPixels++
  if (expectedOpaque !== actualOpaque) {
    if (expectedOpaque && !actualOpaque && isViceBlankFrame20BytePixel(x, y, 36, 24)) {
      secondViceBlankPixels++
      continue
    }
    throw new Error(`second natural turn sprite mask mismatch at (${x},${y})`)
  }
  if (expectedOpaque && (secondExpected[offset] !== secondActual[offset] || secondExpected[offset + 1] !== secondActual[offset + 1] || secondExpected[offset + 2] !== secondActual[offset + 2])) {
    throw new Error(`second natural turn sprite color mismatch at (${x},${y})`)
  }
}
if (secondTrainPixels !== 348) throw new Error(`expected 348 second-turn train pixels, got ${secondTrainPixels}`)
if (secondViceBlankPixels !== 4) throw new Error(`expected four second-turn FLT-only pixels to be absent, got ${secondViceBlankPixels}`)
console.log('Second natural C64 turn sprite render matches source except four FLT-only pixels absent in original [I] VICE')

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

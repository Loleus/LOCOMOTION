import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createCanvas, loadImage} from '@napi-rs/canvas'
import {BOARDS, boardNameOf, buildGraph} from '../src/game/level'
import {C64_PALETTE_RGB, C64_TRAIN_FRAMES, C64_TRAIN_RENDER_FRAMES, C64_TRAIN_GLYPHS, C64_TRAIN_GLYPH_PLACEMENT, C64_TRAIN_PALETTE, C64_TRAIN_SPRITE, c64StationWarningColor, c64TrainColor, c64TrainFrameForHeading, drawC64StationGlyph, drawC64Train, drawC64TrainAtScale} from '../src/game/render/c64Train'
import {c64HudPosition, drawC64Hud} from '../src/game/render/c64Hud'
import {sourceRobotRingByte} from '../src/game/engine/c64RandomMemory'
import {blitC64Raster, c64RasterBackingSize} from '../src/game/render/c64Raster'
import {C64_ACTIVE_HEIGHT, C64_ACTIVE_WIDTH, C64_SCREEN_HEIGHT, C64_SCREEN_WIDTH, c64PartnerTile, drawC64SwitchTiles, ensureC64TileSource, isOriginalBoardName} from '../src/game/render/c64Art'
import c64TileSource from '../src/data/c64TileSource.json'
import c64HudDigits from '../src/data/c64HudDigits.json'
import c64HudRasterReference from '../src/data/c64HudRasterReference.json'

type C64TileSource = {
  paletteRgb: number[][]
  shapes: Record<string, string>
  boards: Record<string, {
    shape: number
    tiles: number[][]
    cellColorsB64: string
    switches: Record<string, {tile: number, partner: number, cellColorsB64: string}>
  }>
}
const tileSource = c64TileSource as unknown as C64TileSource
const decodeTileBytes = (value: string) => Uint8Array.from(atob(value), character => character.charCodeAt(0))
const root = resolve('..')
const publicGfx = resolve('public/gfx/c64')
const hiddenCapturePath = resolve(root, 'tools/visuals/offscreen-c64-border-source.json')
assert.ok(existsSync(hiddenCapturePath), 'keep the source RAM found under the black VIC border, without exposing it in the rendered board')
const hiddenCapture = JSON.parse(readFileSync(hiddenCapturePath, 'utf8')) as {
  format: string
  displayPolicy: string
  geometry: {recordBytes: number; recordsPerBoard: number}
  boards: Record<string, {
    cellsB64: string
    backgroundColor: number
    switches: Record<string, {tile: number; partner: number; cellsB64: string}>
  }>
}
assert.equal(hiddenCapture.format, 'locomotion-c64-offscreen-border-v1')
assert.match(hiddenCapture.displayPolicy, /never draw hidden cells/)
assert.deepEqual([hiddenCapture.geometry.recordBytes, hiddenCapture.geometry.recordsPerBoard], [12, 64])
assert.deepEqual(Object.keys(hiddenCapture.boards).sort(), BOARDS.map(board => board.name).sort(), 'retain offscreen source cells for all 36 boards')
for (const board of BOARDS) {
  const raw = Buffer.from(hiddenCapture.boards[board.name].cellsB64, 'base64')
  assert.equal(raw.length, 64 * 12, `${board.name} keeps every right/bottom source cell record`)
  const coordinates = Array.from({length: 64}, (_, i) => [raw[i * 12], raw[i * 12 + 1]])
  assert.equal(new Set(coordinates.map(([x, y]) => `${x},${y}`)).size, 64, `${board.name} hidden source cells are unique`)
  assert.deepEqual(coordinates.filter(([x, y]) => x !== 39 && y !== 24), [], `${board.name} archive contains only clipped border cells`)
}
assert.deepEqual([C64_SCREEN_WIDTH, C64_SCREEN_HEIGHT], [320, 200], 'source captures retain the complete 40x25-cell raster')
assert.deepEqual([C64_ACTIVE_WIDTH, C64_ACTIVE_HEIGHT], [312, 192], 'gameplay presentation uses only the active 39x24-cell picture')
const borderFixture = createCanvas(320, 200)
const borderCtx = borderFixture.getContext('2d')
borderCtx.fillStyle = '#55aa33'
borderCtx.fillRect(0, 0, 312, 192)
borderCtx.fillStyle = '#000000'
borderCtx.fillRect(312, 0, 8, 200)
borderCtx.fillRect(0, 192, 320, 8)
const croppedDisplay = createCanvas(C64_ACTIVE_WIDTH, C64_ACTIVE_HEIGHT)
blitC64Raster(croppedDisplay.getContext('2d') as unknown as CanvasRenderingContext2D, borderFixture as unknown as HTMLCanvasElement, C64_ACTIVE_WIDTH, C64_ACTIVE_HEIGHT, {x: 0, y: 0, width: C64_ACTIVE_WIDTH, height: C64_ACTIVE_HEIGHT})
assert.deepEqual([...croppedDisplay.getContext('2d').getImageData(C64_ACTIVE_WIDTH - 1, C64_ACTIVE_HEIGHT - 1, 1, 1).data], [0x55, 0xaa, 0x33, 255], 'the 8px source borders are cropped and the 312x192 picture stays at native proportions')
const nativeRaster = createCanvas(2, 2), nativeRasterCtx = nativeRaster.getContext('2d')
const rasterPalette = ['#ff0000', '#00ff00', '#0000ff', '#ffff00']
for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
  nativeRasterCtx.fillStyle = rasterPalette[y * 2 + x]
  nativeRasterCtx.fillRect(x, y, 1, 1)
}
const fractionalRaster = createCanvas(53, 37), fractionalRasterCtx = fractionalRaster.getContext('2d')
blitC64Raster(fractionalRasterCtx as unknown as CanvasRenderingContext2D, nativeRaster as unknown as HTMLCanvasElement, 53, 37)
const fractionalPixels = fractionalRasterCtx.getImageData(0, 0, 53, 37).data
const fractionalColors = new Set<string>()
for (let i = 0; i < fractionalPixels.length; i += 4) {
  assert.equal(fractionalPixels[i + 3], 255, 'native C64 overlay remains fully opaque over its raster cells')
  fractionalColors.add(`#${Array.from(fractionalPixels.slice(i, i + 3), channel => channel.toString(16).padStart(2, '0')).join('')}`)
}
assert.deepEqual([...fractionalColors].sort(), [...rasterPalette].sort(), 'fractional CSS/DPR scaling must use nearest-neighbor C64 pixels with no antialias blends')
const fractionalBoardScale = 1.101, fractionalDpr = 2
const sharedBacking = c64RasterBackingSize(C64_SCREEN_WIDTH, C64_SCREEN_HEIGHT, fractionalBoardScale, fractionalDpr)
assert.deepEqual(sharedBacking, {
  width: Math.ceil(C64_SCREEN_WIDTH * fractionalBoardScale * fractionalDpr),
  height: Math.ceil(C64_SCREEN_HEIGHT * fractionalBoardScale * fractionalDpr),
}, 'static board and dynamic overlay must share one-rounding C64 backing dimensions')
assert.notEqual(
  sharedBacking.width,
  Math.ceil(Math.ceil(C64_SCREEN_WIDTH * fractionalBoardScale) * fractionalDpr),
  'fractional DPR regression case must catch the extra pixel from nested rounding',
)
// Static board art and dynamic switch tiles must use the same native-to-backing
// pixel mapping. Scaling the base under a fractional context transform while
// stretching the overlay to the ceil-sized backing can shift edges by a pixel.
const alignmentRaster = createCanvas(C64_SCREEN_WIDTH, C64_SCREEN_HEIGHT)
const alignmentCtx = alignmentRaster.getContext('2d')
for (let x = 0; x < C64_SCREEN_WIDTH; x++) {
  alignmentCtx.fillStyle = x % 2 ? '#000000' : '#ffffff'
  alignmentCtx.fillRect(x, 0, 1, C64_SCREEN_HEIGHT)
}
const fractionalStatic = createCanvas(sharedBacking.width, sharedBacking.height)
const fractionalStaticCtx = fractionalStatic.getContext('2d')
fractionalStaticCtx.imageSmoothingEnabled = false
fractionalStaticCtx.scale(fractionalBoardScale * fractionalDpr, fractionalBoardScale * fractionalDpr)
fractionalStaticCtx.drawImage(alignmentRaster, 0, 0)
const fractionalOverlay = createCanvas(sharedBacking.width, sharedBacking.height)
blitC64Raster(
  fractionalOverlay.getContext('2d') as unknown as CanvasRenderingContext2D,
  alignmentRaster as unknown as HTMLCanvasElement,
  sharedBacking.width,
  sharedBacking.height,
)
assert.notDeepEqual(
  fractionalStaticCtx.getImageData(0, 0, sharedBacking.width, sharedBacking.height).data,
  fractionalOverlay.getContext('2d').getImageData(0, 0, sharedBacking.width, sharedBacking.height).data,
  'regression fixture must expose the old fractional-transform versus ceil-stretch mismatch',
)
const alignedStatic = createCanvas(sharedBacking.width, sharedBacking.height)
blitC64Raster(
  alignedStatic.getContext('2d') as unknown as CanvasRenderingContext2D,
  alignmentRaster as unknown as HTMLCanvasElement,
  sharedBacking.width,
  sharedBacking.height,
)
assert.deepEqual(
  alignedStatic.getContext('2d').getImageData(0, 0, sharedBacking.width, sharedBacking.height).data,
  fractionalOverlay.getContext('2d').getImageData(0, 0, sharedBacking.width, sharedBacking.height).data,
  'static board and dynamic switch raster must align pixel-for-pixel at fractional scale/DPR',
)
const oracle = JSON.parse(execFileSync('python3', ['../tools/c64_train_glyph_oracle.py', '--json'], {encoding: 'utf8'})) as {glyphs: Record<string, number[]>, palette: number[], paletteRgb: number[][]}
assert.deepEqual(C64_TRAIN_GLYPHS, oracle.glyphs, 'train letters must match the sprite glyphs generated by original $6AE5')
assert.deepEqual(C64_TRAIN_PALETTE, oracle.palette, 'train color order must match source table $6B93')
assert.deepEqual(C64_PALETTE_RGB, oracle.paletteRgb.map(rgb => `#${rgb.map(v => v.toString(16).padStart(2, '0')).join('')}`), 'VIC RGB palette must come from the original capture palette')
assert.deepEqual(C64_TRAIN_GLYPH_PLACEMENT, {byteColumn: 2, rowOffset: 1, bytesPerRow: 3}, '$6AE5 writes the upright letter at the source sprite row/byte offset')
execFileSync('python3', ['../tools/export_c64_train_glyphs.py', '--check'])
execFileSync('python3', ['../tools/export_c64_tile_source.py', '--check'])
await ensureC64TileSource()
assert.deepEqual(tileSource.paletteRgb.map(rgb => `#${rgb.map(v => v.toString(16).padStart(2, '0')).join('')}`), C64_PALETTE_RGB, 'raw tile source and VIC RGB table share the same palette')
const spriteOracle = JSON.parse(execFileSync('python3', ['../tools/c64_train_sprite_oracle.py', '--json'], {encoding: 'utf8'})) as number[]
assert.deepEqual(C64_TRAIN_SPRITE, spriteOracle, 'frame $20 must match the original $71AF/$C875 source builder across all 108 levels')
assert.equal(C64_TRAIN_SPRITE.length, 63, 'original VIC train body has 21 rows of three bytes')
const assertNativeTrainMask = (headingX: number, headingY: number, frameId: number, showDestination = false) => {
  const canvas = createCanvas(48, 48), ctx = canvas.getContext('2d')
  drawC64Train(ctx as unknown as CanvasRenderingContext2D, {id: 1, c64PaletteIndex: 5, dest: 0, destLetter: 'A'} as never, 24, 24, headingX, headingY, showDestination)
  const actual = ctx.getImageData(0, 0, 48, 48).data
  const sourceFrame = C64_TRAIN_RENDER_FRAMES[frameId.toString(16).padStart(2, '0')]
  // The source `$6AE5` anchor maps route-point (24,24) to sprite top-left
  // (16,11), independent of this frame's opaque bounding box.
  const left = 16, top = 11
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const localX = x - left, localY = y - top
    let expectedOpaque = false
    if (localX >= 0 && localX < 24 && localY >= 0 && localY < 21) {
      const packed = sourceFrame[localY * 3 + Math.floor(localX / 8)]
      expectedOpaque = ((packed >> (6 - (Math.floor(localX % 8 / 2) * 2))) & 3) !== 0
    }
    if (showDestination && !expectedOpaque) {
      const glyphRow = localY - C64_TRAIN_GLYPH_PLACEMENT.rowOffset
      const glyphColumn = localX - C64_TRAIN_GLYPH_PLACEMENT.byteColumn * 8
      const glyph = C64_TRAIN_GLYPHS.A
      if (glyphRow >= 0 && glyphRow < glyph.length && glyphColumn >= 0 && glyphColumn < 8) {
        const code = (glyph[glyphRow] >> (6 - Math.floor(glyphColumn / 2) * 2)) & 3
        expectedOpaque = code !== 0
      }
    }
    assert.equal(actual[(y * 48 + x) * 4 + 3] !== 0, expectedOpaque, `heading ${headingX},${headingY} must render source frame $${frameId.toString(16)} and its co-aligned destination glyph (${x},${y})`)
  }
}
assertNativeTrainMask(1, 0, 0x2a)
assertNativeTrainMask(0, 1, 0x20)
assertNativeTrainMask(1, 1, 0x30)
assertNativeTrainMask(1, 0, 0x2a, true)
assertNativeTrainMask(1, 1, 0x30, true)
const sourceFrames = JSON.parse(execFileSync('python3', ['../tools/c64_train_sprite_oracle.py', '--frames-json'], {encoding: 'utf8'})) as Record<string, number[]>
assert.deepEqual(C64_TRAIN_FRAMES, sourceFrames, 'all train-turn bitmaps must be copied from the original $C875 frame table')
assert.equal(Object.keys(C64_TRAIN_FRAMES).length, 20, 'the original train turn animation has source frames $20-$33')
assert.equal(c64TrainFrameForHeading(1, 0), 0x2a, 'east/west travel selects the original horizontal source frame $2A')
assert.equal(c64TrainFrameForHeading(0, 1), 0x20, 'north/south travel selects the original near-vertical source frame $20')
assert.equal(c64TrainFrameForHeading(Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)), 0x2e, 'thirty-degree travel selects source frame $2E')
assert.equal(c64TrainFrameForHeading(1, 1), 0x30, 'diagonal travel selects the original source frame nearest its authored bitmap axis')
const traceRows = JSON.parse(execFileSync('python3', ['../tools/c64_tile_trace_oracle.py'], {encoding: 'utf8'})) as Array<{tile: number; entry: number; frames: number[]}>
assert.deepEqual(traceRows.find(row => row.tile === 1 && row.entry === 2)?.frames, [0x2a], 'original horizontal movement writes source frame $2A')
assert.deepEqual(traceRows.find(row => row.tile === 2 && row.entry === 0)?.frames, [0x20], 'original vertical movement writes source frame $20')
assert.ok(traceRows.find(row => row.tile === 4 && row.entry === 2)!.frames.includes(0x24), 'original curved movement advances through authored intermediate bitmap frames')
for (let row = 0; row < 21; row++) assert.equal(C64_TRAIN_SPRITE[row * 3 + 2], 0, `row ${row} reserves its right byte for the separate $6AE5 goal letter`)
const trainCanvas = createCanvas(48, 48), trainCtx = trainCanvas.getContext('2d')
drawC64Train(trainCtx as unknown as CanvasRenderingContext2D, {id: 1, c64PaletteIndex: 5, dest: 0, destLetter: 'A'} as never, 24, 24)
const trainPixels = trainCtx.getImageData(0, 0, 48, 48).data
const expectedTrainRgb = c64TrainColor(5).slice(1).match(/.{2}/g)!.map(channel => Number.parseInt(channel, 16))
let hasSourceTrainColor = false
for (let i = 0; i < trainPixels.length; i += 4) {
  if (trainPixels[i + 3] === 255 && trainPixels[i] === expectedTrainRgb[0] &&
      trainPixels[i + 1] === expectedTrainRgb[1] && trainPixels[i + 2] === expectedTrainRgb[2]) {
    hasSourceTrainColor = true
    break
  }
}
const smoothTrainCanvas = createCanvas(96, 96), shiftedTrainCanvas = createCanvas(96, 96)
const smoothTrainRobot = {id: 1, c64PaletteIndex: 5, dest: 0, destLetter: 'A'} as never
drawC64TrainAtScale(smoothTrainCanvas.getContext('2d') as unknown as CanvasRenderingContext2D,
  smoothTrainRobot, 24, 24, 2, 2, 1, 0, false, true, 0x2a)
drawC64TrainAtScale(shiftedTrainCanvas.getContext('2d') as unknown as CanvasRenderingContext2D,
  smoothTrainRobot, 24.5, 24, 2, 2, 1, 0, false, true, 0x2a)
const smoothTrainPixels = smoothTrainCanvas.getContext('2d').getImageData(0, 0, 96, 96).data
const shiftedTrainPixels = shiftedTrainCanvas.getContext('2d').getImageData(0, 0, 96, 96).data
for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
  const expected = x > 0 ? smoothTrainPixels.slice((y * 96 + x - 1) * 4, (y * 96 + x) * 4) : [0, 0, 0, 0]
  const actual = shiftedTrainPixels.slice((y * 96 + x) * 4, (y * 96 + x + 1) * 4)
  assert.deepEqual(Array.from(actual), Array.from(expected), 'half-source-pixel motion shifts one crisp backing pixel without blended colors')
}
assert.ok(hasSourceTrainColor, 'source $71AF/$C875 body uses the C64 train color without interpolation')
assert.ok(Array.from({length: trainPixels.length / 4}, (_, i) => Array.from(trainPixels.slice(i * 4, i * 4 + 4))).some(rgba => rgba[0] === 255 && rgba[1] === 255 && rgba[2] === 255 && rgba[3] === 255), 'the $6AE5 goal glyph is rendered separately from the body sprite')
const verticalCanvas = createCanvas(48, 48), verticalCtx = verticalCanvas.getContext('2d')
drawC64Train(verticalCtx as unknown as CanvasRenderingContext2D, {id: 1, c64PaletteIndex: 5, dest: 0, destLetter: 'A'} as never, 24, 24, 0, 1)
assert.notDeepEqual(verticalCtx.getImageData(0, 0, 48, 48).data, trainPixels, 'C64 sprite orientation must change between horizontal and vertical track')
const axisBounds = (horizontal: boolean) => {
  const canvas = createCanvas(48, 48), ctx = canvas.getContext('2d')
  drawC64Train(ctx as unknown as CanvasRenderingContext2D, {id: 1, c64PaletteIndex: 5, dest: 0, destLetter: 'A'} as never, 24, 24, horizontal ? 1 : 0, horizontal ? 0 : 1, false)
  const data = ctx.getImageData(0, 0, 48, 48).data
  let minX = 48, minY = 48, maxX = -1, maxY = -1
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) if (data[(y * 48 + x) * 4 + 3]) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  }
  return {minX, minY, maxX, maxY, width: maxX - minX + 1, height: maxY - minY + 1}
}
const verticalBody = axisBounds(false), horizontalBody = axisBounds(true)
assert.ok(verticalBody.height > verticalBody.width, 'native C64 train body is vertical on north/south rails')
assert.ok(horizontalBody.width > horizontalBody.height, 'C64 train body rotates lengthwise to match east/west rails')
assert.ok(Math.abs((verticalBody.minX + verticalBody.maxX + 1) / 2 - 24) < 1, 'vertical train body is centered on the rail path, not shifted to one side')
assert.ok(Math.abs((horizontalBody.minY + horizontalBody.maxY + 1) / 2 - 24) < 1, 'horizontal train body is centered on the rail path, not shifted to one side')
const renderHeading = (degrees: number) => {
  const canvas = createCanvas(64, 64), ctx = canvas.getContext('2d')
  const angle = degrees * Math.PI / 180
  drawC64Train(ctx as unknown as CanvasRenderingContext2D, {id: 1, c64PaletteIndex: 5, dest: 0, destLetter: 'A'} as never, 32, 32, Math.cos(angle), Math.sin(angle), false)
  return ctx.getImageData(0, 0, 64, 64).data
}
const paletteSet = new Set(C64_PALETTE_RGB.map(rgb => rgb.slice(1).match(/.{2}/g)!.map(channel => parseInt(channel, 16)).join(',')))
const nearTurnPixels = renderHeading(43)
for (let i = 0; i < nearTurnPixels.length; i += 4) {
  if (nearTurnPixels[i + 3] === 0) continue
  assert.ok(paletteSet.has(`${nearTurnPixels[i]},${nearTurnPixels[i + 1]},${nearTurnPixels[i + 2]}`), 'source-authored C64 train pixels remain solid palette colors with no antialias blends')
}
assert.notDeepEqual(renderHeading(30), renderHeading(45), 'distinct turn headings render their distinct authored C64 bitmap frames')
assert.equal(c64TrainFrameForHeading(Math.cos(30 * Math.PI / 180), Math.sin(30 * Math.PI / 180)), 0x2e, 'turn-frame selection follows the source sprite masks rather than rotating frame $20')
const stationGlyphCanvas = createCanvas(16, 16), stationGlyphCtx = stationGlyphCanvas.getContext('2d')
drawC64StationGlyph(stationGlyphCtx as unknown as CanvasRenderingContext2D, 'A', 8, 8)
assert.ok(Array.from(stationGlyphCtx.getImageData(0, 0, 16, 16).data).some((value, i, all) => i % 4 === 0 && value === 255 && all[i + 3] === 255), 'train destinations use the original $6AE5 sprite glyphs')
assert.equal(stationGlyphCtx.getImageData(0, 0, 1, 1).data[3], 0, '$6AE5 glyph stays transparent outside its source pixels; no invented black label plate')
assert.equal(c64StationWarningColor(0, 0), null, 'inactive stations do not show a warning flash')
assert.equal(c64StationWarningColor(1, 0), '#e2e256', 'source warning phase 0 uses C64 palette color 7')
assert.equal(c64StationWarningColor(1, 15), '#ed7b62', 'source warning phase 15 switches to C64 palette color 10')
const hudCanvas = createCanvas(320, 200), hudCtx = hudCanvas.getContext('2d')
const a1 = BOARDS.find(board => board.name === 'A1')!
drawC64Hud(hudCtx as unknown as CanvasRenderingContext2D, a1, 15, 8, 259)
const hudPixels = hudCtx.getImageData(96, 24, 24, 24).data
const hudColors = new Set<string>()
for (let i = 0; i < hudPixels.length; i += 4) hudColors.add(`${hudPixels[i]},${hudPixels[i + 1]},${hudPixels[i + 2]}`)
assert.ok(hudColors.has('0,0,0'), 'C64 counter must cover the reserved HUD cell with its black panel')
assert.ok(hudColors.has('255,255,255') && hudColors.has('117,221,255') && hudColors.has('226,226,86'), 'C64 HUD must show its white/cyan/yellow source counter rows')
execFileSync('python3', ['../tools/export_c64_hud_digits.py', '--check'])
assert.equal(c64HudDigits.source, 'tools/unpacked_game.bin ($7643/$C600-$C678, $72EB/$7302/$C719/$C71D)', 'HUD assets must identify the original order/timer/collision routines and source tables')
assert.equal(c64HudDigits.glyphs.length, 10, 'all ten compact source HUD digit records must be exported')
assert.deepEqual(c64HudDigits.glyphs[0].slice(0, 5), [0xc0, 0xcc, 0xcc, 0xcc, 0xc0], 'compact zero rows must match original $C719 data')
assert.equal(c64HudDigits.orderMasks.length, 10, 'all ten large order glyph masks must be exported')
assert.deepEqual(c64HudDigits.orderMasks[0], [0x00, 0x00, 0x3c, 0x3c, 0x3c, 0x3c, 0x3c, 0x3c, 0x00, 0x00], 'large zero mask rows must match original $C614 data')
const sourceDigitCanvas = createCanvas(320, 200), sourceDigitCtx = sourceDigitCanvas.getContext('2d')
drawC64Hud(sourceDigitCtx as unknown as CanvasRenderingContext2D, a1, 5, 10, 0)
const referenceColors = c64HudRasterReference.palette as Record<string, string>
const referenceRows = c64HudRasterReference.rows as string[]
assert.equal(referenceRows.length, 24, 'source A1 HUD raster reference must contain 24 rows')
for (let y = 0; y < 24; y++) {
  assert.equal(referenceRows[y].length, 24, `source A1 HUD raster row ${y} must contain 24 pixels`)
  for (let x = 0; x < 24; x++) {
    const pixel = Array.from(sourceDigitCtx.getImageData(96 + x, 24 + y, 1, 1).data)
    const expected = referenceColors[referenceRows[y][x]]
    assert.equal(`#${pixel.slice(0, 3).map(value => value.toString(16).padStart(2, '0')).join('')}`, expected, `production HUD raster matches original A1 source pixel ${x},${y}`)
  }
}
const sourceShapesByGame: Record<string, number[]> = {
  A: [1, 1, 1], B: [2, 2, 2], C: [3, 3, 3], D: [5, 5, 5],
  E: [5, 5, 5], F: [6, 6, 6], G: [1, 2, 3], H: [4, 5, 6],
  I: [1, 2, 3], J: [4, 5, 6], K: [2, 4, 5], L: [1, 4, 6],
}
const inheritedPanelImage = await loadImage(resolve(publicGfx, 'boards', 'board_A1.png'))
const inheritedPanelCanvas = createCanvas(72, 192), inheritedPanelCtx = inheritedPanelCanvas.getContext('2d')
inheritedPanelCtx.drawImage(inheritedPanelImage, 240, 0, 72, 192, 0, 0, 72, 192)
const inheritedPanelPixels = inheritedPanelCtx.getImageData(0, 0, 72, 192).data
for (const board of BOARDS) {
  const blanks = board.tiles.flatMap((row, y) => row.flatMap((tile, x) => tile === 0 ? [{x, y}] : []))
  assert.equal(blanks.length, 1, `${board.name} source map declares exactly one reserved empty HUD cell`)
  const expected = {x: blanks[0].x * 24, y: blanks[0].y * 24}
  assert.deepEqual(c64HudPosition(board), expected, `${board.name} places HUD in its own empty source tile`)
  const target = createCanvas(320, 200), targetCtx = target.getContext('2d')
  drawC64Hud(targetCtx as unknown as CanvasRenderingContext2D, board, 15, 8, 259)
  const sourceBox = targetCtx.getImageData(expected.x, expected.y, 24, 24).data
  assert.ok(sourceBox.some((_, i) => i % 4 === 3 && sourceBox[i] > 0), `${board.name} paints only its reserved HUD tile`)
  assert.equal(c64HudPosition({tiles: []}), null, 'boards with no reserved cell must not erase track art')
}
for (const [name, x, y] of [['E1', 48, 24], ['F1', 144, 144]] as const) {
  const board = BOARDS.find(item => item.name === name)!
  assert.deepEqual(c64HudPosition(board), {x, y}, `${name} HUD location matches the active original-screen capture`)
}
const logoPath = resolve(publicGfx, 'logo.png')
const sourceLogoPath = resolve(root, 'tools/visuals/logo.png')
assert.ok(existsSync(logoPath), 'missing original C64 LOCOMOTION side-logo asset')
const logo = await loadImage(logoPath)
assert.deepEqual([logo.width, logo.height], [80, 200], 'native C64 side logo dimensions')
assert.deepEqual(readFileSync(logoPath), readFileSync(sourceLogoPath), 'logo must be cropped from original C64 bitmap screen')
const brandLogoPath = resolve(publicGfx, 'logo-brand.png')
const sourceBrandLogoPath = resolve(root, 'tools/visuals/logo-brand.png')
const brandLogo = await loadImage(brandLogoPath)
assert.deepEqual([brandLogo.width, brandLogo.height], [70, 193], 'UI logo crop excludes neighboring screen artifacts')
assert.deepEqual(readFileSync(brandLogoPath), readFileSync(sourceBrandLogoPath), 'UI logo must use the clean crop of the source side panel')
const titleLogo = await loadImage(resolve(publicGfx, 'menu-title-logo.png'))
assert.deepEqual([titleLogo.width, titleLogo.height], [245, 45], 'horizontal C64 title mark crop includes its complete source bounds')
const titleLogoCanvas = createCanvas(titleLogo.width, titleLogo.height), titleLogoCtx = titleLogoCanvas.getContext('2d')
titleLogoCtx.drawImage(titleLogo, 0, 0)
const titleLogoPixels = titleLogoCtx.getImageData(0, 0, titleLogo.width, titleLogo.height).data
assert.equal(titleLogoPixels[3], 0, 'title mark crop keeps the header panel transparent')
const menuRaster = await loadImage(resolve(root, 'tools/visuals/c64-menu-title-source.png'))
assert.deepEqual([menuRaster.width, menuRaster.height], [320, 200], 'title logo source is the native C64 menu raster')
const sourceCropCanvas = createCanvas(245, 45), sourceCropCtx = sourceCropCanvas.getContext('2d')
sourceCropCtx.drawImage(menuRaster, 40, 15, 245, 45, 0, 0, 245, 45)
const sourceCrop = sourceCropCtx.getImageData(0, 0, 245, 45).data
const expectedTitleLogo = new Uint8ClampedArray(titleLogoPixels.length)
for (let y = 0; y < 45; y++) {
  for (let x = 0; x < 245; x++) {
    const sourceI = (y * 245 + x) * 4
    if (sourceCrop[sourceI] === 68 && sourceCrop[sourceI + 1] === 68 && sourceCrop[sourceI + 2] === 68) continue
    const targetI = (y * titleLogo.width + x) * 4
    expectedTitleLogo[targetI] = sourceCrop[sourceI]
    expectedTitleLogo[targetI + 1] = sourceCrop[sourceI + 1]
    expectedTitleLogo[targetI + 2] = sourceCrop[sourceI + 2]
    expectedTitleLogo[targetI + 3] = 255
  }
}
assert.deepEqual(Buffer.from(titleLogoPixels), Buffer.from(expectedTitleLogo), 'title logo must preserve the complete original crop, including its bottom wheel outline, and key only the panel fill')
const c64Rgb = ['#000000', '#ffffff', '#883932', '#73e4ee', '#bf57bf', '#65cd65', '#5759e4', '#e2e256', '#dd8831', '#8e592e', '#ed7b62', '#5b5b5b', '#aaaaaa', '#adffad', '#75ddff', '#e2e2e2']
assert.deepEqual(Array.from({length: 13}, (_, i) => c64Rgb[sourceRobotRingByte(0, i)]), Array.from({length: 13}, (_, i) => c64TrainColor(i)), 'per-spawn train colors must follow the original rotating $6B93 ring')
assert.equal(isOriginalBoardName('A1'), true)
assert.equal(isOriginalBoardName('L3'), true)
assert.equal(isOriginalBoardName('U:TEST'), false)
for (const levelIdx of [10, 13, 16]) {
  assert.equal(boardNameOf(levelIdx), 'B1', `absolute campaign level ${levelIdx} (B10/B13/B16) must use original board B1`)
}
assert.deepEqual(
  Array.from({length: 9}, (_, index) => boardNameOf(55 + index)),
  ['G1', 'G2', 'G3', 'G1', 'G3', 'G2', 'G3', 'G2', 'G1'],
  'G55-G63 board order must follow the nine original DATA level records, not an assumed 3-board cycle',
)
for (const [boardName, backgroundColor] of [['G1', 5], ['G2', 7], ['G3', 11]] as const) {
  const boardColors = decodeTileBytes(tileSource.boards[boardName].cellColorsB64)
  assert.equal(boardColors[3], backgroundColor, `${boardName} must retain its original per-Brett SHAPES Color-RAM background`)
}

for (let tile = 1; tile <= 18; tile++) {
  assert.equal(c64PartnerTile(tile), tile % 2 ? tile + 1 : tile - 1, `switch partner for tile ${tile}`)
}
for (const [closed, open] of [[25, 26], [27, 28]]) {
  assert.equal(c64PartnerTile(closed), open)
  assert.equal(c64PartnerTile(open), closed)
}
assert.equal(c64PartnerTile(0), null)

for (const board of BOARDS) {
  assert.match(board.name, /^[A-L][1-3]$/)
  const boardPath = resolve(publicGfx, 'boards', `board_${board.name}.png`)
  const sourceBoardPath = resolve(root, 'tools/visuals', `board_${board.name}.png`)
  const overlayPath = resolve(publicGfx, 'switches', `switch_${board.name}.png`)
  const sourceOverlayPath = resolve(root, 'tools/visuals', `switch_${board.name}.png`)
  assert.ok(existsSync(boardPath), `missing exact C64 board ${board.name}`)
  assert.ok(existsSync(overlayPath), `missing per-board C64 switch overlay ${board.name}`)
  const image = await loadImage(boardPath)
  assert.deepEqual([image.width, image.height], [320, 200], `${board.name} retains the complete C64 raster and original right/bottom bands`)
  const screenCanvas = createCanvas(320, 200), screenCtx = screenCanvas.getContext('2d')
  screenCtx.drawImage(image, 0, 0)
  const rightBand = screenCtx.getImageData(312, 0, 8, 192).data
  const bottomBand = screenCtx.getImageData(0, 192, 320, 8).data
  for (const [name, pixels] of [['right', rightBand], ['bottom', bottomBand]] as const) {
    for (let i = 0; i < pixels.length; i += 4) {
      assert.deepEqual(Array.from(pixels.slice(i, i + 3)), [0, 0, 0], `${board.name} ${name} band stays black like the full-screen C64 reference`)
    }
  }
  const screenPixels = screenCtx.getImageData(240, 0, 72, 192).data
  const sideColors = new Set<string>()
  for (let i = 0; i < screenPixels.length; i += 4) sideColors.add(`${screenPixels[i]},${screenPixels[i + 1]},${screenPixels[i + 2]}`)
  assert.ok(sideColors.size >= 4, `${board.name} visible right-side C64 title panel must remain inside the active picture`)
  const sourceBoard = tileSource.boards[board.name]
  assert.ok(sourceBoard, `${board.name} must have a directly extracted tile/palette record`)
  const displayedBoard = Number(board.name[1])
  const sourceBrett = board.name[0] === 'A' || board.name[0] === 'J' ? 4 - displayedBoard : displayedBoard
  assert.equal(sourceBoard.shape, sourceShapesByGame[board.name[0]][sourceBrett - 1], `${board.name} uses the SHAPES selector stored for this exact Brett in its original DATA file`)
  assert.deepEqual(sourceBoard.tiles.map(row => row.slice(0, 10)), board.tiles, `${board.name} tile IDs come directly from source DATA`)
  const rawTileCanvas = createCanvas(240, 192), rawTileCtx = rawTileCanvas.getContext('2d')
  const charset = decodeTileBytes(tileSource.shapes[String(sourceBoard.shape)])
  const boardColors = decodeTileBytes(sourceBoard.cellColorsB64)
  if (board.name === 'A1') {
    assert.equal(boardColors[3], 5, 'A1 keeps its original green Color-RAM ground palette')
  }
  if (board.name === 'B1') {
    assert.equal(boardColors[3], 7, 'B1 must load SHAPES2 through the original selector path and capture its yellow Color-RAM ground, not inherit SHAPES1 green/ballast colors')
    assert.deepEqual(
      [[sourceBoard.tiles[0][5], sourceBoard.switches['5,0']?.partner], [sourceBoard.tiles[7][5], sourceBoard.switches['5,7']?.partner]],
      [[11, 12], [17, 18]],
      'B1 switch cells beside stations A and B retain their original selector/partner tile pairs',
    )
    for (const [x, y] of [[9, 17], [48, 10], [100, 8], [100, 15], [100, 20]] as const) {
      const pixel = screenCtx.getImageData(x, y, 1, 1).data
      assert.deepEqual(Array.from(pixel.slice(0, 3)), [226, 226, 86], `B1 source pixel ${x},${y} stays yellow background; no false 8px artifact or track bed`)
    }
  }
  for (let tileY = 0; tileY < 8; tileY++) for (let tileX = 0; tileX < 10; tileX++) {
    const tileCode = sourceBoard.tiles[tileY][tileX]
    const tileOffset = tileCode * 72
    assert.ok(tileOffset + 72 <= charset.length, `${board.name} tile $${tileCode.toString(16)} retains all 72 source bitmap bytes`)
    const colorOffset = (tileY * 13 + tileX) * 36
    for (let band = 0; band < 3; band++) for (let ch = 0; ch < 3; ch++) for (let scan = 0; scan < 8; scan++) {
      const packed = charset[tileOffset + band * 24 + ch * 8 + scan]
      for (let pair = 0; pair < 4; pair++) {
        const paletteIndex = boardColors[colorOffset + (band * 3 + ch) * 4 + ((packed >> (6 - pair * 2)) & 3)]
        rawTileCtx.fillStyle = C64_PALETTE_RGB[paletteIndex]
        rawTileCtx.fillRect(tileX * 24 + ch * 8 + pair * 2, tileY * 24 + band * 8 + scan, 2, 1)
      }
    }
  }
  assert.deepEqual(rawTileCtx.getImageData(0, 0, 240, 192).data, screenCtx.getImageData(0, 0, 240, 192).data, `${board.name} 10x8 track tiles and its selected SHAPES charset reconstruct the source playfield pixel-for-pixel`)
  assert.deepEqual(screenCtx.getImageData(240, 0, 72, 192).data, inheritedPanelPixels, `${board.name} preserves the A1-inherited LOCOMOTION decoration panel without per-level charset artifacts`)
  assert.deepEqual(readFileSync(boardPath), readFileSync(sourceBoardPath), `${board.name} public raster must match the generated board with its inherited title panel`)
  assert.deepEqual(readFileSync(overlayPath), readFileSync(sourceOverlayPath), `${board.name} switches must retain their original screen color RAM`)
  const overlayImage = await loadImage(overlayPath)
  const overlayCanvas = createCanvas(240, 192)
  const overlayCtx = overlayCanvas.getContext('2d')
  overlayCtx.drawImage(overlayImage, 0, 0)
  const pixels = overlayCtx.getImageData(0, 0, 240, 192).data
  const graph = buildGraph(0, board)
  const switchCells = new Set(graph.junctions.map(j => `${Math.floor(j.vertex.px / 24)},${Math.floor(j.vertex.py / 24)}`))
  assert.deepEqual(
    Object.keys(hiddenCapture.boards[board.name].switches).sort(),
    Object.keys(sourceBoard.switches).sort(),
    `${board.name} retains exactly the one-at-a-time alternate source captures`
  )
  for (let y = 0; y < 8; y++) for (let x = 0; x < 13; x++) {
    const tile = sourceBoard.tiles[y][x]
    const partner = c64PartnerTile(tile)
    const state = sourceBoard.switches[`${x},${y}`]
    assert.equal(!!state, partner !== null, `${board.name} cell ${x},${y} must retain precisely the source-built alternate palette for switch tiles`)
    if (state) {
      assert.equal(state.tile, tile, `${board.name} switch state ${x},${y} identifies its source tile`)
      assert.equal(state.partner, partner, `${board.name} switch state ${x},${y} identifies the original partner tile`)
      assert.equal(decodeTileBytes(state.cellColorsB64).length, 36, `${board.name} switch state ${x},${y} stores all 9 character palettes`)
      const archivedState = hiddenCapture.boards[board.name].switches[`${x},${y}`]
      assert.ok(archivedState, `${board.name} keeps offscreen RAM for alternate switch state ${x},${y}`)
      assert.deepEqual([archivedState.tile, archivedState.partner], [tile, partner], `${board.name} offscreen switch archive identifies its source states`)
      assert.equal(Buffer.from(archivedState.cellsB64, 'base64').length, 64 * 12, `${board.name} preserves all clipped source cells after switch ${x},${y}`)
    }
  }
  for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) {
    const hasSwitch = switchCells.has(`${x},${y}`)
    const alpha = pixels[((y * 24 + 12) * 240 + x * 24 + 12) * 4 + 3]
    assert.equal(alpha > 0, hasSwitch, `${board.name} cell ${x},${y} alternate-state art must align with the C64 logic map`)
  }
  const allOpenGraph = buildGraph(0, board)
  for (const junction of allOpenGraph.junctions) junction.state = 1
  const directSwitchCanvas = createCanvas(240, 192), directSwitchCtx = directSwitchCanvas.getContext('2d')
  drawC64SwitchTiles(directSwitchCtx as unknown as CanvasRenderingContext2D, allOpenGraph)
  assert.deepEqual(directSwitchCtx.getImageData(0, 0, 240, 192).data, pixels, `${board.name} live switches render directly from source tile bytes and that cell's captured color RAM`)
}
for (let sheetN = 1; sheetN <= 6; sheetN++) {
  const sheetPath = resolve(publicGfx, 'tiles', `tiles_${sheetN}.png`)
  const sourcePath = resolve(root, 'tools/visuals', `tiles_${sheetN}.png`)
  assert.ok(existsSync(sheetPath), `missing C64 tile sheet ${sheetN}`)
  const image = await loadImage(sheetPath)
  assert.deepEqual([image.width, image.height], [240, 192], `C64 tile sheet ${sheetN} dimensions`)
  assert.deepEqual(readFileSync(sheetPath), readFileSync(sourcePath), `tile sheet ${sheetN} must be an exact source capture`)
  const cv = createCanvas(240, 192), ctx = cv.getContext('2d')
  ctx.drawImage(image, 0, 0)
  const data = ctx.getImageData(0, 0, 240, 192).data
  for (let tile = 1; tile <= 18; tile++) {
    const colors = new Set<string>()
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      const i = ((Math.floor(tile / 10) * 24 + y) * 240 + (tile % 10) * 24 + x) * 4
      colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`)
    }
    assert.ok(colors.size > 1, `tile sheet ${sheetN} switch tile ${tile} must contain recovered art, not a blank placeholder`)
  }
}

console.log(`C64 graphics parity ok: ${BOARDS.length} exact boards, $71AF/$C875 train body across 108 levels, 6 tile sheets, 12 $6AE5 goal glyphs, all switch partner states`)

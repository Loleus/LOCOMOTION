import assert from 'node:assert/strict'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { readFile } from 'node:fs/promises'
import {
  C64_PALETTE_RGB,
  c64StationMarkerPosition,
  c64TrainArtifactPosition,
  drawC64StationGlyph,
  drawC64StationMarker,
  drawC64Train,
  drawC64TrainArtifact,
} from '../src/game/render/c64Train'

assert.deepEqual(c64StationMarkerPosition(228, 12, 0, 24), { x: 220, y: 11 }, 'A1 vertical station letter matches source capture beside the rail')
assert.deepEqual(c64StationMarkerPosition(108, 108, 24, 0), { x: 108, y: 99 }, 'A1 horizontal station letter matches source capture above the rail')

const north = c64TrainArtifactPosition(36, 12, 0, -1)
assert.deepEqual(north, { x: 25, y: 3 }, 'northbound artifact belongs in the upper-left tile corner at destination-letter height')
assert.deepEqual(c64TrainArtifactPosition(36, 12, 0, 1), { x: 25, y: 10 }, 'southbound artifact stays beside the train, below its destination glyph')
assert.deepEqual(c64TrainArtifactPosition(36, 12, 1, 0), { x: 25, y: 1 }, 'eastbound artifact stays beside the train at the upper edge')
assert.deepEqual(c64TrainArtifactPosition(36, 12, -1, 0), { x: 25, y: 18 }, 'westbound artifact stays beside the train at the lower edge')
assert.equal(c64TrainArtifactPosition(36, 12, 0, 0), null, 'a stationary train has no directional offset')
for (const [before, after, direction] of [
  [c64TrainArtifactPosition(36, 23.9, 0, -1), c64TrainArtifactPosition(36, 24.1, 0, -1), 'north'],
  [c64TrainArtifactPosition(36, 23.9, 0, 1), c64TrainArtifactPosition(36, 24.1, 0, 1), 'south'],
  [c64TrainArtifactPosition(23.9, 36, 1, 0), c64TrainArtifactPosition(24.1, 36, 1, 0), 'east'],
  [c64TrainArtifactPosition(23.9, 36, -1, 0), c64TrainArtifactPosition(24.1, 36, -1, 0), 'west'],
] as const) {
  assert.ok(before && after && Math.abs(after.x - before.x) <= 1 && Math.abs(after.y - before.y) <= 1, `${direction} artifact must not jump when the train crosses a tile boundary`)
}

const rects: { x: number; y: number; w: number; h: number; color: string }[] = []
let fillStyle = ''
const context = {
  get fillStyle() { return fillStyle },
  set fillStyle(value: string) { fillStyle = value },
  save() {},
  restore() {},
  fillRect(x: number, y: number, w: number, h: number) { rects.push({ x, y, w, h, color: fillStyle }) },
} as unknown as CanvasRenderingContext2D

drawC64TrainArtifact(context, north!.x, north!.y)
assert.ok(rects.length > 5 && rects.every(({ w, h }) => w > 0 && h > 0), 'artifact should be a crisp multi-color pixel-art mark')
rects.length = 0
// No `bonus` property: the visual artifact is present on every train and is
// deliberately independent from the gameplay bonus flag.
drawC64Train(context, { destLetter: 'B', c64PaletteIndex: 2, angle: -Math.PI / 2 } as any, 36, 12, 0, -1, true)
assert.ok(rects.some(({ x, y, w, h, color }) => x === 26 && y === north!.y && w === 3 && h === 1 && color === C64_PALETTE_RGB[9]), 'northbound trains draw the artifact beside their destination glyph')
rects.length = 0
drawC64Train(context, { destLetter: 'B', c64PaletteIndex: 2, angle: Math.PI / 2 } as any, 36, 12, 0, 1, true)
assert.ok(rects.some(({ x, y, w, h }) => x === 26 && y === 10 && w === 3 && h === 1), 'southbound trains draw a distinct artifact below the destination glyph')

rects.length = 0
drawC64StationGlyph(context, 'A', 40, 20)
assert.ok(rects.some(({ x, y, w, h }) => x === 40 && y === 17 && w === 2 && h === 1), 'destination glyph pixels remain source-derived and transparent')
assert.ok(!rects.some(({ x, y, w, h }) => x === 36 && y === 17 && w === 8 && h === 6), 'train destination glyph does not gain a station plate')
rects.length = 0
drawC64StationMarker(context, 'A', 40, 20)
assert.ok(rects.some(({ x, y, w, h, color }) => x === 36 && y === 17 && w === 8 && h === 6 && color === C64_PALETTE_RGB[0]), 'station letter uses the original black backing plate')
assert.ok(rects.some(({ x, y, w, h, color }) => x === 40 && y === 17 && w === 2 && h === 1 && color === C64_PALETTE_RGB[7]), 'station letter is yellow by default')

// Repaint the three A1 station markers over the original source bitmap layer.
// A zero diff pins their exact source-capture position, yellow ink and black plate.
const bitmap = await loadImage(await readFile('../tools/visuals/c64-game-start-bitmap-layer-cell-1-0.png'))
const boardCanvas = createCanvas(320, 200)
const boardContext = boardCanvas.getContext('2d')
boardContext.drawImage(bitmap, 0, 0)
const original = boardContext.getImageData(0, 0, 320, 200).data.slice()
for (const [letter, station, track] of [
  ['A', [228, 12], [0, 24]],
  ['B', [60, 108], [0, -24]],
  ['C', [108, 108], [24, 0]],
] as const) {
  const position = c64StationMarkerPosition(station[0], station[1], track[0], track[1])
  drawC64StationMarker(boardContext as unknown as CanvasRenderingContext2D, letter, position.x, position.y)
}
const repainted = boardContext.getImageData(0, 0, 320, 200).data
let sourceDiffPixels = 0
for (let i = 0; i < original.length; i += 4) {
  if (original[i] !== repainted[i] || original[i + 1] !== repainted[i + 1] || original[i + 2] !== repainted[i + 2]) sourceDiffPixels++
}
assert.equal(sourceDiffPixels, 0, 'A1 station plates must repaint pixel-for-pixel over the original bitmap capture')

console.log('C64 train art: artifact on all headings/trains; station labels match A1 capture pixel-for-pixel')

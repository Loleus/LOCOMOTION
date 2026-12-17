import assert from 'node:assert/strict'
import {
  C64_MOUSE_SPRITE_BYTES,
  C64_MOUSE_HOTSPOT_X,
  C64_MOUSE_HOTSPOT_Y,
  C64_MOUSE_SPRITE_HEIGHT,
  C64_MOUSE_SPRITE_RUNS,
  drawC64MouseCursor,
  C64_MOUSE_SPRITE_WIDTH,
  gameCanvasCursor,
} from '../src/game/render/c64Cursor'

// VIC-II sprite 7 at $0E00, transcribed directly from tools/unpacked_game.bin.
const sourceBytes = Uint8Array.from([
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x10, 0x00, 0x00, 0x18, 0x00, 0x00, 0x1c, 0x00, 0x00, 0x1e, 0x00,
  0x00, 0x1f, 0x00, 0x00, 0x1f, 0x80, 0x00, 0x1f, 0xc0, 0x00, 0x1e, 0x00,
  0x00, 0x13, 0x00, 0x00, 0x03, 0x00, 0x00, 0x01, 0x80, 0x00, 0x01, 0x80,
  0x00, 0x00, 0xc0,
])
assert.deepEqual([...C64_MOUSE_SPRITE_BYTES], [...sourceBytes], 'cursor sprite bytes stay identical to the source VIC-II data')

// Expanding the precomputed drawing runs must reproduce every source bit.
const raster = new Uint8Array(C64_MOUSE_SPRITE_WIDTH * C64_MOUSE_SPRITE_HEIGHT)
for (const run of C64_MOUSE_SPRITE_RUNS) {
  for (let x = run.x; x < run.x + run.width; x++) raster[run.y * C64_MOUSE_SPRITE_WIDTH + x] = 1
}
let opaquePixels = 0
for (let y = 0; y < C64_MOUSE_SPRITE_HEIGHT; y++) {
  for (let x = 0; x < C64_MOUSE_SPRITE_WIDTH; x++) {
    const bit = y * C64_MOUSE_SPRITE_WIDTH + x
    const expected = (sourceBytes[Math.floor(bit / 8)] & (0x80 >> (bit % 8))) !== 0
    assert.equal(raster[bit] !== 0, expected, `sprite pixel ${x},${y} matches source bit`)
    if (expected) opaquePixels++
  }
}
assert.equal(opaquePixels, 43, 'source sprite contains 43 opaque pixels')
const coords = [...raster].flatMap((pixel, index) => pixel ? [[index % C64_MOUSE_SPRITE_WIDTH, Math.floor(index / C64_MOUSE_SPRITE_WIDTH)]] : [])
assert.deepEqual(coords[0], [11, 8], 'original transparent margin is retained')
assert.deepEqual(coords.at(-1), [17, 20], 'last opaque source pixel is preserved')
assert.deepEqual([C64_MOUSE_HOTSPOT_X, C64_MOUSE_HOTSPOT_Y], coords[0], 'mouse hotspot is the visible arrow tip')

const drawnRects: number[][] = []
const fakeContext = {
  fillRect: (x: number, y: number, width: number, height: number) => drawnRects.push([x, y, width, height]),
} as unknown as CanvasRenderingContext2D
drawC64MouseCursor(fakeContext, { x: 100, y: 50 })
assert.deepEqual(drawnRects[0], [100, 50, 1, 1], 'the visible arrow tip and interaction point coincide')

assert.equal(gameCanvasCursor('c64'), 'auto', 'keep the native C64 mouse cursor as a fallback until the HD-style overlay is active')
assert.equal(gameCanvasCursor('hd'), 'none', 'hide the system cursor while the HD software cursor is drawn')
console.log('C64 source mouse cursor regression passed (sprite 7, $0E00, 7×13 opaque footprint).')

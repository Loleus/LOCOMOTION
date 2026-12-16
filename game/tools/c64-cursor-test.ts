import assert from 'node:assert/strict'
import { C64_MOUSE_SPRITE_BYTES, gameCanvasCursor } from '../src/game/render/c64Cursor'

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

const c64Cursor = gameCanvasCursor('c64')
assert.ok(c64Cursor?.startsWith('url("data:image/svg+xml,'), 'C64 mode installs an inline cursor image')
assert.match(c64Cursor!, /\) 0 0, auto$/, 'the source sprite retains the original top-left hotspot')
assert.equal(gameCanvasCursor('hd'), undefined, 'ROBOT HD keeps the browser/system cursor')

const svgUri = c64Cursor!.match(/url\("(data:image\/svg\+xml,[^"]+)"\)/)?.[1]
assert.ok(svgUri, 'cursor image is a data URI')
const svg = decodeURIComponent(svgUri!.slice('data:image/svg+xml,'.length))
assert.match(svg, /width="24" height="21" viewBox="0 0 24 21"/)
const drawnPixels = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1"\/>/g)]
assert.equal(drawnPixels.length, 43, 'source sprite contains 43 opaque pixels')
const pixelCoords = drawnPixels.map(match => [Number(match[1]), Number(match[2])])
assert.deepEqual(pixelCoords[0], [11, 8], 'original sprite transparent margin is retained')
assert.deepEqual(pixelCoords.at(-1), [17, 20], 'last opaque source pixel is preserved')
assert.equal(Math.min(...pixelCoords.map(([x]) => x)), 11)
assert.equal(Math.max(...pixelCoords.map(([x]) => x)), 17)
assert.equal(Math.min(...pixelCoords.map(([, y]) => y)), 8)
assert.equal(Math.max(...pixelCoords.map(([, y]) => y)), 20)
console.log('C64 source mouse cursor regression passed (sprite 7, $0E00, 7×13 opaque footprint).')

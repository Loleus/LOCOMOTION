import { createCanvas, loadImage } from '@napi-rs/canvas'
import { resolve } from 'node:path'
import { C64_PALETTE_RGB, c64StationMarkerPosition, c64StationWarningColor, drawC64StationMarker } from '../src/game/render/c64Train'

const checks = [
  { name: 'A', station: [228, 12] as const, track: [0, 24] as const, expected: { x: 220, y: 11 } },
  { name: 'B', station: [60, 108] as const, track: [0, -24] as const, expected: { x: 52, y: 107 } },
  { name: 'C', station: [108, 108] as const, track: [24, 0] as const, expected: { x: 108, y: 99 } },
]

for (const check of checks) {
  const [sx, sy] = check.station
  const [tx, ty] = check.track
  const marker = c64StationMarkerPosition(sx, sy, tx, ty)
  if (JSON.stringify(marker) !== JSON.stringify(check.expected)) {
    throw new Error(`${check.name}: marker position ${JSON.stringify(marker)} != ${JSON.stringify(check.expected)}`)
  }
  const calls: Array<{ color: string; rect: number[] }> = []
  const ctx = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      calls.push({ color: this.fillStyle, rect: [x, y, w, h] })
    },
  } as unknown as CanvasRenderingContext2D
  drawC64StationMarker(ctx, check.name, marker.x, marker.y)
  const backing = calls[0]
  const expectedBacking = [marker.x - 4, marker.y - 3, 8, 8]
  if (!backing || backing.color !== '#000000' || JSON.stringify(backing.rect) !== JSON.stringify(expectedBacking)) {
    throw new Error(`${check.name}: $7321 must redraw one source 8x8 black station cell at ${JSON.stringify(expectedBacking)}`)
  }
  if (calls.length < 2 || calls.slice(1).some(call => call.color !== '#e2e256')) {
    throw new Error(`${check.name}: $7321 station cell must retain the source-yellow glyph over its black 8x8 cell`)
  }
}

for (const [phase, paletteIndex] of [[0, 7], [15, 10]] as const) {
  const color = c64StationWarningColor(1, phase)
  if (color !== C64_PALETTE_RGB[paletteIndex]) {
    throw new Error(`warning phase ${phase}: expected source palette ${paletteIndex}, got ${color}`)
  }
  const calls: Array<{ color: string; rect: number[] }> = []
  const ctx = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      calls.push({ color: this.fillStyle, rect: [x, y, w, h] })
    },
  } as unknown as CanvasRenderingContext2D
  drawC64StationMarker(ctx, 'A', 220, 11, color!)
  if (calls.length < 2 || calls[0].color !== '#000000' || JSON.stringify(calls[0].rect) !== JSON.stringify([216, 8, 8, 8]) ||
      calls.slice(1).some(call => call.color !== color)) {
    throw new Error(`warning phase ${phase}: expected the source 8x8 cell plus glyph-only recoloring in ${color}`)
  }
}

// The committed static board capture stops before $7321. Reconstruct its
// original station redraw and compare the complete 8x8 cells to the natural
// post-$7321 bitmap capture, including the black lower rows.
const sourceBoard = await loadImage(resolve(process.cwd(), 'public/gfx/c64/boards/board_A1.png'))
const sourceAfterStationScan = await loadImage(resolve(process.cwd(), '../tools/visuals/c64-game-start-bitmap-layer-cell-1-0.png'))
const rendered = createCanvas(320, 200)
const renderedCtx = rendered.getContext('2d')
renderedCtx.drawImage(sourceBoard, 0, 0)
for (const [letter, sx, sy, tx, ty] of [
  ['A', 228, 12, 0, 24],
  ['B', 60, 108, 0, -24],
  ['C', 108, 108, 24, 0],
] as const) {
  const p = c64StationMarkerPosition(sx, sy, tx, ty)
  drawC64StationMarker(renderedCtx as unknown as CanvasRenderingContext2D, letter, p.x, p.y)
}
const renderedPixels = renderedCtx.getImageData(0, 0, 320, 200).data
const sourceCanvas = createCanvas(320, 200)
const sourceCtx = sourceCanvas.getContext('2d')
sourceCtx.drawImage(sourceAfterStationScan, 0, 0)
const sourcePixels = sourceCtx.getImageData(0, 0, 320, 200).data
for (const [letter, left, top] of [['A', 216, 8], ['B', 48, 104], ['C', 104, 96]] as const) {
  let mismatches = 0
  for (let y = top; y < top + 8; y++) for (let x = left; x < left + 8; x++) {
    const i = (y * 320 + x) * 4
    if (renderedPixels[i] !== sourcePixels[i] || renderedPixels[i + 1] !== sourcePixels[i + 1] ||
        renderedPixels[i + 2] !== sourcePixels[i + 2]) mismatches++
  }
  if (mismatches !== 0) throw new Error(`${letter}: source $7321 station cell differs at ${mismatches}/64 pixels`)
}

console.log('C64 station overlay matches original $7321/$7465 8x8 cells (0 pixel mismatches) and $6BAF glyph colors 7/10')

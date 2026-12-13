import { C64_PALETTE_RGB, c64TrainFrameForHeading, drawC64Train } from '../src/game/render/c64Train'

const frame = c64TrainFrameForHeading(0, -1)
if (frame !== 0x20) throw new Error(`source northbound frame should be $20, got $${frame.toString(16)}`)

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

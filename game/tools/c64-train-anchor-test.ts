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

// A1 station B's source route point is (60,108). The original $6AE5 writes
// destination A into sprite byte 3, first visible glyph row at screen y=96.
drawC64Train(ctx, { id: 1, destLetter: 'A', c64PaletteIndex: 0 } as never, 60, 108, 0, -1)
const sourcePair = pixels.find(({ color, rect }) =>
  color === C64_PALETTE_RGB[1] && JSON.stringify(rect) === JSON.stringify([72, 96, 2, 1]))
if (!sourcePair) throw new Error('A glyph first two pixels are not at the source sprite Y anchor (72,96)')

console.log('C64 northbound $20 sprite uses fixed source anchor; A glyph first pair is at (72,96)')

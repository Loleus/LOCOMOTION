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
// bitmap-space top-left (52,95). Check a body pixel only. The separate glyph
// byte is intentionally not asserted here: its final visibility is unresolved
// against the user's source-video evidence.
drawC64Train(ctx, { id: 1, destLetter: 'A', c64PaletteIndex: 0 } as never, 60, 108, 0, -1)
const sourceBodyPixel = pixels.find(({ color, rect }) =>
  color === C64_PALETTE_RGB[1] && JSON.stringify(rect) === JSON.stringify([54, 95, 2, 1]))
if (!sourceBodyPixel) throw new Error('northbound body is not drawn at the source sprite anchor (52,95)')

console.log('C64 northbound $20 train body uses the source sprite anchor (52,95); glyph visibility is not asserted')

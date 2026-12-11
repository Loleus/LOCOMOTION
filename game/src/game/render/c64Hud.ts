/** Compact C64 game counters painted into the original black HUD window.
 * The board bitmap intentionally leaves this dynamic area empty; the original
 * game filled it each frame with remaining orders, crash budget and time. */
const DIGITS: Record<string, readonly string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
}

const drawNumber = (ctx: CanvasRenderingContext2D, value: number, width: number, x: number, y: number, color: string) => {
  const text = String(Math.max(0, Math.min(10 ** width - 1, Math.floor(value)))).padStart(width, '0')
  const glyphWidth = 5
  const gap = 1
  const totalWidth = text.length * glyphWidth + (text.length - 1) * gap
  ctx.fillStyle = color
  for (let i = 0; i < text.length; i++) {
    const glyph = DIGITS[text[i]] ?? DIGITS['0']
    const left = Math.round(x - totalWidth / 2 + i * (glyphWidth + gap))
    for (let row = 0; row < glyph.length; row++) {
      for (let col = 0; col < glyphWidth; col++) {
        if (glyph[row][col] === '1') ctx.fillRect(left + col, y + row, 1, 1)
      }
    }
  }
}

/** Native positions used by the original C64 display routine. The screen
 * builder writes this 24x24 counter into one of three board slots; these
 * coordinates were recovered by running the original level/frame code, not
 * selected by the web renderer. */
const SOURCE_HUD_POSITIONS: Record<string, { x: number; y: number }> = {
  '1': { x: 96, y: 24 },
  '2': { x: 192, y: 48 },
  '3': { x: 48, y: 96 },
}

/** Draw the live counters at the source C64 board's native HUD location. */
export function drawC64Hud(ctx: CanvasRenderingContext2D, boardName: string, orders: number, crashes: number, time: number) {
  const { x, y } = SOURCE_HUD_POSITIONS[boardName.slice(-1)] ?? SOURCE_HUD_POSITIONS['1']
  ctx.fillStyle = '#000000'
  ctx.fillRect(x, y, 24, 24)
  const centerX = x + 12
  drawNumber(ctx, orders, 2, centerX, y + 1, '#ffffff')
  drawNumber(ctx, crashes, 2, centerX, y + 9, '#5759e4')
  drawNumber(ctx, time, 3, centerX, y + 17, '#e2e256')
}

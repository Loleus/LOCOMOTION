/** Live C64 counters are placed in the board's reserved empty cell. The
 * source level map contains exactly one zero tile; the original screen builder
 * uses that cell for the 24x24 HUD window. */
import type { LevelGraph } from '../level'
import hudDigitData from '../../data/c64HudDigits.json'

export function c64HudPosition(level: Pick<LevelGraph, 'tiles'>): { x: number; y: number } | null {
  for (let y = 0; y < level.tiles.length; y++) {
    const row = level.tiles[y]
    for (let x = 0; x < row.length; x++) {
      if (row[x] === 0) return { x: x * 24, y: y * 24 }
    }
  }
  return null
}
const SOURCE_DIGITS = hudDigitData.glyphs as readonly (readonly number[])[]
const SOURCE_TIMER_ROWS = hudDigitData.timerRows

/** Paint the original $72EB five-row digit shape. $C719 stores multicolor
 * bytes; ORA #$55 makes zero pairs the shared background color, while code 3
 * pairs are the lit glyph. Each VIC multicolor pair occupies two raster px. */
const drawNumber = (ctx: CanvasRenderingContext2D, value: number, width: number, x: number, y: number, color: string) => {
  const text = String(Math.max(0, Math.min(10 ** width - 1, Math.floor(value)))).padStart(width, '0')
  const glyphWidth = 8
  const totalWidth = text.length * glyphWidth
  ctx.fillStyle = color
  for (let i = 0; i < text.length; i++) {
    const glyph = SOURCE_DIGITS[Number(text[i])] ?? SOURCE_DIGITS[0]
    const left = Math.round(x - totalWidth / 2 + i * glyphWidth)
    for (let row = 0; row < SOURCE_TIMER_ROWS; row++) {
      const packed = glyph[row] | 0x55 // exact $72F6 `ORA #$55`
      for (let pair = 0; pair < 4; pair++) {
        if (((packed >> (6 - pair * 2)) & 3) === 3) {
          ctx.fillRect(left + pair * 2, y + row, 2, 1)
        }
      }
    }
  }
}

/** Draw the live counters only when the board declares its reserved HUD cell. */
export function drawC64Hud(ctx: CanvasRenderingContext2D, level: Pick<LevelGraph, 'tiles'>, orders: number, crashes: number, time: number) {
  const position = c64HudPosition(level)
  if (!position) return
  const { x, y } = position
  ctx.fillStyle = '#000000'
  ctx.fillRect(x, y, 24, 24)
  const centerX = x + 12
  drawNumber(ctx, orders, 2, centerX, y + 1, '#ffffff')
  drawNumber(ctx, crashes, 2, centerX, y + 9, '#5759e4')
  drawNumber(ctx, time, 3, centerX, y + 17, '#e2e256')
}

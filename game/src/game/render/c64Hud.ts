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
const SOURCE_ORDER_MASKS = hudDigitData.orderMasks as readonly (readonly number[])[]
const SOURCE_ORDER_ROWS = hudDigitData.orderRows

/** The source timer raster ($72EB) uses the first five rows of $C719 after
 * ORA #$55. In multicolor pairs, code 1 is the lit two-pixel stroke and code 3
 * is its black backing. */
function drawCompactNumber(ctx: CanvasRenderingContext2D, value: number, width: number, left: number, y: number, color: string) {
  const text = String(Math.max(0, Math.min(10 ** width - 1, Math.floor(value)))).padStart(width, '0')
  ctx.fillStyle = color
  for (let i = 0; i < text.length; i++) {
    const glyph = SOURCE_DIGITS[Number(text[i])] ?? SOURCE_DIGITS[0]
    const glyphLeft = left + i * 8
    for (let row = 0; row < SOURCE_TIMER_ROWS; row++) {
      const packed = glyph[row] | 0x55 // exact $72F6 `ORA #$55`
      for (let pair = 0; pair < 4; pair++) {
        if (((packed >> (6 - pair * 2)) & 3) === 1) {
          ctx.fillRect(glyphLeft + pair * 2, y + row, 2, 1)
        }
      }
    }
  }
}

/** Large white orders use the separate ten-row source mask table at $C614.
 * Its zero bits are the white strokes; $7643 builds the corresponding
 * doubled-height raster from the $C600/$C60A pointer tables. */
function drawOrders(ctx: CanvasRenderingContext2D, value: number, left: number, y: number, color = '#ffffff') {
  const text = String(Math.max(0, Math.min(99, Math.floor(value)))).padStart(2, '0')
  ctx.fillStyle = color
  for (let i = 0; i < text.length; i++) {
    const glyph = SOURCE_ORDER_MASKS[Number(text[i])] ?? SOURCE_ORDER_MASKS[0]
    const glyphLeft = left + i * 10
    for (let row = 0; row < SOURCE_ORDER_ROWS; row++) {
      const mask = glyph[row]
      for (let column = 0; column < 8; column++) {
        if ((mask & (0x80 >> column)) === 0) {
          ctx.fillRect(glyphLeft + column, y + row, 1, 1)
        }
      }
    }
  }
}

/** Draw the source-authentic numeric glyphs in an existing 24x24 HUD cell. */
export function drawC64HudDigits(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  orders: number,
  crashes: number,
  time: number,
  colors = { orders: '#ffffff', crashes: '#75ddff', time: '#e2e256' },
) {
  // Source raster: orders are 8x10 with a 2px gap; collision digits and timer
  // are 8x5 glyphs. These native slots fill the 24px cell edge-to-edge.
  drawOrders(ctx, orders, x + 4, y + 1, colors.orders)
  drawCompactNumber(ctx, crashes, 2, x + 8, y + 12, colors.crashes)
  drawCompactNumber(ctx, time, 3, x, y + 18, colors.time)
}

/** Draw live counters only when the board declares its reserved HUD cell. */
export function drawC64Hud(ctx: CanvasRenderingContext2D, level: Pick<LevelGraph, 'tiles'>, orders: number, crashes: number, time: number) {
  const position = c64HudPosition(level)
  if (!position) return
  ctx.fillStyle = '#000000'
  ctx.fillRect(position.x, position.y, 24, 24)
  drawC64HudDigits(ctx, position.x, position.y, orders, crashes, time)
}

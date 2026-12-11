/** Exact original C64 multicolor bitmap screens and tile sheets extracted
 *  from the game's bitmap, screen RAM and color RAM by tools/extract_tiles.py.
 *  A gameplay board is the visible 312x192 raster: 240x192 playfield plus its
 *  72px title panel. The unused 40th column and 25th row are VIC border and
 *  are excluded from the image. The 24x24 ROM tile sheets remain separate. */
import { gfxUrl } from './assets'
import { invalidateStatic } from './state'
import type { LevelGraph } from '../level'

export const C64_SCREEN_WIDTH = 39 * 8
export const C64_SCREEN_HEIGHT = 24 * 8

const BOARD_NAMES = Array.from({ length: 12 }, (_, i) => String.fromCharCode(65 + i))
  .flatMap(letter => [1, 2, 3].map(n => `${letter}${n}`))
const FILES = [
  'gfx/c64/logo.png',
  ...BOARD_NAMES.map(name => `gfx/c64/boards/board_${name}.png`),
  ...BOARD_NAMES.map(name => `gfx/c64/switches/switch_${name}.png`),
  ...[1, 2, 3, 4, 5, 6].map(n => `gfx/c64/tiles/tiles_${n}.png`),
]

type Entry = { image: HTMLImageElement; ready: boolean; promise: Promise<void> }
const entries = new Map<string, Entry>()

function entry(path: string): Entry | null {
  if (typeof Image === 'undefined') return null
  let item = entries.get(path)
  if (item) return item
  const image = new Image()
  let settle!: () => void
  const promise = new Promise<void>(resolve => { settle = resolve })
  item = { image, ready: false, promise }
  entries.set(path, item)
  image.onload = () => {
    item!.ready = true
    invalidateStatic()
    settle()
  }
  image.onerror = () => {
    item!.ready = false
    invalidateStatic()
    settle()
  }
  image.src = gfxUrl(path)
  return item
}

function readyImage(path: string): HTMLImageElement | null {
  const item = entry(path)
  return item?.ready ? item.image : null
}

export function isOriginalBoardName(name: string): boolean {
  return /^[A-L][1-3]$/.test(name)
}

export function c64BoardImage(name: string): HTMLImageElement | null {
  if (!isOriginalBoardName(name)) return null
  return readyImage(`gfx/c64/boards/board_${name}.png`)
}

/** Resolve when the exact full-screen source capture for one board has either
 * loaded or failed. Menu previews render only once per fit, unlike gameplay's
 * animation loop, so they must explicitly redraw after an asynchronous C64
 * image load instead of keeping the temporary HD tile approximation. */
export function waitForC64Board(name: string): Promise<void> {
  if (!isOriginalBoardName(name)) return Promise.resolve()
  const item = entry(`gfx/c64/boards/board_${name}.png`)
  return item?.promise ?? Promise.resolve()
}

export function c64TileSheet(sheetN: number): HTMLImageElement | null {
  if (!Number.isInteger(sheetN) || sheetN < 1 || sheetN > 6) return null
  return readyImage(`gfx/c64/tiles/tiles_${sheetN}.png`)
}

function c64SwitchOverlay(name: string): HTMLImageElement | null {
  if (!isOriginalBoardName(name)) return null
  return readyImage(`gfx/c64/switches/switch_${name}.png`)
}

/** C64 $6D10 partner mapping used by the original click handler. */
export function c64PartnerTile(tile: number): number | null {
  if (tile >= 1 && tile <= 18) return tile % 2 === 1 ? tile + 1 : tile - 1
  if (tile === 25 || tile === 27) return tile + 1
  if (tile === 26 || tile === 28) return tile - 1
  return null
}

/** Repaint only switched cells from a per-board overlay. It was generated
 *  from the alternate C64 glyphs and that exact screen cell's color RAM.
 *  A generic atlas cannot preserve location-specific 8x8 colors. */
export function drawC64SwitchTiles(ctx: CanvasRenderingContext2D, level: LevelGraph) {
  const overlay = c64SwitchOverlay(level.name)
  if (!overlay) return
  const smoothing = ctx.imageSmoothingEnabled
  ctx.imageSmoothingEnabled = false
  for (const junction of level.junctions) {
    if (junction.state === 0) continue
    const tx = Math.floor(junction.vertex.px / 24)
    const ty = Math.floor(junction.vertex.py / 24)
    // `level.tiles` is the *graphics* tile index grid, not the logic map's
    // switch codes; the two differ (notably A/J board order). The overlay is
    // generated at the original DATA cell coordinates and is transparent
    // everywhere else, so junction state alone selects its cell.
    ctx.drawImage(overlay, tx * 24, ty * 24, 24, 24, tx * 24, ty * 24, 24, 24)
  }
  ctx.imageSmoothingEnabled = smoothing
}

/** Load the small extracted art set before gameplay so authentic mode never
 *  flashes HD assets first. Failed requests resolve too; the HD renderer stays
 *  available if a deployment is missing an original file. */
export function preloadC64Art(onPct?: (pct: number) => void): Promise<void> {
  if (typeof Image === 'undefined') return Promise.resolve()
  let done = 0
  const total = FILES.length
  return Promise.all(FILES.map(path => {
    const item = entry(path)
    if (!item) return Promise.resolve()
    return item.promise.then(() => {
      done++
      onPct?.(done / total)
    })
  })).then(() => undefined)
}

/** Exact original C64 multicolor bitmap screens and tile sheets extracted
 *  from the game's bitmap, screen RAM and color RAM by tools/extract_tiles.py.
 *  Source captures stay intact at 320x200 for provenance. The browser renderer
 *  crops the original 312x192 active picture (39x24 cells); gameplay fits that
 *  raster proportionally to the stage, omitting the original right/bottom
 *  black bands without distorting the image. The 24x24 ROM tile sheets remain
 *  separate. */
import { gfxUrl } from './assets'
import { invalidateStatic } from './state'
import type { LevelGraph } from '../level'

export const C64_SCREEN_WIDTH = 40 * 8
export const C64_SCREEN_HEIGHT = 25 * 8
export const C64_ACTIVE_WIDTH = 39 * 8
export const C64_ACTIVE_HEIGHT = 24 * 8

type SourceSwitchPaletteAsset = { tile: number; partner: number; cellColorsB64: string }
type SourceSwitchPalette = { tile: number; partner: number; cellColors: Uint8Array }
type SourceBoardAsset = { shape: number; tiles: number[][]; cellColorsB64: string; switches: Record<string, SourceSwitchPaletteAsset> }
type SourceBoard = { shape: number; tiles: number[][]; cellColors: Uint8Array; switches: Map<string, SourceSwitchPalette> }
type SourceTiles = { boards: Record<string, SourceBoardAsset>; shapes: Record<string, string>; paletteRgb: number[][] }
let SOURCE_BOARDS: Record<string, SourceBoard> | null = null
let SOURCE_SHAPES: Record<string, Uint8Array> | null = null
let SOURCE_RGB: string[] = []
let sourceTilesPromise: Promise<void> | null = null

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function ensureC64TileSource(): Promise<void> {
  if (!sourceTilesPromise) {
    sourceTilesPromise = import('../../data/c64TileSource.json').then(({ default: data }) => {
      const source = data as SourceTiles
      SOURCE_RGB = source.paletteRgb.map(rgb => `#${rgb.map(value => value.toString(16).padStart(2, '0')).join('')}`)
      SOURCE_SHAPES = Object.fromEntries(Object.entries(source.shapes).map(([id, bytes]) => [id, decodeBase64(bytes)]))
      SOURCE_BOARDS = Object.fromEntries(Object.entries(source.boards).map(([name, board]) => [name, {
        shape: board.shape,
        tiles: board.tiles,
        cellColors: decodeBase64(board.cellColorsB64),
        switches: new Map(Object.entries(board.switches).map(([position, state]) => [position, {
          tile: state.tile,
          partner: state.partner,
          cellColors: decodeBase64(state.cellColorsB64),
        }])),
      }]))
    })
  }
  return sourceTilesPromise
}

const BOARD_NAMES = Array.from({ length: 12 }, (_, i) => String.fromCharCode(65 + i))
  .flatMap(letter => [1, 2, 3].map(n => `${letter}${n}`))
const FILES = [
  'gfx/c64/menu-title-logo.png',
  'gfx/c64/menu-original-screen.png',
  'gfx/c64/intro/intro-text-01-ink.png',
  'gfx/c64/intro/intro-text-02-ink.png',
  'gfx/c64/intro/intro-logo-source-candidate.png',
  'gfx/c64/intro/intro-final-screen-source-candidate.png',
  ...BOARD_NAMES.map(name => `gfx/c64/boards/board_${name}.png`),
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

/** C64 $6D10 partner mapping used by the original click handler. */
export function c64PartnerTile(tile: number): number | null {
  if (tile >= 1 && tile <= 18) return tile % 2 === 1 ? tile + 1 : tile - 1
  if (tile === 25 || tile === 27) return tile + 1
  if (tile === 26 || tile === 28) return tile - 1
  return null
}

function drawSourceTile(ctx: CanvasRenderingContext2D, board: SourceBoard, tileCode: number, tileX: number, tileY: number, cellPalette?: Uint8Array) {
  const shape = SOURCE_SHAPES?.[String(board.shape)]
  if (!shape || tileX < 0 || tileY < 0 || tileX >= 13 || tileY >= 8) return
  const tileOffset = tileCode * 72
  const colorOffset = (tileY * 13 + tileX) * 36
  for (let band = 0; band < 3; band++) {
    for (let character = 0; character < 3; character++) {
      const paletteOffset = (cellPalette ? 0 : colorOffset) + (band * 3 + character) * 4
      const palette = cellPalette ?? board.cellColors
      for (let scanline = 0; scanline < 8; scanline++) {
        const packed = shape[tileOffset + band * 24 + character * 8 + scanline]
        for (let pair = 0; pair < 4; pair++) {
          const colorIndex = (packed >> (6 - pair * 2)) & 3
          ctx.fillStyle = SOURCE_RGB[palette[paletteOffset + colorIndex]]
          ctx.fillRect(tileX * 24 + character * 8 + pair * 2, tileY * 24 + band * 8 + scanline, 2, 1)
        }
      }
    }
  }
}

/** Repaint switched cells from the original SHAPES bytes and the exact
 *  screen/color-RAM palette rebuilt by the source $6982 path for that state. */
export function drawC64SwitchTiles(ctx: CanvasRenderingContext2D, level: LevelGraph) {
  const board = SOURCE_BOARDS?.[level.name]
  if (!board) return
  for (const junction of level.junctions) {
    if (junction.state === 0) continue
    const tileX = Math.floor(junction.vertex.px / 24)
    const tileY = Math.floor(junction.vertex.py / 24)
    const sourceCode = board.tiles[tileY]?.[tileX]
    if (sourceCode === undefined) continue
    const alternateCode = c64PartnerTile(sourceCode)
    if (alternateCode === null) continue
    const alternateState = board.switches.get(`${tileX},${tileY}`)
    if (!alternateState || alternateState.tile !== sourceCode || alternateState.partner !== alternateCode) continue
    drawSourceTile(ctx, board, alternateCode, tileX, tileY, alternateState.cellColors)
  }
}

/** Load the small extracted art set before gameplay so authentic mode never
 *  flashes HD assets first. Failed requests resolve too; the HD renderer stays
 *  available if a deployment is missing an original file. */
export async function preloadC64Art(onPct?: (pct: number) => void): Promise<void> {
  await ensureC64TileSource()
  if (typeof Image === 'undefined') return
  let done = 0
  const total = FILES.length
  await Promise.all(FILES.map(path => {
    const item = entry(path)
    if (!item) return Promise.resolve()
    return item.promise.then(() => {
      done++
      onPct?.(done / total)
    })
  }))
}

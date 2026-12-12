/* EXPORT PHYSICAL ASSET FILES: renders the REAL game tiles (the exact bake
 * code the game uses) to PNG files on disk — track tiles, switch tiles,
 * crossings, stations (tileset strip + per-piece palette files), the Y atlas
 * and the robot textures. The game overlays these files on the background
 * tiles; palette icons are plain <img> tags of the same files.
 * Run from game/: npm run export:assets
 * The full source-tile pipeline is: npm run generate:assets
 */
import { createCanvas, loadImage, type SKRSContext2D } from '@napi-rs/canvas'
import * as fs from 'fs'
import * as path from 'path'

// --- DOM shims BEFORE the game module loads (browser-only refs inside) ---
;(global as unknown as { document: unknown }).document = {
  createElement: (tag: string) => {
    if (tag !== 'canvas') throw new Error('only canvas needed')
    return createCanvas(1, 1)
  },
}
;(global as unknown as { window: unknown }).window = { devicePixelRatio: 1, addEventListener() {}, dispatchEvent() {} }

const TILE_K = 10
const T = 24 * TILE_K // 240 px per tile

type AnyCtx = SKRSContext2D & { setTransform(...a: unknown[]): void }
type AnyCanvas = ReturnType<typeof createCanvas> & { width: number; height: number }

function sliceStrip(strip: AnyCanvas, count: number, dir: string, prefix: string, names?: string[]) {
  fs.mkdirSync(dir, { recursive: true })
  for (let i = 0; i < count; i++) {
    const cv = createCanvas(T, T) as AnyCanvas
    const g = cv.getContext('2d') as AnyCtx
    g.drawImage(strip, i * T, 0, T, T, 0, 0, T, T)
    const name = names ? names[i] : `${prefix}-${i}`
    fs.writeFileSync(path.join(dir, name + '.png'), cv.toBuffer('image/png'))
  }
}

async function main() {
  const R = (await import('../src/game/render')) as unknown as {
    bakeTileset: () => AnyCanvas
    buildYAtlas: () => AnyCanvas
    drawYMerged: (ctx: unknown, x: number, y: number, a: { x: number; y: number }, b: { x: number; y: number }, c?: { x: number; y: number }, d?: { x: number; y: number }) => void
    robotSprite: (hue: number, blocked: boolean, bonus: boolean, letter: string) => AnyCanvas
    preloadTileFiles?: () => void
  }

  const outRoot = path.resolve('public/gfx')
  const tilesDir = path.join(outRoot, 'tiles')
  const robotsDir = path.join(outRoot, 'robots')
  fs.mkdirSync(tilesDir, { recursive: true })
  fs.mkdirSync(robotsDir, { recursive: true })

  // 1) TILESET strip: 13 tiles [0]=E-W [1]=N-S [2..5]=corners NE,ES,SW,WN
  //    [6]=crossing [7]=station E-W [8]=station N-S [9..12]=station corners
  const strip = R.bakeTileset()
  fs.writeFileSync(path.join(tilesDir, 'tileset.png'), strip.toBuffer('image/png'))
  sliceStrip(strip, 13, tilesDir, 'tile')
  // palette ICONS = the REAL tile art COMPOSITED OVER THE GAME GROUND (B set),
  // exactly how the piece looks on the board — baked to FILE per piece
  const ground = await loadImage(fs.readFileSync(path.join(outRoot, 'ground-B.jpg')))
  const iconOf = (stripImg: AnyCanvas, i: number): Buffer => {
    const cv = createCanvas(T, T) as AnyCanvas
    const g = cv.getContext('2d') as AnyCtx
    g.drawImage(ground, 0, 0, ground.width, ground.height, 0, 0, T, T)
    g.drawImage(stripImg, i * T, 0, T, T, 0, 0, T, T)
    return cv.toBuffer('image/png')
  }
  // 2) Y ATLAS strip: 12 switch tiles (4 arm classes x 3 closed arms)
  const ystrip = R.buildYAtlas()
  fs.writeFileSync(path.join(tilesDir, 'yatlas.png'), ystrip.toBuffer('image/png'))
  sliceStrip(ystrip, 12, tilesDir, 'y')

  // palette ICONS (switches) in their initial state (real Y tiles)
  const iconFiles: [string, AnyCanvas, number][] = [
    ['i-ew', strip, 0], ['i-ns', strip, 1], ['i-ne', strip, 2], ['i-es', strip, 3], ['i-sw', strip, 4], ['i-wn', strip, 5],
    ['i-t-new', ystrip, 0], ['i-t-nes', ystrip, 3], ['i-t-nsw', ystrip, 6], ['i-t-esw', ystrip, 9],
  ]
  for (const [name, src, i] of iconFiles) {
    fs.writeFileSync(path.join(tilesDir, `tile-${name}.png`), iconOf(src, i))
  }
  // The editor's four-arm piece is a switch, not the old crossing icon.
  const crossIcon = createCanvas(T, T) as AnyCanvas
  const crossCtx = crossIcon.getContext('2d') as AnyCtx
  crossCtx.scale(TILE_K, TILE_K)
  R.drawYMerged(crossCtx, 12, 12, {x: 1, y: 0}, {x: -1, y: 0}, {x: 0, y: -1}, {x: 0, y: 1})
  fs.writeFileSync(path.join(tilesDir, 'tile-i-cross.png'), iconOf(crossIcon, 0))
  // STATION icons: a dead-end arm + the chip plate, one per ENTRY direction —
  // the old full-straight icons were indistinguishable from plain track
  for (const dir of ['N', 'E', 'S', 'W'] as const) {
    const icon = R.bakeStationIcon(dir) as AnyCanvas
    const cv = createCanvas(T, T) as AnyCanvas
    const g = cv.getContext('2d') as AnyCtx
    g.drawImage(ground, 0, 0, ground.width, ground.height, 0, 0, T, T)
    g.drawImage(icon, 0, 0, icon.width, icon.height, 0, 0, T, T)
    fs.writeFileSync(path.join(tilesDir, `tile-i-st-${dir.toLowerCase()}.png`), cv.toBuffer('image/png'))
  }


  // 3) ROBOT SPRITESHEET: 8 rolling caterpillar frames of ONE letterless
  // robot (the dome hue + the bonus parcel + the letter sticker are drawn
  // LIVE in-game, so ONE sheet serves all 12 letters — no texture zoo)
  const FW = 102
  const FH = 78
  const sheet = createCanvas(FW * 8, FH) as AnyCanvas
  const sg = sheet.getContext('2d') as AnyCtx
  for (let k = 0; k < 8; k++) {
    const cv = R.robotSprite(210, false, false, 'A', k / 8)
    sg.drawImage(cv, k * FW, 0)
  }
  fs.writeFileSync(path.join(robotsDir, 'robot-frames.png'), sheet.toBuffer('image/png'))

  // drop the old per-letter textures (superseded by the sheet)
  for (const f of fs.readdirSync(robotsDir)) {
    if (f.startsWith('r-')) fs.unlinkSync(path.join(robotsDir, f))
  }

  const count = (d: string) => fs.readdirSync(d).length
  console.log(`exported: ${count(tilesDir)} tile files (incl. tileset.png 13x240 + yatlas.png 12x240), ${count(robotsDir)} robot file(s): robot-frames.png 8x102x78`)
}
main().catch((e) => {
  console.error('EXPORT FAILED:', e)
  process.exit(1)
})

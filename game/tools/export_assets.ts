/* EXPORT PHYSICAL ASSET FILES: renders the REAL game tiles (the exact bake
 * code the game uses) to PNG files on disk — track tiles, switch tiles,
 * crossings, stations (tileset strip + per-piece palette files), the Y atlas
 * and the robot textures. The game overlays these files on the background
 * tiles; palette icons are plain <img> tags of the same files.
 * Run: npx esbuild tools/export_assets.ts --bundle --platform=node \
 *        --outfile=/tmp/export_assets.js --format=cjs && node /tmp/export_assets.js
 */
import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas'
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
  // palette piece files (friendly names, REAL tiles)
  const pieceFiles: [string, number][] = [
    ['p-ew', 0], ['p-ns', 1], ['p-ne', 2], ['p-es', 3], ['p-sw', 4], ['p-wn', 5],
    ['p-cross', 6], ['p-st-ew', 7], ['p-st-ns', 8],
  ]
  for (const [name, i] of pieceFiles) {
    const cv = createCanvas(T, T) as AnyCanvas
    const g = cv.getContext('2d') as AnyCtx
    g.drawImage(strip, i * T, 0, T, T, 0, 0, T, T)
    fs.writeFileSync(path.join(tilesDir, `tile-${name}.png`), cv.toBuffer('image/png'))
  }

  // 2) Y ATLAS strip: 12 switch tiles (4 arm classes x 3 closed arms)
  const ystrip = R.buildYAtlas()
  fs.writeFileSync(path.join(tilesDir, 'yatlas.png'), ystrip.toBuffer('image/png'))
  sliceStrip(ystrip, 12, tilesDir, 'y')
  // palette switch icons: class tile (arms shown, bed on all three)
  const yNames: [string, number][] = [['p-sw-new', 0], ['p-sw-nes', 3], ['p-sw-nsw', 6], ['p-sw-esw', 9]]
  for (const [name, i] of yNames) {
    const cv = createCanvas(T, T) as AnyCanvas
    const g = cv.getContext('2d') as AnyCtx
    g.drawImage(ystrip, i * T, 0, T, T, 0, 0, T, T)
    fs.writeFileSync(path.join(tilesDir, `tile-${name}.png`), cv.toBuffer('image/png'))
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

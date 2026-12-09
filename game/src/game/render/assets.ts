/** PHYSICAL ASSET FILES (split from render.ts verbatim): the tiles/robots are
 *  REAL PNG files rendered once by tools/export_assets.ts from THE SAME bake
 *  code; the runtime bake is only the fallback until the files load. */
import { invalidateStatic } from './state'
import { GFXV } from './assetVersion'

export { GFXV } from './assetVersion'

export interface AssetImages {
  tileset?: HTMLImageElement
  yatlas?: HTMLImageElement
  robotFrames?: HTMLImageElement // SPRITESHEET: 8 caterpillar frames of ONE letterless robot
}
export const ROBOT_FRAMES = 8
export const ASSETS: AssetImages = {}
let assetDone = false
/** preload the physical asset files; onPct(0..1) drives the loading bar;
 *  resolves when every file is in (or after a 4 s fallback timeout) */
/** gfx URL with a content-version query. GFXV is generated from the actual
 *  exported files by tools/generate_ground.py, so replacing source tiles and
 *  running the generator also invalidates browser/PWA caches automatically. */
export const gfxUrl = (p: string) => `${p}?v=${GFXV}`
/** CONTENT CHECK on a loaded strip: sample the straight-EW tile's centre
 *  lane. The CURRENT bake has FIVE ties at the 4.8 pitch (~110 dark rows);
 *  the pre-50gg bake had THREE at 8px (~66). A file whose geometry predates
 *  the current code is REJECTED (engine bakes dynamically instead) — the
 *  drawn board is correct no matter what bytes any cache layer served. */
export function stripMatchesCode(img: HTMLCanvasElement | HTMLImageElement, tiles: number): boolean {
  const cv = document.createElement('canvas')
  cv.width = 240
  cv.height = 240
  const g = cv.getContext('2d')
  if (!g) return true
  // crop TILE 0 only (the straight-EW) — never the whole strip squeezed.
  // EW ties are VERTICAL bars at x = 24/72/120/168/216 spanning y 86..154:
  // count dark COLUMNS across that band — 5 ties = ~110 columns (current),
  // the pre-50gg 3-tie bake = ~66.
  g.drawImage(img as HTMLCanvasElement, 0, 0, 240, 240, 0, 0, 240, 240)
  let dark = 0
  try {
    const d = g.getImageData(0, 88, 240, 64).data
    for (let x = 0; x < 240; x++) {
      let colDark = 0
      for (let y = 0; y < 64; y++) {
        const i = (y * 240 + x) * 4
        if (d[i + 3] > 100 && d[i] > 110 && d[i] < 160 && d[i + 1] < 105 && d[i + 2] < 115) colDark++
      }
      if (colDark > 10) dark++
    }
  } catch {
    return true // tainted canvas etc. — trust the file
  }
  return dark > 90
}

/** Y-atlas check: tile 0's arm centre lane — current bake = 2 ties (~44
 *  dark rows), the pre-50gi bake = a SOLID bed channel (~90+). */
export function yatlasMatchesCode(img: HTMLCanvasElement | HTMLImageElement): boolean {
  const cv = document.createElement('canvas')
  cv.width = 240
  cv.height = 240
  const g = cv.getContext('2d')
  if (!g) return true
  g.drawImage(img as HTMLCanvasElement, 0, 0, 240, 240)
  let dark = 0
  try {
    // N arm: sample the tie band y 30..110 (ties at y=48 and y=96 world
    // 4.8/9.6), count dark COLUMNS in x 96..144 — 2 ties = ~44 cols; the
    // old solid bed fills the whole lane (~200+)
    const d = g.getImageData(96, 30, 48, 80).data
    for (let x = 0; x < 48; x++) {
      let colDark = 0
      for (let y = 0; y < 80; y++) {
        const i = (y * 48 + x) * 4
        if (d[i + 3] > 100 && d[i] < 100 && d[i + 1] < 90) colDark++
      }
      if (colDark > 8) dark++
    }
  } catch {
    return true
  }
  return dark > 20 && dark < 90 // two ties pass; solid old bed rejected
}
export function preloadTileFiles(onPct?: (pct: number) => void): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  const list: string[] = [gfxUrl('gfx/tiles/tileset.png'), gfxUrl('gfx/tiles/yatlas.png'), gfxUrl('gfx/robots/robot-frames.png')]
  let loaded = 0
  return new Promise<void>((resolve) => {
    const fin = () => {
      loaded++
      onPct?.(Math.min(1, loaded / list.length))
      if (loaded >= list.length) {
        assetDone = true
        invalidateStatic()
        resolve()
      }
    }
    const mk = (src: string, key: 'tileset' | 'yatlas' | 'robotFrames'): HTMLImageElement => {
      const im = new Image()
      im.src = src
      // files finish loading AFTER the first (fallback-baked) static layer:
      // dirty it so the next frame re-bakes from the REAL tile files
      im.onload = () => {
        // CONTENT VERIFICATION: a stale-geometry file (any old cache layer)
        // is rejected — the engine then renders its own dynamic bake
        const ok = key === 'tileset' ? stripMatchesCode(im, 13) : key === 'yatlas' ? yatlasMatchesCode(im) : true
        if (!ok) {
          (ASSETS as unknown as Record<string, HTMLImageElement | undefined>)[key] = undefined
        } else {
          (ASSETS as unknown as Record<string, HTMLImageElement | undefined>)[key] = im
        }
        fin()
      }
      im.onerror = fin
      ;(ASSETS as unknown as Record<string, HTMLImageElement | undefined>)[key] = im
      return im
    }
    if (!ASSETS.tileset) mk(list[0], 'tileset')
    else fin()
    if (!ASSETS.yatlas) mk(list[1], 'yatlas')
    else fin()
    if (!ASSETS.robotFrames) mk(list[2], 'robotFrames')
    else fin()
    setTimeout(() => {
      assetDone = true
      invalidateStatic()
      resolve()
    }, 4000)
  })
}
export const assetsDone = () => assetDone
export const fileReady = (im?: HTMLImageElement | null): im is HTMLImageElement => !!im && im.complete && im.naturalWidth > 0

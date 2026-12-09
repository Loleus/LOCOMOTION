/** GROUND TILES: one generated seamless tile per game set (A..L), loaded
 *  from game/public/gfx/ground-<L>.jpg and pre-scaled once per cell size. */
import type { LevelGraph } from '../level'
import { GAME_SETS } from './palette'
import { gfxUrl } from './assets'
import { invalidateStatic } from './state'

/** Source mapping is owned by tools/generate_ground.py: A=kafle/00.png,
 *  B=kafle/01.png, ..., L=kafle/11.png. The runtime files are 256x256 JPEGs. */
const groundTiles = new Map<string, HTMLImageElement>()

// Resample each 256x256 source once per required device size. The static
// layer then blits the small canvas into every cell without mirroring.
const groundScaled = new Map<string, HTMLCanvasElement>()

export function scaledGround(img: HTMLImageElement, key: string, cellDev: number): HTMLCanvasElement {
  const ck = `${key}@${cellDev}`
  let cv = groundScaled.get(ck)
  if (cv) return cv
  cv = document.createElement('canvas')
  cv.width = cellDev
  cv.height = cellDev
  const g = cv.getContext('2d')!
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, cellDev, cellDev)
  groundScaled.set(ck, cv)
  return cv
}

export function groundSheet(level: LevelGraph, reference?: string): HTMLImageElement | null {
  const letter = reference ?? level.name?.[0] ?? 'A'
  const key = GAME_SETS[letter] ? letter : 'A'
  let img = groundTiles.get(key)
  if (!img) {
    img = new Image()
    img.onload = () => {
      invalidateStatic()
      // previews (menu boards) draw once + on resize: rekick them all
      window.dispatchEvent(new Event('resize'))
    }
    img.src = gfxUrl(`gfx/ground-${key}.jpg`)
    groundTiles.set(key, img)
  }
  return img.complete && img.naturalWidth > 0 ? img : null
}

/** BOOT PRELOAD of all 12 generated ground tiles into the SAME groundTiles
 *  map groundSheet reads — the first painted frame has every texture (no
 *  flat-colour fallback). Progress 0..1 over the 12 files. */
export function preloadGrounds(onPct?: (pct: number) => void): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  const letters = Object.keys(GAME_SETS)
  let loaded = 0
  return new Promise<void>((resolve) => {
    const fin = () => {
      loaded++
      onPct?.(Math.min(1, loaded / letters.length))
      if (loaded >= letters.length) resolve()
    }
    for (const key of letters) {
      if (groundTiles.has(key)) {
        fin()
        continue
      }
      const img = new Image()
      img.onload = () => {
        // the same arrival path as groundSheet: static layers baked without
        // this photo rebuild, previews rekick via resize
        invalidateStatic()
        window.dispatchEvent(new Event('resize'))
        fin()
      }
      img.onerror = fin
      img.src = gfxUrl(`gfx/ground-${key}.jpg`)
      groundTiles.set(key, img)
    }
  })
}

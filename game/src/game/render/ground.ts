/** GROUND TILES (split from render.ts verbatim): the per-game seamless photo
 *  tile, pre-scaled once per cell device size. */
import type { LevelGraph } from '../level'
import { GAME_SETS } from './palette'
import { gfxUrl } from './assets'
import { invalidateStatic } from './state'

function marsRng(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * GROUND TILE ATLAS — the revolve model: every 24x24 cell of the board is
 * a DETAILED regolith tile CUT at 160px from the photo (per-tile JPEG
 * file, no atlas) and drawn at ~its natural on-screen size - the texture
 * reads exactly as large as in the photo. 8 tiles per game set, feathered
 * edges so they tile seamlessly within a board
 * deterministically per cell, so the field never reads as one repeated
 * tile. Everything on a tile is texture the photos actually show: dense
 * sharp grain, micro-cracks with a lit companion edge, a few irregular
 * pebbles, a slightly darker rim so tiles read as tiles.
 */
const groundTiles = new Map<string, HTMLImageElement>()

/** The GENERATED seamless ground tile for the board's game: ONE 320x320
 *  JPEG per game set (game/public/gfx/ground-<L>.jpg, committed to the
 *  repo; tools/generate_ground.py: photo crop, tinted, seamless via the
 *  offset trick). The tile REPEATS across the whole board — the asset
 *  model is "one seamless tile per section, nothing else". Loads async;
 *  the static layer rebuilds when it arrives. Non A..L letters fall back
 *  to A. */
// PRE-SCALED GROUND: the 320x320 photo tile is resampled by drawImage ON
// EVERY FRAME at a different scale — a costly resampler pass over 4.9MB of
// decoded pixels per cell per frame (12 cells x 60fps). Bake each set ONCE
// per cell device size into a small canvas; the frame then blits 1:1.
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

export function groundSheet(level: LevelGraph): HTMLImageElement | null {
  const letter = level.name?.[0] ?? 'A'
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

/** BOOT PRELOAD of ALL ground photo tiles — the load-once contract (the
 *  user: "wszystkie będą załadowane raz na początku", no tiles arriving
 *  after the loading screen hides): the 12 per-set JPEGs load UNDER the
 *  loading screen alongside the tile/robot files, so the first painted
 *  frame after the reveal is COMPLETE. Populates the SAME groundTiles map
 *  groundSheet reads, so the first preview draw already has its photo
 *  tile (no flat-brown fallback, no post-reveal dogrywanie). Progress
 *  0..1 over the 12 files. */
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
        // mirror groundSheet's arrival path exactly: any static layer baked
        // without this photo rebuilds, and any preview listening for resize
        // redraws atomically (at boot that happens under the loading screen)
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

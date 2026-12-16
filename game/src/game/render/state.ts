/** STATIC-LAYER CACHE STATE (split from render.ts): the four module-level
 *  variables move here as a LEAF module (no imports) so assets.ts can dirty
 *  the flag without a dependency cycle. Accessors keep the exact semantics. */
let staticLayer: HTMLCanvasElement | null = null
let staticLevelIdx = -1
let staticScale = -1
let staticMode = 'hd'
let staticDirty = true // used by preloadTileFiles onload (runtime) - declaration order is safe

export function invalidateStatic() {
  staticDirty = true
}

export function staticLayerStale(idx: number, scale: number, mode = 'hd'): boolean {
  return staticLevelIdx !== idx || staticScale !== scale || staticMode !== mode || staticDirty || !staticLayer
}

export function commitStaticLayer(cv: HTMLCanvasElement, idx: number, scale: number, mode = 'hd') {
  staticLayer = cv
  staticLevelIdx = idx
  staticScale = scale
  staticMode = mode
  staticDirty = false
}

export function getStaticLayer(): HTMLCanvasElement | null {
  return staticLayer
}

/** STATIC-LAYER CACHE STATE (split from render.ts): the four module-level
 *  variables move here as a LEAF module (no imports) so assets.ts can dirty
 *  the flag without a dependency cycle. Accessors keep the exact semantics. */
let staticLayer: HTMLCanvasElement | null = null
let staticLevelIdx = -1
let staticScale = -1
let staticDirty = true // used by preloadTileFiles onload (runtime) - declaration order is safe

export function invalidateStatic() {
  staticDirty = true
}

export function staticLayerStale(idx: number, scale: number): boolean {
  return staticLevelIdx !== idx || staticScale !== scale || staticDirty || !staticLayer
}

export function commitStaticLayer(cv: HTMLCanvasElement, idx: number, scale: number) {
  staticLayer = cv
  staticLevelIdx = idx
  staticScale = scale
  staticDirty = false
}

export function getStaticLayer(): HTMLCanvasElement | null {
  return staticLayer
}

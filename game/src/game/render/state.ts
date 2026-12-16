/** STATIC-LAYER CACHE STATE: retain recent board rasters across the menu/game
 *  canvas swap. A single global slot forced every START and MENU transition to
 *  synchronously rebake the board; these layers are immutable between asset or
 *  custom-board invalidations, so recent size/mode variants are safe to reuse. */
const MAX_STATIC_LAYERS = 6
const staticLayers = new Map<string, HTMLCanvasElement>()

function layerKey(idx: number, scale: number, mode: string): string {
  return `${idx}|${scale}|${mode}`
}

export function invalidateStatic() {
  staticLayers.clear()
}

export function staticLayerStale(idx: number, scale: number, mode = 'hd'): boolean {
  return !staticLayers.has(layerKey(idx, scale, mode))
}

export function commitStaticLayer(cv: HTMLCanvasElement, idx: number, scale: number, mode = 'hd') {
  const key = layerKey(idx, scale, mode)
  // Refresh insertion order for the LRU bound without changing the raster.
  staticLayers.delete(key)
  staticLayers.set(key, cv)
  while (staticLayers.size > MAX_STATIC_LAYERS) {
    const oldest = staticLayers.keys().next().value
    if (oldest === undefined) break
    staticLayers.delete(oldest)
  }
}

export function getStaticLayer(idx: number, scale: number, mode = 'hd'): HTMLCanvasElement | null {
  const key = layerKey(idx, scale, mode)
  const layer = staticLayers.get(key) ?? null
  if (!layer) return null
  // A cache hit is also a use for LRU ordering.
  staticLayers.delete(key)
  staticLayers.set(key, layer)
  return layer
}

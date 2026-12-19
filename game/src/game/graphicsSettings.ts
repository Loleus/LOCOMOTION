import type { Settings } from './storage'

/** First-run defaults are HD/no-CRT; crossing from C64 to HD turns CRT off. */
export function resolveGraphicsModePatch(currentMode: Settings['graphicsMode'], nextMode: Settings['graphicsMode']): Partial<Pick<Settings, 'graphicsMode' | 'crtEnabled'>> {
  return currentMode === 'c64' && nextMode === 'hd'
    ? { graphicsMode: nextMode, crtEnabled: false }
    : { graphicsMode: nextMode }
}

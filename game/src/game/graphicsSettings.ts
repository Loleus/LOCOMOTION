import type { Settings } from './storage'

/** Changing the renderer must not silently alter a user's CRT preferences. */
export function resolveGraphicsModePatch(graphicsMode: Settings['graphicsMode']): Pick<Settings, 'graphicsMode'> {
  return { graphicsMode }
}

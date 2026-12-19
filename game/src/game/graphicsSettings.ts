import type { Settings } from './storage'

/** Renderer changes do not alter the saved CRT checkbox preference. */
export function resolveGraphicsModePatch(graphicsMode: Settings['graphicsMode']): Pick<Settings, 'graphicsMode'> {
  return { graphicsMode }
}

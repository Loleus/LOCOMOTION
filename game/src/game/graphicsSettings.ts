import type { Settings } from './storage'

/** Each graphics mode has its own remembered CRT choice and default. */
export function resolveGraphicsModePatch(
  graphicsMode: Settings['graphicsMode'],
  settings: Pick<Settings, 'crtEnabledC64' | 'crtEnabledHd'>,
): Pick<Settings, 'graphicsMode' | 'crtEnabled'> {
  return {
    graphicsMode,
    crtEnabled: graphicsMode === 'c64' ? settings.crtEnabledC64 : settings.crtEnabledHd,
  }
}

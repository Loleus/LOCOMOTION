import { CRT_MODE_DEFAULTS, loadSave } from '../src/game/storage'

const store = new Map<string, string>()
const local = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value) },
  removeItem: (key: string) => { store.delete(key) },
}
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: local })

const expectedProfiles = {
  color: { crtAntialiasing: false, crtRasterWidth: 1.4, crtIntensity: 0.7 },
  bw: { crtAntialiasing: true, crtRasterWidth: 1.9, crtIntensity: 0.95 },
  mono: { crtAntialiasing: false, crtRasterWidth: 1, crtIntensity: 0.45 },
}
if (JSON.stringify(CRT_MODE_DEFAULTS) !== JSON.stringify(expectedProfiles)) {
  throw new Error(`Wozzle CRT profiles changed: ${JSON.stringify(CRT_MODE_DEFAULTS)}`)
}

const defaults = loadSave()
if (!defaults.settings.crtEnabled || defaults.settings.crtAntialiasing ||
    defaults.settings.crtRasterWidth !== 1.4 || defaults.settings.crtIntensity !== 0.7 ||
    defaults.settings.crtColorMode !== 'color') {
  throw new Error(`Unexpected CRT defaults: ${JSON.stringify(defaults.settings)}`)
}

store.set('locobots-save-v2', JSON.stringify({
  settings: {
    graphicsMode: 'hd', graphicsPalette: 'green', crtEnabled: false,
    crtAntialiasing: true, crtRasterWidth: 2.2, crtIntensity: 0.35, crtColorMode: 'mono',
  },
}))
const saved = loadSave().settings
if (saved.graphicsMode !== 'hd' || saved.graphicsPalette !== 'green' || saved.crtEnabled ||
    !saved.crtAntialiasing || saved.crtRasterWidth !== 2.2 || saved.crtIntensity !== 0.35 ||
    saved.crtColorMode !== 'mono') {
  throw new Error(`Saved CRT settings did not round-trip: ${JSON.stringify(saved)}`)
}

store.set('locobots-save-v2', JSON.stringify({ settings: { crtRasterWidth: 99, crtIntensity: -2, crtColorMode: 'weird' } }))
const clamped = loadSave().settings
if (clamped.crtRasterWidth !== 2.5 || clamped.crtIntensity !== 0 || clamped.crtColorMode !== 'color') {
  throw new Error(`Invalid CRT values were not sanitized: ${JSON.stringify(clamped)}`)
}

console.log('C64 graphics settings ok: defaults, persistence, range clamps, and mode validation')

import { CRT_MODE_DEFAULTS, loadSave, loadSessionSave } from '../src/game/storage'

const store = new Map<string, string>()
const local = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value) },
  removeItem: (key: string) => { store.delete(key) },
}
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: local })

const defaults = loadSave()
if (defaults.settings.graphicsMode !== 'c64' || defaults.settings.crtColorMode !== 'color' || !defaults.settings.crtEnabled || defaults.settings.crtAntialiasing ||
    defaults.settings.crtRasterWidth !== 1.4 || defaults.settings.crtIntensity !== 0.7 ||
    defaults.settings.audioOn || !defaults.settings.c64SoundOn || defaults.settings.sidProfile !== '6581-r2' ||
    JSON.stringify(CRT_MODE_DEFAULTS) !== JSON.stringify({
      color: { crtAntialiasing: false, crtRasterWidth: 1.4, crtIntensity: 0.7 },
      bw: { crtAntialiasing: true, crtRasterWidth: 1.9, crtIntensity: 0.95 },
      mono: { crtAntialiasing: false, crtRasterWidth: 1, crtIntensity: 0.45 },
    })) {
  throw new Error(`Unexpected default graphics/audio settings: ${JSON.stringify(defaults.settings)}`)
}

store.set('locobots-save-v2', JSON.stringify({
  settings: {
    graphicsMode: 'hd', crtEnabled: false,
    crtAntialiasing: true, crtRasterWidth: 2.2, crtIntensity: 0.35,
    musicOn: true, sfxOn: true, c64SoundOn: true, sidProfile: '8580',
    graphicsPalette: 'green', crtColorMode: 'mono',
  },
}))
const saved = loadSave().settings
if (saved.graphicsMode !== 'hd' || saved.crtEnabled ||
    !saved.crtAntialiasing || saved.crtRasterWidth !== 2.2 || saved.crtIntensity !== 0.35 ||
    saved.crtColorMode !== 'mono' || !saved.musicOn || saved.sfxOn || !saved.audioOn || !saved.c64SoundOn ||
    saved.sidProfile !== '8580' || 'graphicsPalette' in saved) {
  throw new Error(`Saved CRT settings did not round-trip: ${JSON.stringify(saved)}`)
}
const freshSession = loadSessionSave().settings
if (freshSession.audioOn || freshSession.musicOn || freshSession.sfxOn || !freshSession.c64SoundOn) {
  throw new Error(`Fresh sessions must start with master audio, music, and FX OFF while preserving non-audio settings: ${JSON.stringify(freshSession)}`)
}

store.set('locobots-save-v2', JSON.stringify({ settings: { audioOn: false, musicOn: true, sfxOn: false } }))
const audioOff = loadSave().settings
if (audioOff.audioOn || !audioOff.musicOn || audioOff.sfxOn) {
  throw new Error(`Audio master OFF should preserve selected sound mode without enabling playback: ${JSON.stringify(audioOff)}`)
}

store.set('locobots-save-v2', JSON.stringify({ settings: { crtRasterWidth: 99, crtIntensity: -2, crtColorMode: 'weird', graphicsPalette: 'green', sidProfile: 'bad', c64SoundOn: 'yes' } }))
const clamped = loadSave().settings
if (clamped.crtRasterWidth !== 2.5 || clamped.crtIntensity !== 0 ||
    clamped.crtColorMode !== 'color' || clamped.audioOn || !clamped.c64SoundOn || clamped.sidProfile !== '6581-r2' ||
    'graphicsPalette' in clamped) {
  throw new Error(`Invalid CRT values were not sanitized: ${JSON.stringify(clamped)}`)
}

console.log('Graphics/audio settings ok: defaults, persistence, audio exclusivity, and range clamps')

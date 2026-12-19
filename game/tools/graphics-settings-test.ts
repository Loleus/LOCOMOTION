import { CRT_MODE_DEFAULTS, loadSave, loadSessionSave } from '../src/game/storage'
import { resolveAudioSettingsPatch } from '../src/game/audioSettings'
import { resolveGraphicsModePatch } from '../src/game/graphicsSettings'
import { C64_CRT_PALETTES, C64_CRT_PALETTE_LABELS, CURRENT_C64_PALETTE, isC64PaletteModeActive } from '../src/game/render/crtPalette'
import trainGlyphData from '../src/data/c64TrainGlyphs.json'

const store = new Map<string, string>()
const local = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value) },
  removeItem: (key: string) => { store.delete(key) },
}
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: local })

if (!isC64PaletteModeActive('c64') || isC64PaletteModeActive('hd')) {
  throw new Error('C64 palette controls must be visible only in Authentic C64 mode, never ROBOT HD')
}
if (C64_CRT_PALETTE_LABELS.vice !== 'ORG C64' || C64_CRT_PALETTE_LABELS.current !== 'BROWSER') {
  throw new Error(`C64 palette labels are reversed: ${JSON.stringify(C64_CRT_PALETTE_LABELS)}`)
}

const defaults = loadSave()
const startC64 = { ...defaults.settings }
const startHd = { ...startC64, ...resolveGraphicsModePatch('hd', startC64) }
const returnC64 = { ...startHd, ...resolveGraphicsModePatch('c64', startHd) }
const hdWithCustomChoice = { ...returnC64, crtEnabledHd: true, ...resolveGraphicsModePatch('hd', { ...returnC64, crtEnabledHd: true }) }
const c64AfterCustomHd = { ...hdWithCustomChoice, ...resolveGraphicsModePatch('c64', hdWithCustomChoice) }
const returnedToCustomHd = { ...c64AfterCustomHd, ...resolveGraphicsModePatch('hd', c64AfterCustomHd) }
if (!startC64.crtEnabled || startC64.crtEnabledC64 !== true || startC64.crtEnabledHd !== false ||
    startHd.crtEnabled || !returnC64.crtEnabled || !hdWithCustomChoice.crtEnabled ||
    !c64AfterCustomHd.crtEnabled || !returnedToCustomHd.crtEnabled ||
    returnedToCustomHd.crtAntialiasing !== startC64.crtAntialiasing || returnedToCustomHd.crtRasterWidth !== startC64.crtRasterWidth ||
    returnedToCustomHd.crtIntensity !== startC64.crtIntensity) {
  throw new Error(`C64 and HD must keep independent CRT defaults and saved preferences: ${JSON.stringify(returnedToCustomHd)}`)
}
if (defaults.settings.graphicsMode !== 'c64' || !defaults.settings.smoothC64Mouse || defaults.settings.crtColorMode !== 'color' || !defaults.settings.crtEnabled || defaults.settings.crtAntialiasing ||
    defaults.settings.crtRasterWidth !== 1.4 || defaults.settings.crtIntensity !== 0.75 || defaults.settings.crtPalette !== 'current' ||
    defaults.settings.audioOn || !defaults.settings.c64SoundOn || defaults.settings.sidProfile !== '6581-r2' ||
    JSON.stringify(CRT_MODE_DEFAULTS) !== JSON.stringify({
      color: { crtAntialiasing: false, crtRasterWidth: 1.4, crtIntensity: 0.75 },
      bw: { crtAntialiasing: true, crtRasterWidth: 1.9, crtIntensity: 0.95 },
      mono: { crtAntialiasing: false, crtRasterWidth: 1, crtIntensity: 0.45 },
    })) {
  throw new Error(`Unexpected default graphics/audio settings: ${JSON.stringify(defaults.settings)}`)
}
const customAudioSettings = { ...defaults.settings, audioOn: true, c64SoundOn: false, musicOn: true, sfxOn: true }
const enablingMusic = { ...customAudioSettings, ...resolveAudioSettingsPatch({ musicOn: true }) }
const enablingFx = { ...customAudioSettings, ...resolveAudioSettingsPatch({ sfxOn: true }) }
const switchingToC64 = { ...customAudioSettings, ...resolveAudioSettingsPatch({ c64SoundOn: true }) }
const resettingMaster = { ...customAudioSettings, ...resolveAudioSettingsPatch({ audioOn: true }) }
if (!enablingMusic.musicOn || !enablingMusic.sfxOn || !enablingFx.musicOn || !enablingFx.sfxOn ||
    switchingToC64.musicOn || !switchingToC64.sfxOn || !switchingToC64.c64SoundOn ||
    resettingMaster.musicOn || resettingMaster.sfxOn) {
  throw new Error('Music and FX must remain independent; switching to C64 turns music off but keeps FX')
}

const rendererPalette = trainGlyphData.paletteRgb.map(([red, green, blue]) => (red << 16) | (green << 8) | blue)
const c64WikiVicePalette = [
  0x000000, 0xffffff, 0x880000, 0xaaffee, 0xcc44cc, 0x00cc55, 0x0000aa, 0xeeee77,
  0xdd8855, 0x664400, 0xff7777, 0x333333, 0x777777, 0xaaff66, 0x0088ff, 0xbbbbbb,
]
if (JSON.stringify(C64_CRT_PALETTES.vice) !== JSON.stringify(c64WikiVicePalette) ||
    JSON.stringify(CURRENT_C64_PALETTE) !== JSON.stringify(rendererPalette) ||
    CURRENT_C64_PALETTE.length !== 16 ||
    C64_CRT_PALETTES.pepto.length !== 16 || C64_CRT_PALETTES.colodore.length !== 16 || C64_CRT_PALETTES.vice.length !== 16 ||
    [C64_CRT_PALETTES.pepto, C64_CRT_PALETTES.colodore, C64_CRT_PALETTES.vice]
      .some((palette) => JSON.stringify(palette) === JSON.stringify(CURRENT_C64_PALETTE))) {
  throw new Error('C64 CRT palettes must match the renderer palette or provide distinct 16-color alternatives')
}

store.set('locobots-save-v2', JSON.stringify({
  crtPresetDefaultsVersion: 1,
  settings: {
    graphicsMode: 'hd', smoothC64Mouse: true, crtEnabled: false,
    crtAntialiasing: true, crtRasterWidth: 2.2, crtIntensity: 0.35,
    musicOn: true, sfxOn: true, c64SoundOn: true, sidProfile: '8580',
    graphicsPalette: 'green', crtColorMode: 'mono', crtPalette: 'pepto',
  },
}))
const saved = loadSave().settings
if (saved.graphicsMode !== 'hd' || !saved.smoothC64Mouse || saved.crtEnabled || !saved.crtEnabledC64 || saved.crtEnabledHd ||
    !saved.crtAntialiasing || saved.crtRasterWidth !== 2.2 || saved.crtIntensity !== 0.35 ||
    saved.crtColorMode !== 'mono' || saved.crtPalette !== 'pepto' || !saved.musicOn || !saved.sfxOn || !saved.audioOn || !saved.c64SoundOn ||
    saved.sidProfile !== '8580' || 'graphicsPalette' in saved) {
  throw new Error(`Saved CRT settings did not round-trip: ${JSON.stringify(saved)}`)
}
store.set('locobots-save-v2', JSON.stringify({
  crtPresetDefaultsVersion: 1,
  settings: { crtColorMode: 'color', crtRasterWidth: 2.5, crtIntensity: 0.4, crtAntialiasing: true },
}))
const normalizedLegacyMaxWidth = loadSave().settings
if (normalizedLegacyMaxWidth.crtRasterWidth !== CRT_MODE_DEFAULTS.color.crtRasterWidth ||
    normalizedLegacyMaxWidth.crtIntensity !== 0.4 || !normalizedLegacyMaxWidth.crtAntialiasing) {
  throw new Error(`Legacy max-width CRT value should migrate to the selected preset while preserving other preferences: ${JSON.stringify(normalizedLegacyMaxWidth)}`)
}
store.set('locobots-save-v2', JSON.stringify({
  crtPresetDefaultsVersion: 1,
  settings: { crtColorMode: 'bw', crtRasterWidth: 2.5, crtIntensity: 0.4 },
}))
const normalizedLegacyBwWidth = loadSave().settings
if (normalizedLegacyBwWidth.crtRasterWidth !== CRT_MODE_DEFAULTS.bw.crtRasterWidth) {
  throw new Error(`Legacy max-width B/W setting should migrate to its preset width: ${JSON.stringify(normalizedLegacyBwWidth)}`)
}
store.set('locobots-save-v2', JSON.stringify({
  crtPresetDefaultsVersion: 2,
  settings: { crtColorMode: 'color', crtRasterWidth: 2.5, crtIntensity: 1 },
}))
const intentionalMaxWidth = loadSave().settings
if (intentionalMaxWidth.crtRasterWidth !== 2.5) {
  throw new Error(`Current-version custom max width should remain saved: ${JSON.stringify(intentionalMaxWidth)}`)
}
store.set('locobots-save-v2', JSON.stringify({
  settings: { crtColorMode: 'color', crtRasterWidth: 2.5, crtIntensity: 1 },
}))
const migratedColorPreset = loadSave().settings
if (migratedColorPreset.crtRasterWidth !== 1.4 || migratedColorPreset.crtIntensity !== 0.75) {
  throw new Error(`First-run color preset should migrate to 1.4x and 75%: ${JSON.stringify(migratedColorPreset)}`)
}
store.set('locobots-save-v2', JSON.stringify({ settings: { crtColorMode: 'bw', crtRasterWidth: 2.5, crtIntensity: 0 } }))
const migratedBwPreset = loadSave().settings
if (migratedBwPreset.crtRasterWidth !== 1.9 || migratedBwPreset.crtIntensity !== 0.95) {
  throw new Error(`First-run B/W preset should apply its width/intensity values: ${JSON.stringify(migratedBwPreset)}`)
}

store.set('locobots-save-v2', JSON.stringify({ crtPresetDefaultsVersion: 1, settings: { crtColorMode: 'color', crtRasterWidth: 1.4, crtIntensity: 0.75, crtPalette: 'pepto', smoothC64Mouse: true } }))
const freshSession = loadSessionSave().settings
if (freshSession.audioOn || freshSession.musicOn || freshSession.sfxOn || !freshSession.c64SoundOn || !freshSession.smoothC64Mouse || freshSession.crtPalette !== 'pepto') {
  throw new Error(`Fresh sessions must start with master audio, music, and FX OFF while preserving non-audio settings: ${JSON.stringify(freshSession)}`)
}

store.set('locobots-save-v2', JSON.stringify({ settings: { audioOn: false, musicOn: true, sfxOn: false } }))
const audioOff = loadSave().settings
if (audioOff.audioOn || !audioOff.musicOn || audioOff.sfxOn) {
  throw new Error(`Audio master OFF should preserve selected sound mode without enabling playback: ${JSON.stringify(audioOff)}`)
}

store.set('locobots-save-v2', JSON.stringify({ crtPresetDefaultsVersion: 1, settings: { smoothC64Mouse: 'yes', crtRasterWidth: 99, crtIntensity: -2, crtColorMode: 'weird', crtPalette: 'retro', graphicsPalette: 'green', sidProfile: 'bad', c64SoundOn: 'yes' } }))
const clamped = loadSave().settings
if (!clamped.smoothC64Mouse || clamped.crtRasterWidth !== 2.5 || clamped.crtIntensity !== 0 ||
    clamped.crtColorMode !== 'color' || clamped.crtPalette !== 'current' || clamped.audioOn || !clamped.c64SoundOn || clamped.sidProfile !== '6581-r2' ||
    'graphicsPalette' in clamped) {
  throw new Error(`Invalid CRT values were not sanitized: ${JSON.stringify(clamped)}`)
}

console.log('Graphics/audio settings ok: persistence, independent MUSIC/FX, C64 handoff, and range clamps')

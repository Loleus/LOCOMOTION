import { chooseLanguage, translate } from '../src/game/i18n'
import { loadSave, persist } from '../src/game/storage'

const cases: [Parameters<typeof translate>[0], string, string][] = [
  ['pl', 'USTAWIENIA', 'USTAWIENIA'],
  ['en', 'USTAWIENIA', 'SETTINGS'],
  ['en', 'INSTRUKCJA', 'RULES'],
  ['pl', 'INSTRUKCJA', 'ZASADY'],
  ['pl', 'NASTĘPNY POZIOM', 'NASTĘPNY POZIOM'],
  ['en', 'NASTĘPNY POZIOM', 'NEXT LEVEL'],
  ['pl', 'NASTĘPNA PULA', 'NASTĘPNA PULA'],
  ['en', 'NASTĘPNA PULA', 'NEXT BANK'],
  ['pl', 'JESZCZE RAZ', 'JESZCZE RAZ'],
  ['en', 'JESZCZE RAZ', 'RETRY'],
  ['pl', 'PARAMETRY', 'PARAMETRY'],
  ['en', 'PARAMETRY', 'SETTINGS'],
  ['pl', 'CRT RASTER SHADER', 'EFEKT CRT'],
  ['en', 'CRT RASTER SHADER', 'CRT SCANLINES'],
  ['en', 'Progres banku A wyzerowany.', 'Bank A progress reset.'],
  ['en', 'DOSTĘPNE POZIOMY BANKU C: 1–4', 'AVAILABLE LEVELS IN BANK C: 1–4'],
  ['en', 'BANK M NIE JEST DOSTĘPNY W ZAINSTALOWANYCH DANYCH', 'BANK M IS NOT AVAILABLE IN THE INSTALLED GAME DATA'],
]
for (const [language, phrase, expected] of cases) {
  const actual = translate(language, phrase)
  if (actual !== expected) throw new Error(`${language}: ${phrase}: expected ${expected}, got ${actual}`)
}
if (chooseLanguage('pl', 'pl') !== 'en' || chooseLanguage('pl', 'en') !== 'en' || chooseLanguage('en', 'en') !== 'pl') {
  throw new Error('Clicking the active language must switch to the other language')
}

const stored = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => { stored.set(key, String(value)) },
    removeItem: (key: string) => { stored.delete(key) },
  },
})
const fresh = loadSave()
if (fresh.settings.language !== 'pl') throw new Error('Polish must be the default language')
fresh.settings.language = 'en'
persist(fresh)
if (loadSave().settings.language !== 'en') throw new Error('Language preference should survive reload')
console.log('Language dictionary, default, persistence and dynamic messages ok')

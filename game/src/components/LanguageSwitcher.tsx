import { chooseLanguage, type Language } from '../game/i18n'

interface Props {
  language: Language
  onChange: (language: Language) => void
}

const FLAGS: { language: Language; label: string; src: string }[] = [
  { language: 'pl', label: 'Polski', src: '/icons/flag-pl.svg' },
  { language: 'en', label: 'English', src: '/icons/flag-gb.svg' },
]

export function LanguageSwitcher({ language, onChange }: Props) {
  const select = (target: Language) => onChange(chooseLanguage(language, target))
  return (
    <nav className="languageSwitcher" aria-label={language === 'pl' ? 'Wybór języka' : 'Language selection'}>
      {FLAGS.map((flag) => (
        <button
          key={flag.language}
          type="button"
          className={`languageFlag ${language === flag.language ? 'active' : 'inactive'}`}
          aria-label={flag.label}
          aria-pressed={language === flag.language}
          title={flag.label}
          onClick={() => select(flag.language)}
        >
          <img src={flag.src} alt="" />
        </button>
      ))}
    </nav>
  )
}

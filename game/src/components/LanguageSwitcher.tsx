import { chooseLanguage, type Language } from '../game/i18n'

interface Props {
  language: Language
  onChange: (language: Language) => void
}

// These are the same inline, circle-clipped SVG flags used by
// Loleus/jelly_lifting/src/components/LanguageSwitcher.tsx.
function FlagPL() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" style={{ width: '100%', height: '100%', display: 'block' }}>
      <mask id="pl-c"><circle cx="256" cy="256" r="256" fill="#fff" /></mask>
      <g mask="url(#pl-c)">
        <path fill="#eee" d="M0 0h512v256H0z" />
        <path fill="#d80027" d="M0 256h512v256H0z" />
      </g>
    </svg>
  )
}

function FlagGB() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" style={{ width: '100%', height: '100%', display: 'block' }}>
      <mask id="gb-c"><circle cx="256" cy="256" r="256" fill="#fff" /></mask>
      <g mask="url(#gb-c)">
        <path fill="#eee" d="m0 0 8 22-8 23v23l32 54-32 54v32l32 48-32 48v32l32 54-32 54v68l22-8 23 8h23l54-32 54 32h32l48-32 48 32h32l54-32 54 32h68l-8-22 8-23v-23l-32-54 32-54v-32l-32-48 32-48v-32l-32-54 32-54V0l-22 8-23-8h-23l-54 32-54-32h-32l-48 32-48-32h-32l-54 32L68 0H0z" />
        <path fill="#0052b4" d="M336 0v108L444 0Zm176 68L404 176h108zM0 176h108L0 68ZM68 0l108 108V0Zm108 512V404L68 512ZM0 444l108-108H0Zm512-108H404l108 108Zm-68 176L336 404v108z" />
        <path fill="#d80027" d="M0 0v45l131 131h45L0 0zm208 0v208H0v96h208v208h96V304h208v-96H304V0h-96zm259 0L336 131v45L512 0h-45zM176 336 0 512h45l131-131v-45zm160 0 176 176v-45L381 336h-45z" />
      </g>
    </svg>
  )
}

const FLAGS = [
  { language: 'pl' as const, label: 'Polski', Flag: FlagPL },
  { language: 'en' as const, label: 'English', Flag: FlagGB },
]

export function LanguageSwitcher({ language, onChange }: Props) {
  return (
    <nav className="languageSwitcher" aria-label={language === 'pl' ? 'Wybór języka' : 'Language selection'}>
      {FLAGS.map(({ language: target, label, Flag }) => (
        <button
          key={target}
          type="button"
          className="languageFlag"
          aria-label={label}
          aria-pressed={language === target}
          title={label}
          style={{ filter: language === target ? 'grayscale(1)' : 'none' }}
          onClick={() => onChange(chooseLanguage(language, target))}
        >
          <Flag />
        </button>
      ))}
    </nav>
  )
}

import { useState } from 'react'
import { music } from '../game/audio'
import { LEVEL_COUNT, PASSWORDS, boardNameOf, gameStartLevel, levelName } from '../game/level'
import type { SaveData, Settings } from '../game/storage'

type Screen = 'menu' | 'scores' | 'settings' | 'help'

interface Props {
  screen: Screen
  setScreen: (s: Screen) => void
  save: SaveData
  setSettings: (s: Partial<Settings>) => void
  onStart: (level: number) => void
  onContinue: () => void
  showToast: (msg: string) => void
}

export function Menus({ screen, setScreen, save, setSettings, onStart, onContinue, showToast }: Props) {
  const [levelSel, setLevelSel] = useState(1)
  const [pass, setPass] = useState('')

  const tryPassword = () => {
    const p = pass.trim().toUpperCase()
    const idx = PASSWORDS.findIndex((x) => x === p)
    if (idx >= 0) {
      const start = gameStartLevel(idx + 1)
      showToast(`Hasło OK → gra ${String.fromCharCode(65 + idx + 1)}`)
      onStart(start)
    } else {
      showToast('Błędne hasło!')
      music.blip(160, 0.15, 'square', 0.2)
    }
  }

  if (screen === 'scores') {
    return (
      <div className="overlay" style={{ position: 'static', flex: 1 }}>
        <div className="panelbox">
          <h1>NAJLEPSZE WYNIKI</h1>
          {save.scores.length === 0 ? (
            <p>Brak wyników — zostań pierwszym botmistrzem.</p>
          ) : (
            <table className="scores">
              <thead><tr><th>#</th><th>WYNIK</th><th>POZIOM</th></tr></thead>
              <tbody>
                {save.scores.map((s, i) => (
                  <tr key={i}><td>{i + 1}</td><td>{s.score}</td><td>{s.level}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          <div style={{ marginTop: 14 }}>
            <button className="primary" onClick={() => setScreen('menu')}>WSTECZ</button>
          </div>
        </div>
      </div>
    )
  }

  if (screen === 'settings') {
    const t = (key: keyof Settings, label: string) => (
      <div className="row">
        <span>{label}</span>
        <div className="toggle">
          <button className={save.settings[key] ? 'on' : ''} onClick={() => setSettings({ [key]: true })} style={save.settings[key] ? {} : { opacity: 0.55 }}>AN</button>
          <button className={!save.settings[key] ? 'on' : ''} onClick={() => setSettings({ [key]: false })} style={!save.settings[key] ? {} : { opacity: 0.55 }}>WY</button>
        </div>
      </div>
    )
    return (
      <div className="overlay" style={{ position: 'static', flex: 1 }}>
        <div className="panelbox">
          <h1>USTAWIENIA</h1>
          {t('musicOn', 'MUZYKA (krajowa, 64 takty)')}
          {t('sfxOn', 'EFEKTY')}
          {t('showFps', 'LICZNIK FPS')}
          <p style={{ fontSize: 11 }}>
            Muzyka domyślnie wyłączona. Wszystko zapisywane lokalnie w przeglądarce.
          </p>
          <div style={{ marginTop: 14 }}>
            <button className="primary" onClick={() => setScreen('menu')}>WSTECZ</button>
          </div>
        </div>
      </div>
    )
  }

  if (screen === 'help') {
    return (
      <div className="overlay" style={{ position: 'static', flex: 1 }}>
        <div className="panelbox">
          <h1>JAK GRAĆ</h1>
          <ul>
            <li>Stacje wypluwają <b>zdezelowane roboty</b>. Każdy ma tabliczkę z literą — to stacja docelowa.</li>
            <li>Klikaj <b>żółte zwrotnice</b> (mysz / dotyk / D-pad + ⟳ / spacja przy kursorze), by kierować ruchem.</li>
            <li>Robot przy zwrotnicy ustawionej pod niego <b>staje i czeka</b>.</li>
            <li>Zły cel = <b>zawraca</b>. Zderzenie = <b>−50 pkt</b> i iskry.</li>
            <li>Dostarcz wymagane roboty zanim czas minie. Pakunek <b style={{ color: 'var(--accent)' }}>żółty</b> = podwójne punkty EXTRA.</li>
            <li>Poziomy odblokowują <b>hasła</b> (AYTB…AYTL) — jak w oryginale z 1992.</li>
          </ul>
          <div style={{ marginTop: 14 }}>
            <button className="primary" onClick={() => setScreen('menu')}>WSTECZ</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="overlay" style={{ position: 'static', flex: 1 }}>
      <div className="panelbox">
        <h1>LOCO BOTS</h1>
        <p>Remake „Locomotion” (C64, 1992, Kingsoft). Zamiast pociągów — szalone, zdezelowane roboty. Plansze, zasady i timing zgodne z oryginałem.</p>

        <h2>GRA</h2>
        <div className="row">
          <span>Poziom startowy</span>
          <div className="keyrow">
            <button onClick={() => onContinue()} disabled={save.maxLevel <= 1} className="primary">
              KONTYNUUJ ({levelName(Math.min(save.maxLevel, LEVEL_COUNT))})
            </button>
            <button onClick={() => onStart(1)}>OD NOWA</button>
          </div>
        </div>
        <div className="row">
          <span>Wybór poziomu</span>
          <div className="keyrow">
            <button onClick={() => setLevelSel(Math.max(1, levelSel - 1))}>−</button>
            <span style={{ minWidth: 34, textAlign: 'center', color: levelSel <= save.maxLevel ? 'var(--accent)' : 'var(--dim)' }}>{levelName(levelSel)}</span>
            <span style={{ color: 'var(--dim)', fontSize: 12 }}>gra {levelName(levelSel)[0]}, plansza {boardNameOf(levelSel)}</span>
            <button onClick={() => setLevelSel(Math.min(LEVEL_COUNT, levelSel + 1))}>+</button>
            <button
              disabled={levelSel > save.maxLevel}
              onClick={() => onStart(levelSel)}
            >
              START
            </button>
          </div>
        </div>

        <h2>HASŁO</h2>
        <div className="row">
          <input
            className="passinput"
            value={pass}
            maxLength={4}
            placeholder="····"
            onChange={(e) => setPass(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())}
          />
          <button className="primary" onClick={tryPassword}>OK</button>
        </div>

        <div className="row" style={{ marginTop: 18 }}>
          <button onClick={() => setScreen('scores')}>WYNIKI</button>
          <button onClick={() => setScreen('settings')}>USTAWIENIA</button>
          <button onClick={() => setScreen('help')}>JAK GRAĆ</button>
        </div>
      </div>
    </div>
  )
}

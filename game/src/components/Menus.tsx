import { useEffect, useRef, useState, type ReactNode } from 'react'
import { music } from '../game/audio'
import { Engine, type EngineEvents } from '../game/engine'
import { renderFrame } from '../game/render'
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
  onResetProgress: () => void
  onUnlockAll: () => void
  showToast: (msg: string) => void
}

/**
 * Board PREVIEW under the menu: the selected board is built and rendered
 * (fit like the game screen, centered, EMPTY side bands) but NOT stepped —
 * the game has NOT started until START. Follows the level selector (+/-).
 */
function MenuBoard({ levelIdx1 }: { levelIdx1: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const noop = () => {}
    const events: EngineEvents = { onDeliver: noop, onCrash: noop, onLevelClear: noop, onGameOver: noop, onTick: noop }
    const engine = new Engine(levelIdx1, 0, events, Math.random, { infiniteTime: true, scoring: false })
    const off = document.createElement('canvas')
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3)
      canvas.width = Math.max(320, Math.round(window.innerWidth * dpr))
      canvas.height = Math.max(240, Math.round(window.innerHeight * dpr))
      // fit like the GAME stage: reserve the same side bars (220px + padding)
      const availW = Math.max(240, window.innerWidth - 2 * 236)
      const availH = Math.max(240, window.innerHeight - 24)
      const scale = Math.min((availW * dpr) / engine.level.widthPx, (availH * dpr) / engine.level.heightPx)
      renderFrame(off, engine, 0, { scale, cursor: null, hoverJunction: -1, showTargets: false })
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#200f0b'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(off, 0, 0, off.width, off.height, Math.round((canvas.width - off.width) / 2), Math.round((canvas.height - off.height) / 2), off.width, off.height)
    }
    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [levelIdx1])
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', zIndex: 0, pointerEvents: 'none' }} />
}



export function Menus({ screen, setScreen, save, setSettings, onStart, onContinue, onResetProgress, onUnlockAll, showToast }: Props) {
  // the selector opens on the CURRENT frontier board, not A1
  const [levelSel, setLevelSel] = useState(save.progress.level)
  const [pass, setPass] = useState('')

  // menu shell: the SAME left/right bars as the game screen, around the
  // centered panel, with the static board preview underneath
  const shell = (idx: number, inner: ReactNode) => (
    <>
      <MenuBoard levelIdx1={idx} />
      <div className="app" style={{ position: 'relative', zIndex: 1 }}>
        <div className="menuLayout">
          <div className="sidepanel left">
            <div className="sideTitle">LOCO BOTS</div>
            <div className="levelinfo">
              <span className="liLevel">Postęp: poziom {save.progress.level}</span>
              <span className="liLevel">Wynik: {save.progress.score}</span>
            </div>
            <button onClick={onUnlockAll}>ODBLOKUJ WSZYSTKIE</button>
          </div>
          <div className="menuCenter">{inner}</div>
          <div className="sidebar">
            <div className="btnrow">
              <button onClick={() => setScreen('menu')}>MENU</button>
              <button onClick={() => setScreen('scores')}>WYNIKI</button>
              <button onClick={() => setScreen('settings')}>USTAWIENIA</button>
              <button onClick={() => setScreen('help')}>JAK GRAĆ</button>
            </div>
          </div>
        </div>
      </div>
    </>
  )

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
    return shell(levelSel, (
      <div className="overlay" style={{ position: 'static', flex: 1, background: 'rgba(10, 8, 18, 0.60)' }}>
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
          <h2 style={{ marginTop: 18 }}>RANKING POZIOMÓW (BEST)</h2>
          {Object.keys(save.levelBest).length === 0 ? (
            <p style={{ fontSize: 14 }}>Brak — zagraj poziomy, żeby zapisać najlepsze wyniki.</p>
          ) : (
            <table className="scores">
              <thead><tr><th>POZIOM</th><th>NAJLEPSZY WYNIK</th></tr></thead>
              <tbody>
                {Object.entries(save.levelBest)
                  .map(([k, v]) => ({ lvl: Number(k), v }))
                  .sort((a, b) => a.lvl - b.lvl)
                  .map((row) => (
                    <tr key={row.lvl}><td>{levelName(row.lvl)}</td><td>{row.v}</td></tr>
                  ))}
              </tbody>
            </table>
          )}
          <p style={{ fontSize: 13, color: 'var(--dim)' }}>
            Powtórki zaliczonych poziomów nie dodają punktów do kampanii — zapisują tylko BEST poziomu.
          </p>
          <div style={{ marginTop: 14 }}>
            <button className="primary" onClick={() => setScreen('menu')}>WSTECZ</button>
          </div>
        </div>
      </div>
    ))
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
    return shell(levelSel, (
      <div className="overlay" style={{ position: 'static', flex: 1, background: 'rgba(10, 8, 18, 0.60)' }}>
        <div className="panelbox">
          <h1>USTAWIENIA</h1>
          {t('musicOn', 'MUZYKA (krajowa, 64 takty)')}
          {t('sfxOn', 'EFEKTY')}
          {t('showFps', 'LICZNIK FPS')}
          {t('tutorialOn', 'PODPOWIEDZI (kontekstowe, plansza A1)')}
          <h2>TRAINER</h2>
          {t('trainerTime', 'NIESKOŃCZONY CZAS (licznik stoi)')}
          {t('trainerShowTargets', 'PODŚWIETLAJ CEL ROBOTA (pierścień na stacji)')}
          <p style={{ fontSize: 14 }}>
            Trainer to opcje ułatwień — działają od razu przy starcie poziomu.
          </p>
          <div style={{ marginTop: 14 }}>
            <button className="primary" onClick={() => setScreen('menu')}>WSTECZ</button>
          </div>
        </div>
      </div>
    ))
  }

  if (screen === 'help') {
    return shell(levelSel, (
      <div className="overlay" style={{ position: 'static', flex: 1, background: 'rgba(10, 8, 18, 0.60)' }}>
        <div className="panelbox">
          <h1>JAK GRAĆ</h1>
          <ul>
            <li>Na starcie plansza jest <b>pusta</b>. Stacja najpierw <b>miga ~3 s</b> (żółty puls „IN”) — zapowiedź przyjazdu; potem robot <b>pojawia się NA stacji</b>, stoi dobą sekundę (czas na przestawienie zwrotnic) i dopiero rusza. Roboty wjeżdżają <b>pojedynczo, w odstępach ~10-15 s</b> (losowe liczniki slotów, jak na C64) — plansza zapełnia się powoli.</li>
            <li>Każdy robot ma tabliczkę z <b>literą</b> — to jego stacja docelowa. Doprowadź go tam, a zostanie <b>dostarczony</b> (+100, żółty pakunek = podwójne EXTRA).</li>
            <li>Klikaj <b>zwrotnice</b> (mysz / dotyk / D-pad + ⟳ / spacja przy kursorze). Klik <b>cykluje 3 stany</b>: zawsze dokładnie jedna odnoga jest zamknięta.</li>
            <li>Legenda zwrotnicy: <b style={{ color: '#7ee787' }}>zielone odnogi</b> = połączone, <b style={{ color: '#ff6363' }}>czerwona przerywana</b> = zamknięta, jasna kropka = mechanizm. Robot ustawiony pod zamkniętą odnogę <b>staje i czeka</b>.</li>
            <li>Stacja z niezgodną literą = robot <b>zawraca</b>. Zderzenie = <b>−50 pkt</b> i iskry; roboty wjeżdżające z zajezdni mają chwilę ochrony.</li>
            <li>
              <b>Eliminacja na trasie</b> — zderzenie zdarza się tylko w dwóch sytuacjach i zawsze odpadają <b>oba</b> roboty (−50, iskry):
              <br />• <b>czołowo na odcinku</b> — dwa roboty jadą po tym samym torze naprzeciw sobie;
              <br />• <b>konflikt na zwrotnicy</b> — dwa roboty podjeżdżają do tego samego punktu w tej samej chwili z różnych odnóg.
              <br />W innych przypadkach roboty <b>nie rozbijają się</b>: doganiający <b>czeka w kolejce</b> za poprzednikiem, a przed zwrotnicą zajęty
              przez stojącego robota — zatrzymuje się przed nią. Roboty wjeżdżające z zajezdni mają chwilę ochrony.
            </li>
            <li>Trainer w <b>USTAWIENIACH</b>: nieskończony czas i podświetlanie celu każdego robota (pierścień w kolorze robota na stacji docelowej).</li>
            <li>Dostarcz wymagane roboty zanim <b>czas minie</b> (ZEIT/AUFTRAG × AUFRÄGE — parametry 1:1 z oryginalnych danych C64).</li>
            <li>Poziomy odblokowują <b>hasła</b> (AYTB…AYTL) — jak w oryginale z 1992. Podpowiedzi w grze włączysz/wyłączysz w <b>USTAWIENIACH</b>.</li>
          </ul>
          <div style={{ marginTop: 14 }}>
            <button className="primary" onClick={() => setScreen('menu')}>WSTECZ</button>
          </div>
        </div>
      </div>
    ))
  }

  return shell(levelSel, (
    <div className="overlay" style={{ position: 'static', flex: 1, background: 'rgba(10, 8, 18, 0.60)' }}>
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
            <span style={{ color: 'var(--dim)', fontSize: 14.5 }}>gra {levelName(levelSel)[0]}, plansza {boardNameOf(levelSel)}</span>
            <button onClick={() => setLevelSel(Math.min(save.maxLevel, levelSel + 1))} disabled={levelSel >= save.maxLevel}>+</button>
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

        <p style={{ fontSize: 13, marginTop: 14, color: 'var(--dim)' }}>
          Postęp: poziom {save.progress.level}, wynik {save.progress.score}. KONTYNUUJ wraca tuż tuż.
        </p>
        <div className="row">
          <button onClick={onResetProgress}>RESET PROGRESU</button>
        </div>
      </div>
    </div>
  ))
}

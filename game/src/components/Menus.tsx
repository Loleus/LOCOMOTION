import { useEffect, useRef, useState, type ReactNode } from 'react'
import { music } from '../game/audio'
import { renderFrame } from '../game/render'
import { Engine, type EngineEvents } from '../game/engine'
import { FsButton } from './FsButton'
import { LEVEL_COUNT, PASSWORDS, boardNameOf, gameStartLevel, levelName, CELL, registerCustomLevel, buildGraph, type LevelGraph } from '../game/level'
import type { SaveData, Settings, CustomBoard } from '../game/storage'
import { customRaw, connsFromEdges, edgesFromConns, validateDraft, EDITOR_W, EDITOR_H } from '../game/customBoard'

type Screen = 'menu' | 'scores' | 'settings' | 'help' | 'editor'

interface Props {
  screen: Screen
  setScreen: (s: Screen) => void
  save: SaveData
  setSettings: (s: Partial<Settings>) => void
  onStart: (level: number) => void
  onContinue: () => void
  onResetProgress: () => void
  onUnlockAll: () => void
  onSaveBoard: (b: CustomBoard) => void
  onDeleteBoard: (name: string) => void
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
    // the engine is NEVER stepped: the preview goes through the REAL renderer
    // (renderFrame), so switch tiles ARE visible (dynamic layer) at their
    // initial states; no robots — the game starts only on START
    const engine = new Engine(levelIdx1, 0, events, Math.random, { infiniteTime: true, scoring: false })
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3)
      const parent = canvas.parentElement
      if (!parent) return
      const availW = Math.max(200, parent.clientWidth - 10)
      const availH = Math.max(200, parent.clientHeight - 10)
      const scale = Math.min(availW / engine.level.widthPx, availH / engine.level.heightPx)
      renderFrame(canvas, engine, 0, { scale, cursor: null, hoverJunction: -1, showTargets: false })
    }
    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [levelIdx1])
  return <canvas ref={ref} className="menuBoard" style={{ position: 'absolute', inset: 0, margin: 'auto', zIndex: 0, pointerEvents: 'none' }} />
}

/** PLAN EDITOR: drag between adjacent tiles to carve track (the REVOLVE
 *  generator model: a connection opens on BOTH tiles), place stations A-D,
 *  then PLAY the board. The preview runs the REAL renderer with a
 *  never-stepped fake engine, so the tiles look exactly like in the game. */
function BoardEditor({ initial, onPlay, onSave, showToast }: {
  initial: CustomBoard | null
  onPlay: (idx: number) => void
  onSave: (b: CustomBoard) => void
  showToast: (m: string) => void
}) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const [conns, setConns] = useState<number[][]>(() =>
    initial ? connsFromEdges(initial.edges) : Array.from({ length: EDITOR_H }, () => Array(EDITOR_W).fill(0)),
  )
  const [stations, setStations] = useState<[number, number][]>(initial ? [...initial.stations] : [])
  const [tool, setTool] = useState<'track' | 'erase' | 'station'>('track')
  const [name, setName] = useState(initial ? initial.name.slice(2) : 'PLAN 1')
  const [version, setVersion] = useState(0)
  const drag = useRef<{ last: [number, number] } | null>(null)

  const edges = edgesFromConns(conns)
  const error = validateDraft(edges, stations)

  // preview = the REAL renderer (static layer + junction tiles from the
  // Y-atlas) over the DRAFT graph; every edit bumps version -> fresh cache
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const raw = customRaw({ name: 'U:draft' + version, edges, stations })
    const graph: LevelGraph = buildGraph(10000 + version, raw)
    const parent = canvas.parentElement
    const availW = Math.max(160, (parent?.clientWidth ?? 320) - 10)
    const availH = Math.max(120, (parent?.clientHeight ?? 220) - 10)
    const scale = Math.min(availW / graph.widthPx, availH / graph.heightPx)
    const fake = { level: graph, robots: [], time: 0, pendingEntries: [] } as unknown as Engine
    renderFrame(canvas, fake, 0, { scale, cursor: null, hoverJunction: -1, showTargets: false })
    // editor overlay: tile grid, station letters, broken-station rings
    const ctx = canvas.getContext('2d')!
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(255,255,255,0.10)'
    for (let x = 0; x <= EDITOR_W; x++) {
      ctx.beginPath()
      ctx.moveTo(x * CELL, 0)
      ctx.lineTo(x * CELL, EDITOR_H * CELL)
      ctx.stroke()
    }
    for (let y = 0; y <= EDITOR_H; y++) {
      ctx.beginPath()
      ctx.moveTo(0, y * CELL)
      ctx.lineTo(EDITOR_W * CELL, y * CELL)
      ctx.stroke()
    }
    const letters = 'ABCD'
    stations.forEach(([tx, ty], i) => {
      const hasTrack = (conns[ty]?.[tx] ?? 0) !== 0
      if (!hasTrack) {
        ctx.strokeStyle = '#ff6363'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc((tx + 0.5) * CELL, (ty + 0.5) * CELL, 9, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.fillStyle = hasTrack ? '#ffe2c4' : '#ff6363'
      ctx.font = 'bold 10px monospace'
      ctx.textAlign = 'center'
      ctx.fillText(letters[i] ?? '?', (tx + 0.5) * CELL, (ty + 0.5) * CELL + 3.5)
    })
  })

  const tileFromEvent = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
    const canvas = ref.current
    if (!canvas) return null
    const r = canvas.getBoundingClientRect()
    const x = Math.floor(((e.clientX - r.left) / r.width) * EDITOR_W)
    const y = Math.floor(((e.clientY - r.top) / r.height) * EDITOR_H)
    if (x < 0 || y < 0 || x >= EDITOR_W || y >= EDITOR_H) return null
    return [x, y]
  }

  const connect = (a: [number, number], b: [number, number], on: boolean) => {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    if (Math.abs(dx) + Math.abs(dy) !== 1) return
    setConns((prev) => {
      const next = prev.map((r) => [...r])
      const bitA = dx === 1 ? 2 : dx === -1 ? 8 : dy === 1 ? 4 : 1
      const bitB = dx === 1 ? 8 : dx === -1 ? 2 : dy === 1 ? 1 : 4
      if (on) {
        next[a[1]][a[0]] |= bitA
        next[b[1]][b[0]] |= bitB
      } else {
        next[a[1]][a[0]] &= ~bitA
        next[b[1]][b[0]] &= ~bitB
      }
      return next
    })
    setVersion((v) => v + 1)
  }

  const cycleStation = (t: [number, number]) => {
    setStations((prev) => {
      const i = prev.findIndex((s) => s[0] === t[0] && s[1] === t[1])
      if (i >= 0) return prev.filter((_, k) => k !== i)
      if (prev.length >= 4) {
        showToast('Maksymalnie 4 stacje (A–D).')
        return prev
      }
      return [...prev, t]
    })
    setVersion((v) => v + 1)
  }

  const boardName = () => {
    const n = name.trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, '') || 'PLAN'
    return 'U:' + n.slice(0, 12)
  }

  const play = () => {
    if (error) {
      showToast(error)
      return
    }
    onPlay(registerCustomLevel(customRaw({ name: boardName(), edges, stations })))
  }

  const save = () => {
    if (error) {
      showToast(error)
      return
    }
    onSave({ name: boardName(), edges, stations })
  }

  const clear = () => {
    setConns(Array.from({ length: EDITOR_H }, () => Array(EDITOR_W).fill(0)))
    setStations([])
    setVersion((v) => v + 1)
  }

  const toolBtn = (t: 'track' | 'erase' | 'station', label: string) => (
    <button className={tool === t ? 'on' : ''} onClick={() => setTool(t)} style={tool === t ? {} : { opacity: 0.55 }}>
      {label}
    </button>
  )

  return (
    <div>
      <div className="keyrow" style={{ marginBottom: 6 }}>
        {toolBtn('track', 'TOR')}
        {toolBtn('erase', 'WYMAZ')}
        {toolBtn('station', 'STACJA')}
        <button onClick={clear}>WYCZYŚĆ</button>
      </div>
      <canvas
        ref={ref}
        style={{ touchAction: 'none', width: '100%', maxWidth: 480, display: 'block', margin: '0 auto', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6 }}
        onPointerDown={(e) => {
          const t = tileFromEvent(e)
          if (!t) return
          if (tool === 'station') cycleStation(t)
          else drag.current = { last: t }
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          const t = tileFromEvent(e)
          if (!t) return
          if (t[0] !== drag.current.last[0] || t[1] !== drag.current.last[1]) {
            connect(drag.current.last, t, tool === 'track')
            drag.current.last = t
          }
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
      />
      <div className="row" style={{ marginTop: 8 }}>
        <span>NAZWA</span>
        <input value={name} maxLength={12} onChange={(e) => setName(e.target.value)} style={{ maxWidth: 140 }} />
        <button onClick={save}>ZAPISZ</button>
        <button className="primary" onClick={play}>GRAJ</button>
      </div>
      <p style={{ fontSize: 13, color: error ? '#ff6363' : 'var(--dim)' }}>{error ?? 'Plan gotowy — GRAJ albo ZAPISZ w USTAWIENIACH.'}</p>
    </div>
  )
}

export function Menus({ screen, setScreen, save, setSettings, onStart, onContinue, onResetProgress, onUnlockAll, onSaveBoard, onDeleteBoard, showToast }: Props) {
  // the selector opens on the CURRENT frontier board, not A1
  const [levelSel, setLevelSel] = useState(save.progress.level)
  const [editBoard, setEditBoard] = useState<CustomBoard | null>(null)
  const onPlayCustom = (b: CustomBoard) => onStart(registerCustomLevel(customRaw(b)))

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
              <FsButton />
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

  if (screen === 'scores') {
    return shell(levelSel, (
      <div className="overlay" style={{ position: 'relative', zIndex: 1, flex: 1, background: 'rgba(10, 8, 18, 0.60)' }}>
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
      <div className="overlay" style={{ position: 'relative', zIndex: 1, flex: 1, background: 'rgba(10, 8, 18, 0.60)' }}>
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
          <h2>HASŁA (klik = grasz od razu)</h2>
          <div className="passlist">
            {PASSWORDS.map((pw, i) => (
              <button key={pw} onClick={() => onStart(gameStartLevel(i + 1))}>
                GRA {String.fromCharCode(65 + i + 1)} — {pw}
              </button>
            ))}
          </div>
          <h2>EDYTOR PLANÓW</h2>
          <div className="row">
            <button className="primary" onClick={() => { setEditBoard(null); setScreen('editor') }}>OTWÓRZ EDYTOR</button>
          </div>
          {save.customBoards.length > 0 && (
            <div className="passlist" style={{ marginTop: 6 }}>
              {save.customBoards.map((b) => (
                <div key={b.name} className="boardrow">
                  <span>{b.name.slice(2)}</span>
                  <div className="keyrow">
                    <button onClick={() => onPlayCustom(b)}>GRAJ</button>
                    <button onClick={() => { setEditBoard(b); setScreen('editor') }}>EDYTUJ</button>
                    <button onClick={() => onDeleteBoard(b.name)}>KASUJ</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p style={{ fontSize: 13, color: 'var(--dim)' }}>
            Hasła działają jak w oryginale — klik i grasz od startu danej gry (B…L). Własne plansze nie ruszają kampanii (bez punktów progresu).
          </p>
          <div style={{ marginTop: 14 }}>
            <button className="primary" onClick={() => setScreen('menu')}>WSTECZ</button>
          </div>
        </div>
      </div>
    ))
  }

  if (screen === 'editor') {
    return shell(levelSel, (
      <div className="overlay" style={{ position: 'relative', zIndex: 1, flex: 1, background: 'rgba(10, 8, 18, 0.60)' }}>
        <div className="panelbox" style={{ maxWidth: 560 }}>
          <h1>EDYTOR PLANÓW</h1>
          <p style={{ fontSize: 13.5, color: 'var(--dim)' }}>
            TOR: przeciągnij między sąsiednimi kafelkami (łączenie jak w generatorze kafli). STACJA: klik = dodaj/usuń (A–D, maks 4). Zwrotnice powstają same na każdym rozwidleniu. GRAJ = plan od razu jako poziom.
          </p>
          <BoardEditor
            key={editBoard?.name ?? 'new'}
            initial={editBoard}
            onPlay={(idx) => onStart(idx)}
            onSave={(b) => {
              onSaveBoard(b)
              showToast('Plan zapisany — GRAJ / EDYTUJ w USTAWIENIACH.')
            }}
            showToast={showToast}
          />
          <div style={{ marginTop: 12 }}>
            <button className="primary" onClick={() => setScreen('settings')}>WSTECZ</button>
          </div>
        </div>
      </div>
    ))
  }

  if (screen === 'help') {
    return shell(levelSel, (
      <div className="overlay" style={{ position: 'relative', zIndex: 1, flex: 1, background: 'rgba(10, 8, 18, 0.60)' }}>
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
            <li><b>Hasła</b> do gier (AYTB…AYTL, jak w oryginale z 1992) są w <b>USTAWIENIACH</b> — klik wiersz i grasz od razu, bez wpisywania. Własne plansze narysujesz w <b>EDYTORZE PLANÓW</b> (USTAWIENIA → EDYTOR).</li>
          </ul>
          <div style={{ marginTop: 14 }}>
            <button className="primary" onClick={() => setScreen('menu')}>WSTECZ</button>
          </div>
        </div>
      </div>
    ))
  }

  return shell(levelSel, (
    <div className="overlay" style={{ position: 'relative', zIndex: 1, flex: 1, background: 'rgba(10, 8, 18, 0.60)' }}>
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

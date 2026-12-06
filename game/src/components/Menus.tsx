import { useEffect, useRef, useState, type ReactNode } from 'react'
import { renderFrame } from '../game/render'
import { Engine, type EngineEvents } from '../game/engine'
import { LEVEL_COUNT, PASSWORDS, gameStartLevel, gameLetterOf, levelMeta, levelName, CELL, registerCustomLevel, buildGraph, type LevelGraph } from '../game/level'
import type { SaveData, Settings, CustomBoard } from '../game/storage'
import { customRaw, connsFromEdges, edgesFromConns, validateDraft, EDITOR_W, EDITOR_H, EDITOR_PIECES, PIECE_ERASE, EDITOR_MAX_STATIONS, iconEdges } from '../game/customBoard'

type Screen = 'menu' | 'scores' | 'settings' | 'help' | 'editor' | 'game'

interface Props {
  screen: Screen
  setScreen: (s: Screen) => void
  save: SaveData
  setSettings: (s: Partial<Settings>) => void
  onStart: (level: number) => void
  onContinue: () => void
  onResetProgress: () => void
  onResetLevels: () => void
  onCloseSettings: () => void
  onUnlockAll: () => void
  onSaveBoard: (b: CustomBoard) => void
  onDeleteBoard: (name: string) => void
  showToast: (msg: string) => void
}

const NOOP_EVENTS: EngineEvents = { onDeliver: () => {}, onCrash: () => {}, onLevelClear: () => {}, onGameOver: () => {}, onTick: () => {} }

// palette icons share ONE never-stepped engine: each icon is a 3x3 mini
// board rendered by the REAL renderer, so the palette looks exactly like
// the tiles the game will draw
const ICON_ENGINE = new Engine(1, 0, NOOP_EVENTS, Math.random, { infiniteTime: true, scoring: false })

/** palette icon: the piece stamped on a 3x3 board, rendered in-game-identically */
function PieceIcon({ mask, station, iconKey }: { mask: number; station: boolean; iconKey: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const size = 44
    if (cv.width !== size) {
      cv.width = size
      cv.height = size
    }
    const raw = customRaw({ name: 'U:icon', edges: iconEdges(mask), stations: station ? [[1, 1]] : [], w: 3, h: 3 })
    const g: LevelGraph = buildGraph(30000 + mask * 2 + (station ? 1 : 0), raw)
    ICON_ENGINE.level = g
    renderFrame(cv, ICON_ENGINE, 0, { scale: size / (3 * CELL), cursor: null, hoverJunction: -1, showTargets: false })
  }, [iconKey, mask, station])
  return <canvas ref={ref} style={{ width: 24, height: 24, display: 'block' }} />
}

/**
 * Board PREVIEW under the menu: the selected board is built and rendered
 * (fit like the game screen, centered) but NOT stepped — the game has NOT
 * started until START. Follows the level SELECT dropdown.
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
      const availW = Math.max(200, parent.clientWidth)
      const availH = Math.min(1000, Math.max(200, parent.clientHeight))
      // cap: the preview canvas is absolutely positioned WITHOUT max-width —
      // an unclamped scale on a tall page made it wider than the card
      const scale = Math.min(availW / engine.level.widthPx, availH / engine.level.heightPx, 6)
      try {
        renderFrame(canvas, engine, 0, { scale, cursor: null, hoverJunction: -1, showTargets: false })
      } catch (err) {
        console.error('MenuBoard render failed for level', levelIdx1, err)
      }
    }
    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [levelIdx1])
  return (
    <>
      <canvas ref={ref} className="menuBoard" style={{ position: 'absolute', inset: 0, margin: 'auto', zIndex: 0, pointerEvents: 'none' }} />
    </>
  )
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
  const [piece, setPiece] = useState<string>('ns')
  // the palette is an OVERLAY on the board (like the original editor):
  // visible while idle, HIDDEN while actively painting, back on release
  const [palOpen, setPalOpen] = useState(true)
  const [name, setName] = useState(initial ? initial.name.slice(2) : 'PLAN 1')
  const [version, setVersion] = useState(0)
  const drag = useRef<{ last: [number, number] } | null>(null)

  const edges = edgesFromConns(conns)
  const error = validateDraft(edges, stations)

  // preview = the REAL renderer (static layer + junction tiles from the
  // Y-atlas) over the DRAFT graph; every edit bumps version -> fresh cache
  // REAL never-stepped engine whose level gets swapped for the draft graph:
  // renderFrame reads every engine field (robots, sparks, floats, ...) and a
  // hand-rolled fake object went BLACK the moment render gained a new field
  // ("engine.sparks is not iterable" -> the effect died before the grid)
  const previewEngine = useRef<Engine | null>(null)
  if (!previewEngine.current) {
    previewEngine.current = new Engine(1, 0, NOOP_EVENTS, Math.random, { infiniteTime: true, scoring: false })
  }
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const raw = customRaw({ name: 'U:draft' + version, edges, stations })
    const graph: LevelGraph = buildGraph(10000 + version, raw)
    const parent = canvas.parentElement
    const availW = Math.max(160, parent?.clientWidth ?? 320)
    // availH CLAMPED: the palette column can make this container very tall
    // and an unclamped fit would blow the draft canvas up to page size
    const availH = Math.min(320, Math.max(120, parent?.clientHeight ?? 220))
    // hard cap at the CSS maxWidth (300px) — renderFrame writes
    // canvas.style.width INLINE, and an inline width beyond max-width made
    // the canvas overflow the card horizontally
    const scale = Math.min(availW / graph.widthPx, availH / graph.heightPx, 300 / graph.widthPx)
    const engine = previewEngine.current!
    engine.level = graph
    renderFrame(canvas, engine, 0, { scale, cursor: null, hoverJunction: -1, showTargets: false })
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
    // letters in SCAN order — the engine letters stations in list order and
    // customRaw passes them scan-sorted, so this matches the game chips
    const scan = [...stations].sort((p, q) => p[1] - q[1] || p[0] - q[0])
    const letters = 'ABCDEF'
    stations.forEach(([tx, ty]) => {
      const hasTrack = (conns[ty]?.[tx] ?? 0) !== 0
      const li = scan.findIndex((p) => p[0] === tx && p[1] === ty)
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
      ctx.fillText(letters[li] ?? '?', (tx + 0.5) * CELL, (ty + 0.5) * CELL + 3.5)
    })
  })

  const tileFromEvent = (e: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }): [number, number] | null => {
    const canvas = ref.current
    if (!canvas) return null
    const r = canvas.getBoundingClientRect()
    const x = Math.floor(((e.clientX - r.left) / r.width) * EDITOR_W)
    const y = Math.floor(((e.clientY - r.top) / r.height) * EDITOR_H)
    if (x < 0 || y < 0 || x >= EDITOR_W || y >= EDITOR_H) return null
    return [x, y]
  }

  // PIECE STAMP (the original editor model): a piece replaces the WHOLE
  // tile — its 4-bit port mask overwrites whatever was there (discrete
  // track tiles, like placing rails in the C64/Amiga editor), never an OR
  const stamp = (t: [number, number]) => {
    if (piece === PIECE_ERASE) {
      eraseTile(t)
      return
    }
    const p = EDITOR_PIECES.find((x) => x.id === piece)
    if (!p) return
    setConns((prev) => {
      const next = prev.map((r) => [...r])
      next[t[1]][t[0]] = p.mask
      return next
    })
    setStations((prev) => {
      const has = prev.some((s) => s[0] === t[0] && s[1] === t[1])
      if (p.station) {
        if (has) return prev
        if (prev.length >= EDITOR_MAX_STATIONS) {
          showToast('Maksymalnie 6 stacji (A–F).')
          return prev
        }
        return [...prev, t]
      }
      // a track piece over a station tile removes the station
      return has ? prev.filter((s) => !(s[0] === t[0] && s[1] === t[1])) : prev
    })
    setVersion((v) => v + 1)
  }

  const eraseTile = (t: [number, number]) => {
    setConns((prev) => {
      const next = prev.map((r) => [...r])
      next[t[1]][t[0]] = 0
      return next
    })
    setStations((prev) => prev.filter((s) => !(s[0] === t[0] && s[1] === t[1])))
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

  // PALETTE: the original's piece list — groups + the eraser
  const groups: { title: string; ids: string[] }[] = [
    { title: 'TOR', ids: ['ns', 'ew'] },
    { title: 'ŁUKI', ids: ['ne', 'nw', 'se', 'sw'] },
    { title: 'ZWROTNICE', ids: ['t-nes', 't-new', 't-nsw', 't-esw'] },
    { title: 'SKRZYŻOWANIE', ids: ['cross'] },
    { title: 'STACJE', ids: ['st-n', 'st-e', 'st-s', 'st-w'] },
  ]
  const palBtn = (id: string) => {
    const p = EDITOR_PIECES.find((x) => x.id === id)
    if (!p) return null
    return (
      <button
        key={id}
        className={`pbtn ${piece === id ? 'on' : ''}`}
        title={p.label}
        aria-label={p.label}
        onClick={() => setPiece(id)}
      >
        <PieceIcon mask={p.mask} station={p.station} iconKey={id} />
      </button>
    )
  }

  const sel = piece === PIECE_ERASE ? 'GUMKA' : EDITOR_PIECES.find((x) => x.id === piece)?.label ?? ''

  return (
    <div>
      <div className="edWrap">
        <div className="edBoard">
          <canvas
            ref={ref}
            style={{ touchAction: 'none', width: '100%', maxWidth: 300, display: 'block', border: '2px solid #426c72', borderRadius: 6 }}
            onPointerDown={(e) => {
              const t = tileFromEvent(e)
              if (!t) return
              stamp(t)
              drag.current = { last: t }
              setPalOpen(false) // painting: the palette steps aside (original editor)
            }}
            onPointerMove={(e) => {
              if (!drag.current) return
              const t = tileFromEvent(e)
              if (!t) return
              if (t[0] !== drag.current.last[0] || t[1] !== drag.current.last[1]) {
                stamp(t)
                drag.current.last = t
              }
            }}
            onPointerUp={() => {
              drag.current = null
              setPalOpen(true)
            }}
            onPointerLeave={() => {
              drag.current = null
              setPalOpen(true)
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              const t = tileFromEvent(e)
              if (t) eraseTile(t)
            }}
          />
          {palOpen ? (
            <div className="edPal">
              {groups.map((g) => (
                <div key={g.title}>
                  <div className="edPalTitle">{g.title}</div>
                  <div className="edPalRow">{g.ids.map((id) => palBtn(id))}</div>
                </div>
              ))}
              <div className="edPalTitle">GUMKA</div>
              <div className="edPalRow">
                <button
                  className={`pbtn ${piece === PIECE_ERASE ? 'on' : ''}`}
                  title="GUMKA — wymaż kafel (też prawy przycisk myszy)"
                  aria-label="Gumka"
                  onClick={() => setPiece(PIECE_ERASE)}
                >
                  <span className="pbtnErase">✕</span>
                </button>
                <button className="wbtn small muted" onClick={clear}>WYCZYŚĆ</button>
              </div>
            </div>
          ) : (
            <button className="edPalShow" onClick={() => setPalOpen(true)} title="Pokaż paletę kafli">KAFLE</button>
          )}
        </div>
      </div>
      <div className="wrow" style={{ marginTop: 6 }}>
        <input className="winput" value={name} maxLength={12} onChange={(e) => setName(e.target.value)} />
        <button className="wbtn" onClick={save}>ZAPISZ</button>
        <button className="wbtn on-green" onClick={play}>GRAJ</button>
      </div>
      <p className="wnote" style={{ color: error ? '#ff6363' : '#788398' }}>{error ?? `Wybrany: ${sel} — klikaj/draguj po planszy.`}</p>
    </div>
  )
}

export function Menus({ screen, setScreen, save, setSettings, onStart, onContinue, onResetProgress, onResetLevels, onUnlockAll, onSaveBoard, onDeleteBoard, showToast, onCloseSettings }: Props) {
  // the SELECT opens on the CURRENT frontier board, not A1
  const [levelSel, setLevelSel] = useState(save.progress.level)
  const [codeOpen, setCodeOpen] = useState(false)
  const [confirmLevels, setConfirmLevels] = useState(false)
  const codeRef = useRef<HTMLDivElement | null>(null)
  const [dropOpen, setDropOpen] = useState(false)
  const dropRef = useRef<HTMLDivElement | null>(null)
  const selOptRef = useRef<HTMLButtonElement | null>(null)
  const [editBoard, setEditBoard] = useState<CustomBoard | null>(null)
  const onPlayCustom = (b: CustomBoard) => onStart(registerCustomLevel(customRaw(b)))

  // the selection follows the campaign FRONTIER whenever it moves: a reset
  // (progress/levels) visibly returns the select, the highlight and the
  // preview to A1; a cleared level re-selects the next one
  useEffect(() => {
    setLevelSel(save.progress.level)
  }, [save.progress.level])
  // exiting a run re-selects the frontier too (START = KONTYNUUJ with the
  // carried score); browsing inside the menu keeps the selection
  const prevScreen = useRef<string>(screen)
  useEffect(() => {
    if (screen === 'menu' && prevScreen.current === 'game') setLevelSel(save.progress.level)
    prevScreen.current = screen
  }, [screen])

  // a screen change starts from the top of the page container (the board
  // preview is absolutely positioned against it)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    wrapRef.current?.scrollTo(0, 0)
  }, [screen])

  // dropdown: close on outside click / Escape; scroll the selected row into view
  useEffect(() => {
    if (!dropOpen) return
    // scroll the selected row INSIDE THE LIST only: scrollIntoView would also
    // scroll the .wwrap page container and shove the board preview off-screen
    const list = dropRef.current?.querySelector('.wlist') as HTMLElement | null
    const opt = selOptRef.current
    if (list && opt) list.scrollTop = opt.offsetTop + opt.offsetHeight / 2 - list.clientHeight / 2
    const onDown = (ev: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(ev.target as Node)) setDropOpen(false)
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setDropOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [dropOpen])

  // BANK LETTER + n/108, then the level's real contract in the same row:
  // available time (mm:ss) and how many deliveries it takes
  const fmt = (idx: number) => {
    const m = levelMeta(idx)
    const t = `${String(Math.floor(m.time / 60)).padStart(2, '0')}:${String(m.time % 60).padStart(2, '0')}`
    return `${gameLetterOf(idx)} ${String(idx).padStart(3, '0')}/${LEVEL_COUNT} · ${t} · ${m.orders} dostaw`
  }

  // code dropdown: close on outside click / Escape (same pattern as levels)
  useEffect(() => {
    if (!codeOpen) return
    const onDown = (ev: MouseEvent) => {
      if (codeRef.current && !codeRef.current.contains(ev.target as Node)) setCodeOpen(false)
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setCodeOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [codeOpen])

  const start = () => {
    // preview is free (any row shows its board), starting is NOT: beyond the
    // unlocked range you need a CODE or the previous levels
    if (levelSel > save.maxLevel) {
      showToast('POZIOM ZABLOKOWANY')
      return
    }
    // starting exactly AT the frontier = campaign continue (carried score);
    // anything else is a direct level start (App decides campaign scoring)
    if (levelSel === save.progress.level) onContinue()
    else onStart(levelSel)
  }

  // the wozzle-style card: menu at the TOP, board preview behind.
  // showBoard=false for the EDITOR: the preview engine re-fit itself to the
  // (much taller) editor page every render and its canvas — absolutely
  // positioned inset:0 with NO max-width — spilled past the narrow editor
  // card as full-width dirt strips ("the tape"); the editor has its own
  // draft canvas and needs no campaign preview behind it
  const card = (title: string, sub: ReactNode, close: (() => void) | null, inner: ReactNode, showBoard = true) => (
    <div className="wwrap" ref={wrapRef}>
      {showBoard && <MenuBoard key={levelSel} levelIdx1={levelSel} />}
      <div className="wcard">
        <div className="whead">
          <div>
            <div className="wtitle">{title}</div>
            <div className="wsub">{sub}</div>
          </div>
          {close && (
            <div className="wheadBtns">
              <button className="wbtn small muted" onClick={close} aria-label="Zamknij">✕</button>
            </div>
          )}
        </div>
        {inner}
      </div>
    </div>
  )

  if (screen === 'menu') {
    const trainer = save.settings.trainerTime || save.settings.trainerShowTargets
    return card('LOCO BOTS', <a className="wsubLink" href="https://loleus.github.io/" target="_blank" rel="noreferrer">PORTED BY LUKAMI (c)2026</a>, null, (
      <>
        <div className="wsel" ref={dropRef}>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={dropOpen}
            className={`wselBtn ${dropOpen ? 'open' : ''}`}
            onClick={() => setDropOpen((v) => !v)}
          >
            <span>{fmt(levelSel)}</span>
            <span aria-hidden="true">{dropOpen ? '▲' : '▼'}</span>
          </button>
          {dropOpen && (
            <div className="wlist" role="listbox" aria-label="Poziomy">
              {Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1).map((idx) => {
                const unlocked = idx <= save.maxLevel
                const sel = idx === levelSel
                return (
                  <button
                    key={idx}
                    ref={sel ? selOptRef : undefined}
                    type="button"
                    role="option"
                    aria-selected={sel}
                    disabled={!unlocked}
                    className={`wopt ${sel ? 'sel' : ''} ${unlocked ? '' : 'lock'}`}
                    onClick={() => {
                      setLevelSel(idx)
                      setDropOpen(false)
                    }}
                  >
                    <span>{fmt(idx)}</span>
                    {!unlocked && <span>LOCKED</span>}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="wbar">
          <button
            className={`wbtn ${save.settings.musicOn ? 'on-cyan' : 'muted'}`}
            style={{ flex: 1 }}
            onClick={() => setSettings({ musicOn: !save.settings.musicOn })}
          >
            MUZYKA {save.settings.musicOn ? 'ON' : 'OFF'}
          </button>
          <div className="wsep" />
          <button
            className={`wbtn ${save.settings.sfxOn ? 'on-green' : 'muted'}`}
            style={{ flex: 1.35 }}
            onClick={() => setSettings({ sfxOn: !save.settings.sfxOn })}
          >
            EFEKTY {save.settings.sfxOn ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="wgrid3">
          <button className="wbtn" onClick={() => setScreen('settings')}>USTAWIENIA</button>
          <button className="wbtn" onClick={() => setScreen('help')}>INSTRUKCJA</button>
          <button className="wbtn" onClick={() => setScreen('scores')}>WYNIKI</button>
        </div>

        {trainer && (
          <div className="wbanner">
            TRAINER: {[save.settings.trainerTime ? 'INF CZAS' : '', save.settings.trainerShowTargets ? 'CEL' : ''].filter(Boolean).join(' + ')}
          </div>
        )}

        <button className="wbtn big" onClick={start}>
          {levelSel === save.progress.level && save.progress.score > 0 ? 'KONTYNUUJ' : 'START'} — {gameLetterOf(levelSel)} {String(levelSel).padStart(3, '0')}/{LEVEL_COUNT}
        </button>

        <div className="wnote" style={{ textAlign: 'center' }}>
          Postęp: poziom {save.progress.level}, wynik {save.progress.score}
        </div>
      </>
    ))
  }

  if (screen === 'settings') {
    const t = (key: keyof Settings, label: string) => (
      <button className={`wbtn ${save.settings[key] ? 'on-green' : 'muted'}`} onClick={() => setSettings({ [key]: !save.settings[key] })}>
        {label} {save.settings[key] ? 'ON' : 'OFF'}
      </button>
    )
    return card('USTAWIENIA', 'DŹWIĘK · TRAINER · KOD · PLANY', onCloseSettings, (
      <>
        <div className="wgrid2">
          {t('musicOn', 'MUZYKA')}
          {t('sfxOn', 'EFEKTY')}
        </div>
        <div className="wgrid2">
          {t('trainerTime', 'INF CZAS')}
          {t('trainerShowTargets', 'CEL ROBOTA')}
        </div>
        <div className="wgrid2">
          {t('showFps', 'FPS')}
          {t('showDpad', 'DPAD')}
        </div>
        <div className="wh2">HASŁO</div>
        <div className="wsel" ref={codeRef}>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={codeOpen}
            className={`wselBtn ${codeOpen ? 'open' : ''}`}
            onClick={() => setCodeOpen((v) => !v)}
          >
            <span>KOD — WYBIERZ GRĘ</span>
            <span aria-hidden="true">{codeOpen ? '▲' : '▼'}</span>
          </button>
          {codeOpen && (
            <div className="wlist" role="listbox" aria-label="Kody">
              {PASSWORDS.map((pw, i) => (
                <button
                  key={pw}
                  type="button"
                  role="option"
                  aria-selected={false}
                  className="wopt"
                  onClick={() => { setCodeOpen(false); onStart(gameStartLevel(i + 1)) }}
                >
                  <span>GRA {String.fromCharCode(65 + i + 1)} — {pw}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="wh2">EDYTOR PLANÓW</div>
        <button className="wbtn" onClick={() => { setEditBoard(null); setScreen('editor') }}>OTWÓRZ EDYTOR</button>
        {save.customBoards.map((b) => (
          <div key={b.name} className="wrow">
            <span className="wnote" style={{ flex: 1 }}>{b.name.slice(2)}</span>
            <button className="wbtn small on-green" onClick={() => onPlayCustom(b)}>GRAJ</button>
            <button className="wbtn small" onClick={() => { setEditBoard(b); setScreen('editor') }}>EDYTUJ</button>
            <button className="wbtn small muted" onClick={() => onDeleteBoard(b.name)}>KASUJ</button>
          </div>
        ))}
        <div className="wgrid2">
          <button className="wbtn" onClick={onUnlockAll}>ODBLOKUJ WSZYSTKIE</button>
          <button className="wbtn" onClick={onResetProgress}>RESET PROGRESU</button>
        </div>
        <button
          className={`wbtn ${confirmLevels ? 'on-cyan' : 'muted'}`}
          onClick={() => {
            if (confirmLevels) {
              setConfirmLevels(false)
              onResetLevels()
            } else {
              setConfirmLevels(true)
              window.setTimeout(() => setConfirmLevels(false), 3500)
            }
          }}
        >
          {confirmLevels ? 'NA PEWNO? KLIKNIJ ZNOWU' : 'RESET LEVELI — DO PIERWSZEGO'}
        </button>
      </>
    ))
  }

  if (screen === 'help') {
    return card('INSTRUKCJA', 'RESZTA PRZYCHODZI W GRZE', () => setScreen('menu'), (
      <>
        <ul className="whelp">
          <li>Robot wjeżdża sam — doprowadź go do stacji z <b>jego literą</b>.</li>
          <li>Zwrotnica (3 odnogi): klik cykluje. Zamknięta odnoga = przerwa w szynach.</li>
          <li>Skrzyżowanie (4 odnogi): robot sam jedzie w stronę swojego celu.</li>
          <li>Zderzenie czołowe lub konflikt na zwrotnicy: −50 i odpadają oba roboty.</li>
          <li>Dostarcz wymagane roboty, zanim CZAS się skończy.</li>
        </ul>
      </>
    ))
  }

  if (screen === 'scores') {
    return card('WYNIKI', 'TOP 10 · RANKING POZIOMÓW', () => setScreen('menu'), (
      <>
        {save.scores.length === 0 ? (
          <p className="wnote">Brak wyników.</p>
        ) : (
          <table className="wtable">
            <thead><tr><th>#</th><th>WYNIK</th><th>KTO</th><th>POZIOM</th></tr></thead>
            <tbody>
              {save.scores.map((s, i) => (
                <tr key={i}><td>{i + 1}</td><td>{s.score}</td><td>{s.name}</td><td>{gameLetterOf(s.level)} {String(s.level).padStart(3, '0')}/{LEVEL_COUNT}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </>
    ))
  }

  if (screen === 'editor') {
    return card('EDYTOR PLANÓW', 'UKŁADAJ · ZAPISZ · GRAJ', () => setScreen('settings'), (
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
    ), false)
  }

  return null
}

import { useEffect, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react'
import { renderFrame, gfxUrl } from '../game/render'
import { Engine, type EngineEvents } from '../game/engine'
import { LEVEL_COUNT, PASSWORDS, gameStartLevel, gameLetterOf, levelMeta, levelName, CELL, registerCustomLevel, buildGraph, type LevelGraph } from '../game/level'
import { loadEditorDraft, saveEditorDraft, clearEditorDraft } from '../game/storage'
import type { SaveData, Settings, CustomBoard } from '../game/storage'
import { customRaw, connsFromEdges, edgesFromConns, validateDraft, EDITOR_W, EDITOR_H, EDITOR_PIECES, PIECE_ERASE, EDITOR_MAX_STATIONS, iconEdges } from '../game/customBoard'
import { BUILD_ID } from '../game/build'

type Screen = 'menu' | 'scores' | 'settings' | 'help' | 'editor' | 'game'

// persisted palette position — the DRAGGED palette comes back exactly where
// the player parked it (localStorage, survives reloads)
function loadPalPos(): { x: number; y: number } | null {
  try {
    const j = JSON.parse(localStorage.getItem('locobots-pal-pos') || 'null') as { x?: number; y?: number } | null
    if (j && typeof j.x === 'number' && typeof j.y === 'number') return { x: j.x, y: j.y }
  } catch {
    /* ignore */
  }
  return null
}

interface Props {
  screen: Screen
  setScreen: (s: Screen) => void
  save: SaveData
  setSettings: (s: Partial<Settings>) => void
  onPlayerName: (n: string) => void
  onStart: (level: number) => void
  onContinue: () => void
  onResetProgress: () => void
  onResetLevels: () => void
  onCloseSettings: () => void
  onUnlockAll: () => void
  onSaveBoard: (b: CustomBoard) => void
  onDeleteBoard: (name: string) => void
  onImportBoards: (bs: CustomBoard[]) => void
  showToast: (msg: string) => void
}

const NOOP_EVENTS: EngineEvents = { onDeliver: () => {}, onCrash: () => {}, onLevelClear: () => {}, onGameOver: () => {}, onTick: () => {} }

// palette icons = the PHYSICAL tile FILES (gfx/tiles/tile-*.png, rendered by
// tools/export_assets.ts with the game's own bake code) — plain <img> tags,
// exactly the art the board shows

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
      <canvas ref={ref} className="menuBoard" />
    </>
  )
}

/** PLAN EDITOR: drag between adjacent tiles to carve track (the REVOLVE
 *  generator model: a connection opens on BOTH tiles), place stations A-D,
 *  then PLAY the board. The preview runs the REAL renderer with a
 *  never-stepped fake engine, so the tiles look exactly like in the game. */
function BoardEditor({ initial, onPlay, onSave, onExit, showToast, boards, onPlayCustom, onDeleteBoard, onImportBoards, onResetLevels }: {
  initial: CustomBoard | null
  onPlay: (idx: number) => void
  onSave: (b: CustomBoard) => void
  onExit: () => void
  showToast: (m: string) => void
  boards: CustomBoard[]
  onPlayCustom: (b: CustomBoard) => void
  onDeleteBoard: (nm: string) => void
  onImportBoards: (bs: CustomBoard[]) => void
  onResetLevels: () => void
}) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  // the editor is a WORKBENCH that never forgets: explicit EDYTUJ loads that
  // plan; otherwise the last draft (auto-persisted on every change) comes
  // back — even after playing, navigating or a full page reload
  const [conns, setConns] = useState<number[][]>(() => {
    const src = initial ?? loadEditorDraft()
    return src ? connsFromEdges(src.edges) : Array.from({ length: EDITOR_H }, () => Array(EDITOR_W).fill(0))
  })
  const [stations, setStations] = useState<[number, number][]>(() => [...(initial ?? loadEditorDraft())?.stations ?? []])
  const [piece, setPiece] = useState<string>('ns')
  // ORIGINAL mechanic (machine.js): a pick ARMS one placement; the placement
  // consumes it (selected=null) and the palette comes back — no free copying
  const [armed, setArmed] = useState(false)
  // the palette is an OVERLAY on the board (like the original editor):
  // visible while idle, HIDDEN while actively painting, back on release
  const [palOpen, setPalOpen] = useState(true)
  const [name, setName] = useState(initial ? initial.name.slice(2) : (loadEditorDraft()?.name ?? 'PLAN 1'))
  const [version, setVersion] = useState(0)

  const edges = edgesFromConns(conns, stations)
  const error = validateDraft(edges, stations)

  // AUTO-PERSIST the draft on every change: the workbench state survives
  // playing, navigation and reloads — the user never loses an unfinished plan
  useEffect(() => {
    saveEditorDraft({ name, edges, stations })
  }, [name, edges, stations])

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
    // GAME-SCREEN SIZE (the same sizing rule the game uses): the board spans
    // the available height, clamped only by width — NO artificial small cap
    // (the old 300px limit shrank the editor every layout change)
    // the ORIGINAL fitViewport (init.js): the scene fills the viewport —
    // the editor board is EXACTLY the game view, full screen height
    const availW = Math.max(200, window.innerWidth)
    const availH = Math.max(200, window.innerHeight)
    const scale = Math.min(availW / graph.widthPx, availH / graph.heightPx)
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
        // the red letter ONLY for broken stations — a connected station
        // already carries its letter on the game chip (no duplicate)
        ctx.fillStyle = '#ff6363'
        ctx.font = 'bold 10px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(letters[li] ?? '?', (tx + 0.5) * CELL, (ty + 0.5) * CELL + 3.5)
      }
    })
    // the draft follows the window like the game board does
    const onResize = () => setVersion((v) => v + 1)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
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
    // GRAJ = AUTO-ZAPIS: the plan lands in the saved list BEFORE the run —
    // exiting the game can never "lose" the level; it is always re-editable
    onSave({ name: boardName(), edges, stations })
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
    clearEditorDraft()
  }

  // ===== plan library + JSON transfer + originals — ALL inside the editor =====
  const exportJson = () => {
    const data = JSON.stringify({ v: 1, boards }, null, 2)
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'locobots-plany.json'
    a.click()
    URL.revokeObjectURL(url)
    showToast(`Wyeksportowano ${boards.length} plan(ów) do JSON.`)
  }
  const importJson = (file: File) => {
    const rd = new FileReader()
    rd.onload = () => {
      try {
        const j = JSON.parse(String(rd.result)) as { boards?: unknown } | unknown[]
        const list = Array.isArray(j) ? j : Array.isArray(j.boards) ? j.boards : null
        if (!list) throw new Error('no boards')
        const valid: CustomBoard[] = []
        for (const it of list as unknown[]) {
          const b = it as { name?: unknown; edges?: unknown; stations?: unknown }
          if (typeof b.name !== 'string' || !b.name.startsWith('U:')) continue
          if (!Array.isArray(b.edges) || !Array.isArray(b.stations)) continue
          valid.push({ name: b.name, edges: b.edges as number[][], stations: b.stations as [number, number][] })
        }
        if (!valid.length) throw new Error('empty')
        onImportBoards(valid)
        showToast(`Zaimportowano ${valid.length} plan(ów).`)
      } catch {
        showToast('Błędny plik JSON — planów nie zmieniono.')
      }
    }
    rd.readAsText(file)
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
        className={`pbtn ${piece === id && armed ? 'on' : ''}`}
        title={p.label}
        aria-label={p.label}
        onClick={() => {
          setPiece(id)
          setArmed(true) // one placement armed (machine.js createTile flow)
          setPalOpen(false) // revolve place(): pick → the palette steps aside
        }}
      >
        <img src={gfxUrl(`gfx/tiles/${PIECE_IMG[id]}.png`)} alt={p.label} draggable={false} />
      </button>
    )
  }

  // piece id -> BAKED ICON FILE (real tile art composited over the game
  // ground, tools/export_assets.ts) — the palette shows EXACTLY how the
  // piece looks on the board, like the original editor's object tiles
  const PIECE_IMG: Record<string, string> = {
    ns: 'tile-i-ns',
    ew: 'tile-i-ew',
    ne: 'tile-i-ne',
    nw: 'tile-i-wn',
    se: 'tile-i-es',
    sw: 'tile-i-sw',
    't-nes': 'tile-i-t-nes',
    't-new': 'tile-i-t-new',
    't-nsw': 'tile-i-t-nsw',
    't-esw': 'tile-i-t-esw',
    cross: 'tile-i-cross',
    'st-n': 'tile-i-st-n',
    'st-e': 'tile-i-st-e',
    'st-s': 'tile-i-st-s',
    'st-w': 'tile-i-st-w',
  }
  // ===== draggable palette window: the player decides where it shows =====
  const palRef = useRef<HTMLDivElement | null>(null)
  const [palPos, setPalPos] = useState<{ x: number; y: number } | null>(() => loadPalPos())
  const palDrag = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null)
  const onPalDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const el = palRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    palDrag.current = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPalMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = palDrag.current
    const el = palRef.current
    if (!d || !el) return
    // keep the window fully inside the viewport while dragging
    const x = Math.min(Math.max(4, d.ox + e.clientX - d.sx), Math.max(4, window.innerWidth - el.offsetWidth - 4))
    const y = Math.min(Math.max(4, d.oy + e.clientY - d.sy), Math.max(4, window.innerHeight - el.offsetHeight - 4))
    setPalPos({ x, y })
  }
  const onPalUp = () => {
    palDrag.current = null
  }
  // apply + persist the palette position; cleared values fall back to the
  // CSS default spot; clamp again on mount (viewport may have shrunk)
  useEffect(() => {
    const el = palRef.current
    if (!el) return
    let pos = palPos
    if (pos) {
      const x = Math.min(Math.max(4, pos.x), Math.max(4, window.innerWidth - el.offsetWidth - 4))
      const y = Math.min(Math.max(4, pos.y), Math.max(4, window.innerHeight - el.offsetHeight - 4))
      if (x !== pos.x || y !== pos.y) {
        pos = { x, y }
        setPalPos(pos)
      }
      el.style.left = `${Math.round(pos.x)}px`
      el.style.top = `${Math.round(pos.y)}px`
      el.style.right = 'auto'
      el.style.bottom = 'auto'
      try {
        localStorage.setItem('locobots-pal-pos', JSON.stringify(pos))
      } catch {
        /* ignore */
      }
    } else {
      el.style.left = ''
      el.style.top = ''
      el.style.right = ''
      el.style.bottom = ''
      try {
        localStorage.removeItem('locobots-pal-pos')
      } catch {
        /* ignore */
      }
    }
  }, [palPos, palOpen])

  return (
    // the ORIGINAL editor screen: the scene IS the screen (fitViewport),
    // the palette panel floats on the side edge — nothing else
    <div className="edScreen">
      <div className="edStage">
        <canvas
          ref={ref}
          className="edCanvas"
            onPointerDown={(e) => {
              // machine.js: ONLY an armed selection places a tile; ONE
              // placement consumes it and the palette comes back
              if (!armed) return
              const t = tileFromEvent(e)
              if (!t) return
              if (piece === PIECE_ERASE) eraseTile(t)
              else stamp(t)
              setArmed(false) // selected = null
              setPalOpen(true) // showEdit()
            }}
          />
          {palOpen ? (
            <div className="edPal" ref={palRef}>
              {/* drag grip: the player parks the palette wherever they want */}
              <div
                className="edPalHead"
                title="Przeciągnij — paleta zostaje tam, gdzie ją postawisz"
                onPointerDown={onPalDown}
                onPointerMove={onPalMove}
                onPointerUp={onPalUp}
                onPointerCancel={onPalUp}
              >
                <span className="edPalGrip">⋮⋮</span>
                <span className="edPalTitle">PALETA</span>
              </div>
              {groups.flatMap((g) => g.ids).map((id) => palBtn(id))}
              <button
                className={`pbtn ${piece === PIECE_ERASE && armed ? 'on' : ''}`}
                title="GUMKA — wymaż kafel (też prawy przycisk myszy)"
                aria-label="Gumka"
                onClick={() => {
                  setPiece(PIECE_ERASE)
                  setArmed(true)
                  setPalOpen(false)
                }}
              >
                <span className="pbtnErase">✕</span>
              </button>
            </div>
          ) : (
            // the "empty slot" where the palette sat — press it to bring the
            // palette back (nothing auto-reopens while painting)
            <button className="edSlot" onClick={() => setPalOpen(true)} title="POKAŻ paletę kafli" aria-label="Pokaż paletę kafli" />
          )}
      </div>
      {/* the ops are SEPARATE from the palette: own bar, bottom-left */}
      <div className="edOps">
        <input className="winput edOpsName" value={name} maxLength={12} onChange={(e) => setName(e.target.value)} aria-label="Nazwa planu" />
        <button className="wbtn" onClick={save}>ZAPISZ</button>
        <button className="wbtn on-green" onClick={play}>GRAJ</button>
        <button className="wbtn small muted" onClick={clear}>WYCZYŚĆ</button>
        {error && <p className="wnote edOpsErr">{error}</p>}
        {/* plan library + JSON transfer + originals — ALL inside this window */}
        {boards.length > 0 && (
          <div className="edPlans">
            {boards.map((b) => (
              <div key={b.name} className="planItem">
                <span className="planName">{b.name.slice(2)}</span>
                <div className="planBtns">
                  <button className="wbtn small on-green" onClick={() => onPlayCustom(b)}>GRAJ</button>
                  <button
                    className="wbtn small"
                    onClick={() => {
                      // load the plan INTO the workbench (edit + re-save)
                      setConns(connsFromEdges(b.edges))
                      setStations([...b.stations])
                      setName(b.name.slice(2))
                      setVersion((v) => v + 1)
                      showToast(`${b.name.slice(2)} wczytany do edycji.`)
                    }}
                  >
                    EDYTUJ
                  </button>
                  <button className="wbtn small muted" onClick={() => onDeleteBoard(b.name)}>KASUJ</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <button className="wbtn small" onClick={exportJson}>EKSPORT JSON</button>
        <button className="wbtn small" onClick={() => fileRef.current?.click()}>IMPORT JSON</button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hiddenFile"
          aria-hidden="true"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) importJson(f)
            e.target.value = ''
          }}
        />
        <button
          className="wbtn small"
          onClick={() => {
            if (window.confirm('Przywrócić wszystkie ORYGINALNE poziomy? (Progres od A1)')) {
              onResetLevels()
              showToast('Poziomy oryginalne przywrócone — kampania od A1.')
            }
          }}
        >
          PRZYWRÓĆ ORYGINALNE
        </button>
      </div>
      <button className="wbtn small edExit" onClick={onExit}>MENU</button>
    </div>
  )
}

export function Menus({ screen, setScreen, save, setSettings, onPlayerName, onStart, onContinue, onResetProgress, onResetLevels, onUnlockAll, onSaveBoard, onDeleteBoard, onImportBoards, showToast, onCloseSettings }: Props) {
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
  const card = (title: string, sub: ReactNode, close: (() => void) | null, inner: ReactNode, showBoard = true, centerHead = false, logoOut = false) => (
    <div className={`wwrap ${logoOut ? 'wwrapLogo' : ''}`} ref={wrapRef}>
      {showBoard && <MenuBoard key={levelSel} levelIdx1={levelSel} />}
      {logoOut && (
        // wozzle: the logo lives OUTSIDE the card, on the page above it —
        // it never clips and is separated by whitespace, not by a line
        <div className="logoOut">
          <div className="wlogo">{title}</div>
          {sub ? <div className="wsub">{sub}</div> : null}
        </div>
      )}
      <div className="wcard">
        {!logoOut && (
          <div className={`whead ${centerHead ? 'wheadCenter' : ''}`}>
            <div>
              <div className={`wtitle ${centerHead ? 'wlogo' : ''}`}>{title}</div>
              {sub ? <div className="wsub">{sub}</div> : null}
            </div>
            {close && (
              <div className="wheadBtns">
                <button className="wbtn small muted" onClick={close} aria-label="Zamknij">✕</button>
              </div>
            )}
          </div>
        )}
        {inner}
      </div>
    </div>
  )

  if (screen === 'menu') {
    const trainer = save.settings.trainerTime || save.settings.trainerShowTargets
    return card('LOCOBOTS', <a className="wsubLink" href="https://loleus.github.io/" target="_blank" rel="noreferrer">PORTED BY LUKAMI (c)2026</a>, null, (
      <>
        <div className="menuTopRow">
          <input
            id="nickInput"
            className="winput nickInput"
            value={save.playerName}
            maxLength={12}
            placeholder="Player"
            aria-label="Nick gracza"
            onChange={(e) => onPlayerName(e.target.value)}
          />
          <div className="wsel menuSel" ref={dropRef}>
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
                    {!unlocked && <span aria-hidden="true">🔒</span>}
                  </button>
                )
              })}
            </div>
          )}
          </div>
        </div>

        <div className="wbar">
          <button
            className={`wbtn ${save.settings.musicOn ? 'on-cyan' : 'muted'} menuMusic`}
            onClick={() => setSettings({ musicOn: !save.settings.musicOn })}
          >
            MUZYKA {save.settings.musicOn ? 'ON' : 'OFF'}
          </button>
          <div className="wsep" />
          <button
            className={`wbtn ${save.settings.sfxOn ? 'on-green' : 'muted'} menuSfx`}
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

        <div className="wnote wnoteCenter">
          Postęp: poziom {save.progress.level}, wynik {save.progress.score}
        </div>
      </>
    ), true, false, true)
  }

  if (screen === 'settings') {
    const t = (key: keyof Settings, label: string) => (
      <button className={`wbtn ${save.settings[key] ? 'on-green' : 'muted'}`} onClick={() => setSettings({ [key]: !save.settings[key] })}>
        {label} {save.settings[key] ? 'ON' : 'OFF'}
      </button>
    )
    return card('USTAWIENIA', null, onCloseSettings, (
      <>
        {/* sound controls GROUPED in a titled container (wozzle pattern) */}
        <div className="wgroup">
          <div className="wgroupTitle">DŹWIĘK</div>
          <div className="wgrid2">
            {t('musicOn', 'MUZYKA')}
            {t('sfxOn', 'EFEKTY')}
          </div>
        </div>
        <div className="wgrid2">
          {t('trainerTime', 'INF CZAS')}
          {t('trainerShowTargets', 'CEL ROBOTA')}
        </div>
        <div className="wgrid2">
          {t('showFps', 'FPS')}
          {t('showDpad', 'DPAD')}
        </div>
        <div className="wsel menuSel codeSel" ref={codeRef}>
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
        <button className="wbtn" onClick={() => { setEditBoard(null); setScreen('editor') }}>EDYTOR POZIOMÓW</button>
        {/* the plan library lives ONLY in the editor — no duplicate here */}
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
          {confirmLevels ? 'NA PEWNO? KLIKNIJ ZNOWU' : 'RESET LEVELI'}
        </button>
        <div className="buildStamp">BUILD {BUILD_ID}</div>
      </>
    ))
  }

  if (screen === 'help') {
    return card('INSTRUKCJA', null, () => setScreen('menu'), (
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
    return card('WYNIKI', null, () => setScreen('menu'), (
      <>
        <div className="scoreboard">
          {Array.from({ length: 10 }, (_, i) => {
            const e = save.scores[i]
            return (
              <div key={i} className={`scoreboard-row ${e ? '' : 'empty'}`}>
                <span className="rank">{i + 1}.</span>
                <span className="name">{e ? e.name : '---'}</span>
                <span className="value">{e ? e.score : 0}</span>
                <span className="lvl">{e ? `${gameLetterOf(e.level)} ${String(e.level).padStart(3, '0')}/${LEVEL_COUNT}` : '\u00A0'}</span>
              </div>
            )
          })}
        </div>
      </>
    ))
  }

  if (screen === 'editor') {
    return (
      <BoardEditor
        key={editBoard?.name ?? 'draft'}
        initial={editBoard}
        onPlay={(idx) => onStart(idx)}
        onSave={(b) => {
          onSaveBoard(b)
          showToast('Plan zapisany.')
        }}
        onExit={() => setScreen('menu')}
        showToast={showToast}
        boards={save.customBoards}
        onPlayCustom={(b) => {
          setEditBoard(b)
          onPlayCustom(b)
        }}
        onDeleteBoard={onDeleteBoard}
        onImportBoards={(bs) => {
          for (const b of bs) onSaveBoard(b)
        }}
        onResetLevels={onResetLevels}
      />
    )
  }

  return null
}

/** THE LEVEL EDITOR (moved verbatim from Menus.tsx): the self-contained
 *  workbench - draft auto-persisted, GRAJ = auto-save, plan library +
 *  EKSPORT/IMPORT JSON + PRZYWROC ORYGINALNE, draggable palette. */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { renderFrame, gfxUrl } from '../../game/render'
import { Engine, type EngineEvents } from '../../game/engine'
import { CELL, registerCustomLevel, buildGraph, type LevelGraph } from '../../game/level'
import { loadEditorDraft, saveEditorDraft, clearEditorDraft } from '../../game/storage'
import { DEFAULT_CUSTOM_PARAMS, type CustomBoard, type CustomBoardParams, type C64BankStore } from '../../game/storage'
import { C64_BANK_LETTERS, isC64BankStore, normalizeC64BankStore } from '../../game/c64Banks'
import { customRaw, connsFromEdges, edgesFromConns, validateDraft, EDITOR_W, EDITOR_H, EDITOR_PIECES, PIECE_ERASE, EDITOR_MAX_STATIONS, iconEdges } from '../../game/customBoard'

function loadPalPos(): { x: number; y: number } | null {
  try {
    const j = JSON.parse(localStorage.getItem('locobots-pal-pos') || 'null') as { x?: number; y?: number } | null
    if (j && typeof j.x === 'number' && typeof j.y === 'number') return { x: j.x, y: j.y }
  } catch {
    /* ignore */
  }
  return null
}

const NOOP_EVENTS: EngineEvents = { onDeliver: () => {}, onCrash: () => {}, onLevelClear: () => {}, onGameOver: () => {}, onTick: () => {} }

// palette icons = the PHYSICAL tile FILES (gfx/tiles/tile-*.png, rendered by
// tools/export_assets.ts with the game's own bake code) — plain <img> tags,
// exactly the art the board shows

/** PLAN EDITOR: drag between adjacent tiles to carve track (the REVOLVE
 *  generator model: a connection opens on BOTH tiles), place stations A-D,
 *  then PLAY the board. The preview runs the REAL renderer with a
 *  never-stepped fake engine, so the tiles look exactly like in the game. */
export function BoardEditor({ initial, onPlay, onSave, onExit, showToast, boards, c64Banks, onPlayCustom, onDeleteBoard, onImportBoards, onImportBanks, onResetLevels }: {
  initial: CustomBoard | null
  onPlay: (idx: number) => void
  onSave: (b: CustomBoard) => void
  onExit: () => void
  showToast: (m: string) => void
  boards: CustomBoard[]
  c64Banks: C64BankStore
  onPlayCustom: (b: CustomBoard) => void
  onDeleteBoard: (nm: string) => void
  onImportBoards: (bs: CustomBoard[]) => void
  onImportBanks: (banks: C64BankStore) => void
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
  const [params, setParams] = useState<CustomBoardParams>(() => ({ ...DEFAULT_CUSTOM_PARAMS, ...(initial ?? loadEditorDraft())?.params }))
  const [paramsOpen, setParamsOpen] = useState(false)
  const [version, setVersion] = useState(0)
  const [confirmResetLevels, setConfirmResetLevels] = useState(false)
  useEffect(() => {
    if (!confirmResetLevels) return
    const timer = window.setTimeout(() => setConfirmResetLevels(false), 3500)
    return () => window.clearTimeout(timer)
  }, [confirmResetLevels])

  const edges = edgesFromConns(conns, stations)
  const error = validateDraft(edges, stations)

  // AUTO-PERSIST the draft on every change: the workbench state survives
  // playing, navigation and reloads — the user never loses an unfinished plan
  useEffect(() => {
    saveEditorDraft({ name, edges, stations, params })
  }, [name, edges, stations, params])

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
    // editor overlay: crisp dark tile edges, station letters, broken-station
    // rings. This grid belongs ONLY to the editor; the real game keeps the
    // seamless ground. Snap to device pixels so the lines stay sharp at any
    // viewport scale without resizing or padding the canvas.
    const ctx = canvas.getContext('2d')!
    const deviceScale = ctx.getTransform().a || 1
    const snap = (v: number) => Math.round(v * deviceScale) / deviceScale
    ctx.lineWidth = 2 / deviceScale
    ctx.strokeStyle = 'rgba(18, 7, 2, 0.72)'
    for (let x = 0; x <= EDITOR_W; x++) {
      const gx = snap(x * CELL)
      ctx.beginPath()
      ctx.moveTo(gx, 0)
      ctx.lineTo(gx, snap(EDITOR_H * CELL))
      ctx.stroke()
    }
    for (let y = 0; y <= EDITOR_H; y++) {
      const gy = snap(y * CELL)
      ctx.beginPath()
      ctx.moveTo(0, gy)
      ctx.lineTo(snap(EDITOR_W * CELL), gy)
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
    onSave({ name: boardName(), edges, stations, params })
    onPlay(registerCustomLevel(customRaw({ name: boardName(), edges, stations }), params))
  }

  const save = () => {
    if (error) {
      showToast(error)
      return
    }
    onSave({ name: boardName(), edges, stations, params })
  }

  const clear = () => {
    setConns(Array.from({ length: EDITOR_H }, () => Array(EDITOR_W).fill(0)))
    setStations([])
    setVersion((v) => v + 1)
    clearEditorDraft()
  }

  // ===== plan library + JSON transfer + originals — ALL inside the editor =====
  const exportJson = () => {
    const data = JSON.stringify({ v: 2, boards, banks: Object.fromEntries(C64_BANK_LETTERS.map((letter) => [letter, c64Banks[letter]])) }, null, 2)
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'locobots-plany.json'
    a.click()
    URL.revokeObjectURL(url)
    const bankCount = C64_BANK_LETTERS.filter((letter) => c64Banks[letter] !== null).length
    showToast(`JSON: ${boards.length} plan(ów), banki M–X (${bankCount} zapisanych).`)
  }
  const importJson = (file: File) => {
    const rd = new FileReader()
    rd.onload = () => {
      try {
        const parsed = JSON.parse(String(rd.result)) as unknown
        const root = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? parsed as { boards?: unknown; banks?: unknown }
          : null
        const list = Array.isArray(parsed) ? parsed : Array.isArray(root?.boards) ? root.boards : null
        const hasBanks = !!root && Object.prototype.hasOwnProperty.call(root, 'banks')
        if (hasBanks && !isC64BankStore(root!.banks)) throw new Error('invalid banks')
        if (!list && !hasBanks) throw new Error('no content')
        const valid: CustomBoard[] = []
        for (const it of list ?? []) {
          const b = it as { name?: unknown; edges?: unknown; stations?: unknown; params?: unknown }
          if (typeof b.name !== 'string' || !b.name.startsWith('U:')) continue
          if (!Array.isArray(b.edges) || !Array.isArray(b.stations)) continue
          const imported = { name: b.name, edges: b.edges as number[][], stations: b.stations as [number, number][] }
          valid.push({ ...imported, params: b.params && typeof b.params === 'object' ? { ...DEFAULT_CUSTOM_PARAMS, ...(b.params as Partial<CustomBoardParams>) } : undefined })
        }
        if (list && !valid.length && !hasBanks) throw new Error('empty')
        if (valid.length) onImportBoards(valid)
        if (hasBanks) onImportBanks(normalizeC64BankStore(root!.banks))
        const bankCount = hasBanks ? C64_BANK_LETTERS.filter((letter) => (root!.banks as C64BankStore)[letter] !== null).length : null
        const summary = [valid.length ? `${valid.length} plan(ów)` : '', bankCount !== null ? `banki M–X (${bankCount} zapisanych)` : ''].filter(Boolean).join(', ')
        showToast(`Zaimportowano: ${summary}.`)
      } catch {
        showToast('Błędny plik JSON — plany i banki niezmienione.')
      }
    }
    rd.readAsText(file)
  }

  // PALETTE: the original's piece list — groups + the eraser
  const groups: { title: string; ids: string[] }[] = [
    { title: 'TOR', ids: ['ns', 'ew'] },
    { title: 'ŁUKI', ids: ['ne', 'nw', 'se', 'sw'] },
    { title: 'ZWROTNICE', ids: ['t-nes', 't-new', 't-nsw', 't-esw'] },
    { title: 'ZWROTNICA CZTEROKIERUNKOWA', ids: ['cross'] },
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
        <button className={`wbtn ${paramsOpen ? 'on-green' : ''}`} aria-expanded={paramsOpen} onClick={() => setParamsOpen((open) => !open)}>PARAMETRY PLANSZY</button>
        {paramsOpen && (
          <section className="edParams" aria-label="Parametry planszy">
            <label>DOSTAWY<input type="number" min={1} max={99} value={params.orders} onChange={(e) => setParams((p) => ({ ...p, orders: Number(e.target.value) }))} /></label>
            <label>CZAS / DOSTAWĘ (s)<input type="number" min={1} max={999} value={params.timePerOrder} onChange={(e) => setParams((p) => ({ ...p, timePerOrder: Number(e.target.value) }))} /></label>
            <label>DOZWOLONE KOLIZJE<input type="number" min={0} max={99} value={params.crashes} onChange={(e) => setParams((p) => ({ ...p, crashes: Number(e.target.value) }))} /></label>
            <label>MAKS. POCIĄGÓW<input type="number" min={1} max={12} value={params.maxRobots} onChange={(e) => setParams((p) => ({ ...p, maxRobots: Number(e.target.value) }))} /></label>
            <label>GĘSTOŚĆ RUCHU<select value={params.density} onChange={(e) => setParams((p) => ({ ...p, density: e.target.value as CustomBoardParams['density'] }))}><option value="low">NISKA</option><option value="medium">ŚREDNIA</option><option value="high">WYSOKA</option></select></label>
            <label>PRĘDKOŚĆ<select value={params.speed} onChange={(e) => setParams((p) => ({ ...p, speed: e.target.value as CustomBoardParams['speed'] }))}><option value="slow">NISKA</option><option value="normal">NORMALNA</option><option value="fast">BARDZO WYSOKA</option></select></label>
            <label className="edParamsCheck"><input type="checkbox" checked={params.destInfo} onChange={(e) => setParams((p) => ({ ...p, destInfo: e.target.checked }))} /> INFORMACJA O CELU</label>
          </section>
        )}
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
                      setParams({ ...DEFAULT_CUSTOM_PARAMS, ...b.params })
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
          className={`wbtn small ${confirmResetLevels ? 'on-cyan' : ''}`}
          onClick={() => {
            if (confirmResetLevels) {
              setConfirmResetLevels(false)
              onResetLevels()
              showToast('Dodatkowe odblokowania zresetowane — postęp gracza zostaje.')
            } else setConfirmResetLevels(true)
          }}
        >
          {confirmResetLevels ? 'NA PEWNO? KLIKNIJ ZNOWU' : 'PRZYWRÓĆ ORYGINALNE'}
        </button>
      </div>
      {/* Original title artwork returns to the main menu. */}
      <button type="button" className="logoChip gtLogo edLogo" onClick={onExit} title="MENU" aria-label="Menu"><img className="brandChipImage" src={gfxUrl('gfx/c64/menu-title-logo.png')} alt="LOCOMOTION" /></button>
    </div>
  )
}

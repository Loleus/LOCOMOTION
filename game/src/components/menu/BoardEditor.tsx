/** THE LEVEL EDITOR (moved verbatim from Menus.tsx): the self-contained
 *  workbench - draft auto-persisted, GRAJ = auto-save, plan library +
 *  EKSPORT/IMPORT JSON + PRZYWROC ORYGINALNE, draggable palette. */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { renderFrame, gfxUrl, ensureTileset, TILE_K, drawJunctionPair, drawStationDepots, drawStationPlatforms } from '../../game/render'
import { renderC64Crt, type CrtShaderParams } from '../../game/render/crtShader'
import { Engine, type EngineEvents } from '../../game/engine'
import { CELL, registerCustomLevel, buildGraph, type LevelGraph } from '../../game/level'
import { loadEditorDraft, saveEditorDraft, clearEditorDraft } from '../../game/storage'
import { DEFAULT_CUSTOM_PARAMS, type CustomBoard, type CustomBoardParams } from '../../game/storage'
import { translate, type Language } from '../../game/i18n'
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

const GAME_TILE_INDEX: Record<string, number> = {
  ew: 0, ns: 1, ne: 2, se: 3, sw: 4, nw: 5,
  'st-e': 7, 'st-w': 7, 'st-n': 8, 'st-s': 8,
}
const PALETTE_GRAPH_CACHE = new Map<string, LevelGraph>()

function palettePieceGraph(id: string): LevelGraph | null {
  const cached = PALETTE_GRAPH_CACHE.get(id)
  if (cached) return cached
  const piece = EDITOR_PIECES.find((p) => p.id === id)
  if (!piece) return null
  const graph = buildGraph(30000 + EDITOR_PIECES.indexOf(piece), customRaw({
    name: 'U:palette', edges: iconEdges(piece.mask),
    stations: piece.station ? [[1, 1]] : [], w: 3, h: 3,
  }))
  PALETTE_GRAPH_CACHE.set(id, graph)
  return graph
}

/** Draws palette previews directly from the gameplay tileset and renderers.
 *  No palette-only PNGs: straight/corner/station pieces sample the same 13-tile
 *  game atlas; switches call the same junction-pair renderer as live gameplay. */
function GamePaletteTile({ id }: { id: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    const piece = EDITOR_PIECES.find((p) => p.id === id)
    if (!canvas || !piece) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.width = canvas.height = 24 * TILE_K
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const graph = palettePieceGraph(id)
    const atlas = ensureTileset()
    const gameTile = GAME_TILE_INDEX[id]
    if (gameTile !== undefined) {
      ctx.drawImage(atlas, gameTile * 24 * TILE_K, 0, 24 * TILE_K, 24 * TILE_K, 0, 0, canvas.width, canvas.height)
      if (piece.station && graph) {
        ctx.save()
        ctx.setTransform(TILE_K, 0, 0, TILE_K, -24 * TILE_K, -24 * TILE_K)
        drawStationDepots(ctx, graph)
        drawStationPlatforms(ctx, graph)
        ctx.restore()
      }
      return
    }
    const junction = graph?.junctions.find((j) => j.vertex.deg >= 3)
    if (!junction) return
    ctx.save()
    // Graph uses a 3x3 frame with its piece at (1,1); crop that exact game
    // cell while keeping the renderer's native 24-unit tile geometry.
    ctx.setTransform(TILE_K, 0, 0, TILE_K, -24 * TILE_K, -24 * TILE_K)
    drawJunctionPair(ctx, junction, junction.pairings[0])
    ctx.restore()
  }, [id])

  return (
    <span className="pbtnArt" style={{ backgroundImage: `url(${gfxUrl('gfx/ground-A.jpg')})` }} aria-hidden="true">
      <canvas ref={canvasRef} width={24 * TILE_K} height={24 * TILE_K} />
    </span>
  )
}

/** PLAN EDITOR: drag between adjacent tiles to carve track (the REVOLVE
 *  generator model: a connection opens on BOTH tiles), place stations A-D,
 *  then PLAY the board. The preview runs the REAL renderer with a
 *  never-stepped fake engine, so the tiles look exactly like in the game. */
export function BoardEditor({ initial, draftBank = 'M', onPlay, onSave, onExit, onLogoMenu, showToast, boards, onPlayCustom, onDeleteBoard, onImportBoards, onResetLevels, crt, language = 'pl' }: {
  initial: CustomBoard | null
  draftBank?: string
  onPlay: (idx: number) => void
  onSave: (b: CustomBoard) => void
  onExit: () => void
  onLogoMenu: () => void
  showToast: (m: string) => void
  boards: CustomBoard[]
  onPlayCustom: (b: CustomBoard) => void
  onDeleteBoard: (nm: string) => void
  onImportBoards: (bs: CustomBoard[]) => void
  onResetLevels: () => void
  crt: CrtShaderParams
  language?: Language
}) {
  const tx = (phrase: string) => translate(language, phrase)
  const ref = useRef<HTMLCanvasElement | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  // the editor is a WORKBENCH that never forgets: explicit EDYTUJ loads that
  // plan; otherwise the last draft (auto-persisted on every change) comes
  // back — even after playing, navigating or a full page reload
  const [conns, setConns] = useState<number[][]>(() => {
    const src = initial ?? loadEditorDraft(draftBank)
    return src ? connsFromEdges(src.edges) : Array.from({ length: EDITOR_H }, () => Array(EDITOR_W).fill(0))
  })
  const [stations, setStations] = useState<[number, number][]>(() => [...(initial ?? loadEditorDraft(draftBank))?.stations ?? []])
  const [piece, setPiece] = useState<string>('ns')
  // ORIGINAL mechanic (machine.js): a pick ARMS one placement; the placement
  // consumes it (selected=null) and the palette comes back — no free copying
  const [armed, setArmed] = useState(false)
  // the palette is an OVERLAY on the board (like the original editor):
  // visible while idle, HIDDEN while actively painting, back on release
  const [palOpen, setPalOpen] = useState(true)
  const [name, setName] = useState(initial ? initial.name.slice(2) : (loadEditorDraft(draftBank)?.name ?? 'PLAN 1'))
  const [params, setParams] = useState<CustomBoardParams>(() => ({ ...DEFAULT_CUSTOM_PARAMS, ...(initial ?? loadEditorDraft(draftBank))?.params }))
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
    saveEditorDraft({ name, edges, stations, params }, draftBank)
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
    renderFrame(canvas, engine, 0, { scale, cursor: null, hoverJunction: -1 })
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
    // Match the C64 menus and gameplay: apply CRT after every editor-only
    // overlay so the grid and station warnings receive the same treatment.
    renderC64Crt(canvas, { ...crt, palette: 'current' })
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
          showToast(tx('Maksymalnie 6 stacji (A–F).'))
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
    onSave({ name: boardName(), bank: draftBank, edges, stations, params })
    onPlay(registerCustomLevel(customRaw({ name: boardName(), edges, stations }), params))
  }

  const save = () => {
    if (error) {
      showToast(error)
      return
    }
    onSave({ name: boardName(), bank: draftBank, edges, stations, params })
  }

  const clear = () => {
    setConns(Array.from({ length: EDITOR_H }, () => Array(EDITOR_W).fill(0)))
    setStations([])
    setVersion((v) => v + 1)
    clearEditorDraft(draftBank)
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
    showToast(language === 'pl' ? `Wyeksportowano ${boards.length} plan(ów) do JSON.` : `Exported ${boards.length} board(s) to JSON.`)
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
          const b = it as { name?: unknown; edges?: unknown; stations?: unknown; params?: unknown }
          if (typeof b.name !== 'string' || !b.name.startsWith('U:')) continue
          if (!Array.isArray(b.edges) || !Array.isArray(b.stations)) continue
          const imported = { name: b.name, edges: b.edges as number[][], stations: b.stations as [number, number][] }
          valid.push({ ...imported, params: b.params && typeof b.params === 'object' ? { ...DEFAULT_CUSTOM_PARAMS, ...(b.params as Partial<CustomBoardParams>) } : undefined })
        }
        if (!valid.length) throw new Error('empty')
        onImportBoards(valid)
        showToast(language === 'pl' ? `Zaimportowano ${valid.length} plan(ów).` : `Imported ${valid.length} board(s).`)
      } catch {
        showToast(tx('Błędny plik JSON — planów nie zmieniono.'))
      }
    }
    rd.readAsText(file)
  }

  // PALETTE: the original's piece list — groups + the eraser
  const groups: { title: string; ids: string[] }[] = [
    { title: tx('TOR'), ids: ['ns', 'ew'] },
    { title: tx('ŁUKI'), ids: ['ne', 'nw', 'se', 'sw'] },
    { title: tx('ZWROTNICE'), ids: ['t-nes', 't-new', 't-nsw', 't-esw'] },
    { title: tx('ZWROTNICA CZTEROKIERUNKOWA'), ids: ['cross'] },
    { title: tx('STACJE'), ids: ['st-n', 'st-e', 'st-s', 'st-w'] },
  ]
  const paletteScale = Math.min(
    Math.max(200, window.innerWidth) / (EDITOR_W * CELL),
    Math.max(200, window.innerHeight) / (EDITOR_H * CELL),
  )
  const paletteTilePx = Math.max(1, Math.round(CELL * paletteScale))
  const palBtn = (id: string) => {
    const p = EDITOR_PIECES.find((x) => x.id === id)
    if (!p) return null
    return (
      <button
        key={id}
        className={`pbtn ${piece === id && armed ? 'on' : ''}`}
        title={tx(p.label)}
        aria-label={tx(p.label)}
        onClick={() => {
          setPiece(id)
          setArmed(true) // one placement armed (machine.js createTile flow)
          setPalOpen(false) // revolve place(): pick → the palette steps aside
        }}
      >
        <GamePaletteTile id={id} />
      </button>
    )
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
        <div className="edCanvasCrt">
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
        </div>
        <button type="button" className="authC64MenuExit" onClick={onLogoMenu} title={tx('Wróć do mojego menu')} aria-label={tx('Wyjście do mojego menu')}>MENU</button>
          {palOpen ? (
            <div
              className="edPal"
              ref={palRef}
              style={{ gridTemplateColumns: `repeat(4, ${paletteTilePx}px)`, gridAutoRows: `${paletteTilePx}px` }}
            >
              {/* drag grip: the player parks the palette wherever they want */}
              <div
                className="edPalHead"
                title={tx("Przeciągnij — paleta zostaje tam, gdzie ją postawisz")}
                onPointerDown={onPalDown}
                onPointerMove={onPalMove}
                onPointerUp={onPalUp}
                onPointerCancel={onPalUp}
              >
                <span className="edPalGrip">⋮⋮</span>
                <span className="edPalTitle">{tx("PALETA")}</span>
              </div>
              {groups.flatMap((g) => g.ids).map((id) => palBtn(id))}
              <button
                className={`pbtn ${piece === PIECE_ERASE && armed ? 'on' : ''}`}
                title={language === 'pl' ? "GUMKA — wymaż kafel (też prawy przycisk myszy)" : "ERASER — remove tile (right-click also works)"}
                aria-label={tx("GUMKA")}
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
            <button className="edSlot" onClick={() => setPalOpen(true)} title={tx("POKAŻ paletę kafli")} aria-label={tx("Pokaż paletę kafli")} />
          )}
      </div>
      {/* the ops are SEPARATE from the palette: own bar, bottom-left */}
      <div className="edOps">
        <input className="winput edOpsName" value={name} maxLength={12} onChange={(e) => setName(e.target.value)} aria-label={tx("Nazwa planu")} />
        <button className={`wbtn ${paramsOpen ? 'on-green' : ''}`} aria-expanded={paramsOpen} onClick={() => setParamsOpen((open) => !open)}>{tx("PARAMETRY")}</button>
        {paramsOpen && (
          <section className="edParams" aria-label={tx("PARAMETRY PLANSZY")}>
            <label>{tx("DOSTAWY")}<input type="number" min={1} max={99} value={params.orders} onChange={(e) => setParams((p) => ({ ...p, orders: Number(e.target.value) }))} /></label>
            <label>{tx("CZAS / DOSTAWĘ (s)")}<input type="number" min={1} max={999} value={params.timePerOrder} onChange={(e) => setParams((p) => ({ ...p, timePerOrder: Number(e.target.value) }))} /></label>
            <label>{tx("DOZWOLONE KOLIZJE")}<input type="number" min={0} max={99} value={params.crashes} onChange={(e) => setParams((p) => ({ ...p, crashes: Number(e.target.value) }))} /></label>
            <label>{tx("MAKS. POCIĄGÓW")}<input type="number" min={1} max={12} value={params.maxRobots} onChange={(e) => setParams((p) => ({ ...p, maxRobots: Number(e.target.value) }))} /></label>
            <label>{tx("GĘSTOŚĆ RUCHU")}<select value={params.density} onChange={(e) => setParams((p) => ({ ...p, density: e.target.value as CustomBoardParams['density'] }))}><option value="low">{tx("NISKA")}</option><option value="medium">{tx("ŚREDNIA")}</option><option value="high">{tx("WYSOKA")}</option></select></label>
            <label>{tx("PRĘDKOŚĆ")}<select value={params.speed} onChange={(e) => setParams((p) => ({ ...p, speed: e.target.value as CustomBoardParams['speed'] }))}><option value="slow">{tx("NISKA")}</option><option value="normal">{tx("NORMALNA")}</option><option value="fast">{tx("BARDZO WYSOKA")}</option></select></label>
            <label className="edParamsCheck"><input type="checkbox" checked={params.destInfo} onChange={(e) => setParams((p) => ({ ...p, destInfo: e.target.checked }))} /> {tx("INFORMACJA O CELU")}</label>
          </section>
        )}
        <button className="wbtn" onClick={save}>{tx("ZAPISZ")}</button>
        <button className="wbtn on-green" onClick={play}>{tx("GRAJ")}</button>
        <button className="wbtn small muted" onClick={clear}>{tx("WYCZYŚĆ")}</button>
        {error && <p className="wnote edOpsErr">{tx(error)}</p>}
        {/* plan library + JSON transfer + originals — ALL inside this window */}
        {boards.length > 0 && (
          <div className="edPlans">
            {boards.map((b) => (
              <div key={b.name} className="planItem">
                <span className="planName">{b.name.slice(2)}</span>
                <div className="planBtns">
                  <button className="wbtn small on-green" onClick={() => onPlayCustom(b)}>{tx("GRAJ")}</button>
                  <button
                    className="wbtn small"
                    onClick={() => {
                      // load the plan INTO the workbench (edit + re-save)
                      setConns(connsFromEdges(b.edges))
                      setStations([...b.stations])
                      setParams({ ...DEFAULT_CUSTOM_PARAMS, ...b.params })
                      setName(b.name.slice(2))
                      setVersion((v) => v + 1)
                      showToast(language === 'pl' ? `${b.name.slice(2)} wczytany do edycji.` : `${b.name.slice(2)} loaded for editing.`)
                    }}
                  >
                    {tx('EDYTUJ')}
                  </button>
                  <button className="wbtn small muted" onClick={() => onDeleteBoard(b.name)}>{tx("KASUJ")}</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <button className="wbtn small" onClick={exportJson}>{tx("EKSPORT JSON")}</button>
        <button className="wbtn small" onClick={() => fileRef.current?.click()}>{tx("IMPORT JSON")}</button>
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
              showToast(tx('Dodatkowe odblokowania zresetowane — postęp gracza zostaje.'))
            } else setConfirmResetLevels(true)
          }}
        >
          {confirmResetLevels ? tx('NA PEWNO? KLIKNIJ ZNOWU') : tx('PRZYWRÓĆ ORYGINALNE')}
        </button>
      </div>
      {/* Original title artwork returns to the main menu. */}
      <button type="button" className="logoChip gtLogo edLogo" onClick={onLogoMenu} title="MENU" aria-label="Menu"><img className="brandChipImage" src={gfxUrl('gfx/c64/menu-title-logo.png')} alt="LOCOMOTION" /></button>
    </div>
  )
}

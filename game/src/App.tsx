import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Engine, TICK_MS, type EngineEvents, type Phase } from './game/engine'
import { renderFrame, invalidateStatic } from './game/render'
import { music } from './game/audio'
import { loadSave, persist, submitScore, recordLevelBest, resetProgress, type SaveData, type Settings } from './game/storage'
import { LEVEL_COUNT, PASSWORDS, gameLetterOf, gameStartLevel, levelName } from './game/level'
import { Menus } from './components/Menus'
import { DPad } from './components/DPad'
import { computeBoardHint, BoardHintChip, type BoardHint } from './components/Tutorial'

type Screen = 'menu' | 'game' | 'scores' | 'settings' | 'help'

interface RunState {
  levelIdx1: number
  score: number
  /** score at level start (retry resets the board to this) */
  startScore: number
  /** false = replay of a cleared level: no campaign scoring, level-best only */
  scoring: boolean
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave())
  const [screen, setScreen] = useState<Screen>('menu')
  const [run, setRun] = useState<RunState | null>(null)
  const [hud, setHud] = useState({ score: 0, time: 0, delivered: 0, orders: 0, robots: 0, fps: 0, phase: 'ready' as Phase })
  const [summary, setSummary] = useState<{ timeBonus: number; orderPoints: number; crashPenalty: number; extraPoints: number; total: number } | null>(null)
  const [gameOver, setGameOver] = useState<{ score: number; newHigh: boolean } | null>(null)
  const [isPortraitMobile, setIsPortraitMobile] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  // contextual board hints (A1 only): fire ON the board at the spot they
  // concern, when the situation actually happens; each shows once
  const [boardHint, setBoardHint] = useState<BoardHint | null>(null)
  const hintShownRef = useRef(new Set<number>())
  const hintTimerRef = useRef(0)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const rafRef = useRef(0)
  const lastFrameRef = useRef(0)
  const fpsRef = useRef({ frames: 0, last: 0, value: 0 })
  const scaleRef = useRef(1)
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  const hoverRef = useRef(-1)
  const saveRef = useRef(save)
  saveRef.current = save

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(null), 1600)
  }, [])

  // settings sync
  useEffect(() => {
    if (save.settings.musicOn && screen !== 'menu') {
      music.start().catch(() => {})
    }
    if (!save.settings.musicOn) music.stop()
  }, [save.settings.musicOn, screen])

  // layout: portrait mobile -> sidebar below board
  useEffect(() => {
    const check = () => {
      setIsPortraitMobile(window.innerHeight > window.innerWidth && window.innerWidth < 820)
    }
    check()
    window.addEventListener('resize', check)
    window.addEventListener('orientationchange', check)
    return () => {
      window.removeEventListener('resize', check)
      window.removeEventListener('orientationchange', check)
    }
  }, [])

  // scale board to fit stage
  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas || screen !== 'game') return
    const engine = engineRef.current
    if (!engine) return
    const fit = () => {
      // measure the LAYOUT CONTAINER (the stage may hug the canvas in portrait)
      const parent = stage.parentElement
      if (!parent) return
      const availW = stage.clientWidth - 4
      let availH = parent.clientHeight - 4
      if (isPortraitMobile) {
        // portrait: HUD above (outside) and controls below (inside) the container
        const sib = stage.nextElementSibling as HTMLElement | null
        if (sib && sib !== stage) availH -= sib.offsetHeight
      }
      // the board must span the full available height (no top/bottom bars):
      // scale from height, clamped only by width
      const s = Math.max(0.35, Math.min(availH / engine.level.heightPx, availW / engine.level.widthPx))
      scaleRef.current = s
    }
    fit()
    // one deferred pass so hugged layouts settle first
    const t = window.setTimeout(fit, 60)
    window.addEventListener('resize', fit)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('resize', fit)
    }
  }, [screen, run?.levelIdx1, isPortraitMobile])

  const makeEvents = useCallback((runState: RunState): EngineEvents => ({
    onDeliver: () => {
      if (saveRef.current.settings.sfxOn) music.deliver()
    },
    onCrash: () => {
    },
    onLevelClear: (s) => {
      setSummary(s)
      let newSave = recordLevelBest({ ...saveRef.current }, runState.levelIdx1, engineRef.current?.score ?? 0)
      if (runState.scoring) {
        // campaign frontier advances: remember progress (level + carried score)
        const nextLevel = runState.levelIdx1 + 1
        if (nextLevel > newSave.maxLevel && nextLevel <= LEVEL_COUNT) newSave.maxLevel = nextLevel
        newSave.progress = {
          level: Math.min(nextLevel, LEVEL_COUNT),
          score: engineRef.current?.score ?? 0,
        }
      }
      setSave(newSave)
      persist(newSave)
      engineRef.current!.setPhase('levelclear')
    },
    onGameOver: (score) => {
      let newSave = submitScore({ ...saveRef.current }, score, runState.levelIdx1)
      newSave = recordLevelBest(newSave, runState.levelIdx1, score)
      persist(newSave)
      setSave(newSave)
      const isHigh = newSave.scores.length === 0 || newSave.scores[0].score <= score
      setGameOver({ score, newHigh: isHigh })
    },
    onTick: () => {},
  }), [])

  const startLevel = useCallback((levelIdx1: number, score: number) => {
    // campaign scoring only on the frontier level (progress.level); replays of
    // cleared levels are training runs — per-level best ranking only
    const scoring = levelIdx1 >= saveRef.current.progress.level
    const runState: RunState = { levelIdx1, score, startScore: score, scoring }
    const engine = new Engine(levelIdx1, score, makeEvents(runState), Math.random, {
      infiniteTime: saveRef.current.settings.trainerTime,
      scoring,
    })
    engineRef.current = engine
    engine.setPhase('running')
    setSummary(null)
    setGameOver(null)
    setRun(runState)
    setScreen('game')
    // tutorial runs during the first level (unless disabled in USTAWIENIA)
    hintShownRef.current.clear()
    setBoardHint(null)
    invalidateStatic()
    if (saveRef.current.settings.musicOn) music.start().catch(() => {})
  }, [makeEvents])

  const nextLevel = useCallback(() => {
    if (!run) return
    // replay of a cleared level: DALEJ resumes the campaign at the frontier
    if (!run.scoring) {
      const p = saveRef.current.progress
      startLevel(p.level, p.score)
      return
    }
    const nxt = run.levelIdx1 + 1
    if (nxt > LEVEL_COUNT) {
      // campaign complete
      const newSave = submitScore({ ...saveRef.current }, run.score, LEVEL_COUNT)
      setSave(newSave)
      setGameOver({ score: run.score, newHigh: true })
      return
    }
    startLevel(nxt, engineRef.current?.score ?? run.score)
  }, [run, startLevel])

  const retryLevel = useCallback(() => {
    if (!run) return
    // reset gry = fresh board; score rewinds to the level-start value
    startLevel(run.levelIdx1, run.startScore)
  }, [run, startLevel])

  const backToMenu = useCallback(() => {
    engineRef.current = null
    setRun(null)
    setSummary(null)
    setGameOver(null)
    setScreen('menu')
    music.stop()
  }, [])

  // ===== main loop: fixed 60Hz logic + interpolated render (60–240Hz displays) =====
  useEffect(() => {
    if (screen !== 'game' || !run) return
    let last = performance.now()
    let acc = 0
    const frame = (now: number) => {
      rafRef.current = requestAnimationFrame(frame)
      const engine = engineRef.current
      const canvas = canvasRef.current
      if (!engine || !canvas) return
      let dt = (now - last) / 1000
      last = now
      if (dt > 0.25) dt = 0.25 // tab-switch clamp
      acc += dt
      let alpha = 0
      while (acc >= TICK_MS / 1000) {
        acc -= TICK_MS / 1000
        engine.step(TICK_MS / 1000)
      }
      alpha = acc / (TICK_MS / 1000)

      // fps
      const f = fpsRef.current
      f.frames++
      if (now - f.last > 500) {
        f.value = Math.round((f.frames * 1000) / (now - f.last))
        f.frames = 0
        f.last = now
      }

      renderFrame(canvas, engine, alpha, {
        scale: scaleRef.current,
        cursor: cursorRef.current,
        hoverJunction: hoverRef.current,
        showTargets: saveRef.current.settings.trainerShowTargets,
      })

      // contextual tutorial (A1, gdy włączone): podpowiedź fires once, anchored
      // at the blinking station / holding robot / junction being approached
      if (engine.phase === 'running' && saveRef.current.settings.tutorialOn && engine.level.idx === 0) {
        const h = computeBoardHint(engine, hintShownRef.current)
        if (h) {
          hintShownRef.current.add(h.id)
          setBoardHint(h)
          window.clearTimeout(hintTimerRef.current)
          hintTimerRef.current = window.setTimeout(() => setBoardHint(null), 5200)
        }
      }

      const hudNow = {
        score: engine.score,
        time: Math.ceil(engine.timeLeft),
        delivered: engine.delivered,
        orders: engine.params.orders,
        robots: engine.robots.filter((r) => !r.dead).length,
        fps: f.value,
        phase: engine.phase,
      }
      setHud((prev) => {
        if (prev.score !== hudNow.score || prev.time !== hudNow.time || prev.delivered !== hudNow.delivered || prev.phase !== hudNow.phase || prev.fps !== hudNow.fps || prev.robots !== hudNow.robots) {
          return hudNow
        }
        return prev
      })
    }
    rafRef.current = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(rafRef.current)
  }, [screen, run])

  // keyboard input
  useEffect(() => {
    if (screen !== 'game') return
    const onKey = (e: KeyboardEvent) => {
      const engine = engineRef.current
      if (!engine) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        if (engine.phase === 'running' && cursorRef.current) {
          engine.toggleAt(cursorRef.current.x, cursorRef.current.y)
        }
        return
      }
      if (e.key === 'p' || e.key === 'P') {
        if (engine.phase === 'running') engine.setPhase('paused')
        else if (engine.phase === 'paused') engine.setPhase('running')
        return
      }
      const move = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]
      if (move) {
        e.preventDefault()
        const c = cursorRef.current ?? { x: engine.level.widthPx / 2, y: engine.level.heightPx / 2 }
        cursorRef.current = {
          x: Math.max(0, Math.min(engine.level.widthPx, c.x + move[0])),
          y: Math.max(0, Math.min(engine.level.heightPx, c.y + move[1])),
        }
        // snap to nearest junction for hover
        hoverRef.current = nearestJunction(engine, cursorRef.current.x, cursorRef.current.y)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen])

  const pointerToBoard = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const scale = scaleRef.current
    return {
      x: (clientX - rect.left) / scale,
      y: (clientY - rect.top) / scale,
    }
  }, [])

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current
    if (!engine || engine.phase !== 'running') return
    const p = pointerToBoard(e.clientX, e.clientY)
    if (!p) return
    cursorRef.current = p
    const toggled = engine.toggleAt(p.x, p.y)
    if (toggled) hoverRef.current = nearestJunction(engine, p.x, p.y)
  }, [pointerToBoard])

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current
    if (!engine) return
    const p = pointerToBoard(e.clientX, e.clientY)
    if (!p) return
    hoverRef.current = nearestJunction(engine, p.x, p.y)
    if (e.pointerType === 'mouse') cursorRef.current = p
  }, [pointerToBoard])

  const dpadMove = useCallback((dx: number, dy: number) => {
    const engine = engineRef.current
    if (!engine) return
    const c = cursorRef.current ?? { x: engine.level.widthPx / 2, y: engine.level.heightPx / 2 }
    cursorRef.current = {
      x: Math.max(0, Math.min(engine.level.widthPx, c.x + dx * 24)),
      y: Math.max(0, Math.min(engine.level.heightPx, c.y + dy * 24)),
    }
    hoverRef.current = nearestJunction(engine, cursorRef.current.x, cursorRef.current.y)
  }, [])

  const dpadToggle = useCallback(() => {
    const engine = engineRef.current
    if (!engine || engine.phase !== 'running') return
    if (cursorRef.current) engine.toggleAt(cursorRef.current.x, cursorRef.current.y)
  }, [])

  const setSettings = useCallback((s: Partial<Settings>) => {
    setSave((prev) => {
      const next = { ...prev, settings: { ...prev.settings, ...s } }
      persist(next)
      return next
    })
  }, [])

  // level info lives in the SIDE panel, not on the board
  const infoGame = run ? `GRA ${gameLetterOf(run.levelIdx1)}` : ''
  const infoLevel = run ? `${levelName(run.levelIdx1)} (${run.levelIdx1}/${LEVEL_COUNT})` : ''

  if (screen === 'menu' || screen === 'scores' || screen === 'settings' || screen === 'help') {
    return (
      <>
        {/* menu lives ON TOP of the live frontier board (attract mode) */}
        <MenuBoard levelIdx1={save.progress.level} />
        <div className="app" style={{ position: 'relative', zIndex: 1 }}>
          <Menus
            screen={screen}
            setScreen={setScreen}
            save={save}
            setSettings={setSettings}
            onStart={(lvl) => startLevel(lvl, 0)}
            onContinue={() => startLevel(save.progress.level, save.progress.score)}
            onResetProgress={() => {
              if (window.confirm('Wyzerować CAŁY progres? Punkty, odblokowane poziomy i ranking zostaną usunięte.')) {
                setSave(resetProgress())
                showToast('Progres wyzerowany — bacground do zera, gra A1 od nowa.')
              }
            }}
            showToast={showToast}
          />
        </div>
      </>
    )
  }

  const hudBox = (
    <>
      <div className="sideTitle">LOCO BOTS</div>
      {run && (
        <div className="levelinfo">
          <span className="liGame">{infoGame}</span>
          <span className="liLevel">{infoLevel}</span>
          {!run.scoring && <span className="liTrain">TRENING — bez punktów kampanii</span>}
        </div>
      )}
      <div className="statgrid">
        <span className="stat">WYNIK <b style={run && !run.scoring ? { opacity: 0.45 } : undefined}>{hud.score}</b></span>
        <span className="stat">CZAS <b style={{ color: save.settings.trainerTime ? 'var(--accent)' : hud.time < 30 ? 'var(--bad)' : 'var(--ink)' }}>{save.settings.trainerTime ? '∞' : `${Math.floor(hud.time / 60)}:${String(hud.time % 60).padStart(2, '0')}`}</b></span>
        <span className="stat">DOSTAWY <b>{hud.delivered}/{hud.orders}</b></span>
        <span className="stat">BOTY <b>{hud.robots}</b></span>
      </div>
      {save.settings.showFps && <div className="fpsline">{hud.fps} FPS</div>}
    </>
  )

  return (
    <div className="app">
      {isPortraitMobile && <div className="panel-top">{hudBox}</div>}
      <div className={isPortraitMobile ? 'layout-col-mobile' : 'layout-row'} style={{ flex: 1, minHeight: 0 }}>
        {!isPortraitMobile && <div className="sidepanel left">{hudBox}</div>}
        <div className={`stage ${isPortraitMobile ? 'stage-hug' : ''}`} ref={stageRef} style={{ flex: 1 }}>
          <canvas
            ref={canvasRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            style={{ touchAction: 'none' }}
          />
          {boardHint && (
            <BoardHintChip hint={boardHint} canvasRef={canvasRef} engineRef={engineRef} scaleRef={scaleRef} />
          )}
          {hud.phase === 'paused' && (
            <div className="overlay"><div className="panelbox bigmsg"><h1>PAUZA</h1><button className="primary" onClick={() => engineRef.current?.setPhase('running')}>WRÓĆ DO GRY</button></div></div>
          )}
          {summary && hud.phase === 'levelclear' && (
            <div className="overlay">
              <div className="panelbox bigmsg">
                <h1>POZIOM ZALICZONY!</h1>
                <div className="score">{summary.total}</div>
                <p>
                  Punkty za dostawy: {summary.orderPoints}<br />
                  Punkty EXTRA: {summary.extraPoints}<br />
                  Bonus czasowy: {summary.timeBonus}<br />
                  Karawrecki: −{summary.crashPenalty}<br />
                  Bonus za poziom: +500
                </p>
                <p>
                {run && run.levelIdx1 < LEVEL_COUNT
                  ? run.levelIdx1 % 9 === 0
                    ? `Hasło do gry ${gameLetterOf(run.levelIdx1 + 1)}: ${PASSWORDS[run.levelIdx1 / 9 - 1]}`
                    : `Następny poziom: ${levelName(run.levelIdx1 + 1)}`
                  : 'KAMPANIA UKOŃCZONA!'}
              </p>
                {run && run.levelIdx1 < LEVEL_COUNT
                  ? <button className="primary" onClick={nextLevel}>DALEJ →</button>
                  : <button className="primary" onClick={backToMenu}>DO MENU</button>}
                {' '}<button onClick={retryLevel}>POWTÓRZ</button>
              </div>
            </div>
          )}
          {gameOver && (
            <div className="overlay">
              <div className="panelbox bigmsg">
                <h1>{gameOver.newHigh ? 'NOWY REKORD!' : 'KONIEC GRY'}</h1>
                <div className="score">{gameOver.score}</div>
                <p>Baterie robotów padły. Wynik zapisany w tablicy liderów.</p>
                <button className="primary" onClick={retryLevel}>JESZCZE RAZ</button>
                {' '}<button onClick={backToMenu}>MENU</button>
              </div>
            </div>
          )}
          {toast && <div className="toast">{toast}</div>}
        </div>

        <div className={`sidebar ${isPortraitMobile ? 'mobile-bottom' : ''}`}>
          <div className="btnrow">
            <button className="primary" onClick={() => { const en = engineRef.current; if (en) en.phase === 'paused' ? en.setPhase('running') : en.setPhase('paused') }}>
              {hud.phase === 'paused' ? 'START' : 'PAUZA'}
            </button>
            <button onClick={() => setSettings({ musicOn: !save.settings.musicOn })}>
              MUZYKA: {save.settings.musicOn ? 'AN' : 'WY'}
            </button>
            <button onClick={backToMenu}>MENU</button>
          </div>
          <DPad onMove={dpadMove} onToggle={dpadToggle} />
        </div>
      </div>
    </div>
  )
}

/** Menu background: the LIVE frontier board (attract mode), scaled to cover. */
function MenuBoard({ levelIdx1 }: { levelIdx1: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const noop = () => {}
    const events: EngineEvents = { onDeliver: noop, onCrash: noop, onLevelClear: noop, onGameOver: noop, onTick: noop }
    const engine = new Engine(levelIdx1, 0, events, Math.random, { infiniteTime: true, scoring: false })
    engine.setPhase('running')
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    // renderFrame sizes its target canvas to board*scale — so render into an
    // OFFSCREEN buffer and blit the centered crop onto the fixed viewport
    // canvas; otherwise the cover scale would feed back off canvas.width and
    // zoom away forever
    const off = document.createElement('canvas')
    const resize = () => {
      canvas.width = Math.max(320, Math.round(window.innerWidth * dpr))
      canvas.height = Math.max(240, Math.round(window.innerHeight * dpr))
    }
    resize()
    window.addEventListener('resize', resize)
    const ctx = canvas.getContext('2d')!
    let raf = 0
    let last = performance.now()
    let acc = 0
    const loop = (now: number) => {
      acc += Math.min(0.25, (now - last) / 1000)
      last = now
      while (acc >= TICK_MS / 1000) {
        acc -= TICK_MS / 1000
        engine.step(TICK_MS / 1000)
      }
      // fit EXACTLY like the game screen: whole board visible, height-limited,
      // centered — no cover-crop stretching; side bands get the mars ground tone
      const scale = Math.min(window.innerWidth / engine.level.widthPx, window.innerHeight / engine.level.heightPx)
      renderFrame(off, engine, acc / (TICK_MS / 1000), { scale, cursor: null, hoverJunction: -1, showTargets: false })
      const sw = off.width
      const sh = off.height
      const dx0 = Math.round((canvas.width - sw) / 2)
      const dy0 = Math.round((canvas.height - sh) / 2)
      ctx.fillStyle = '#200f0b'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(off, 0, 0, sw, sh, dx0, dy0, sw, sh)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [levelIdx1])
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', zIndex: 0, pointerEvents: 'none' }} />
}

function nearestJunction(engine: Engine, x: number, y: number): number {
  let best = -1
  let bestD = 40 * 40
  for (const j of engine.level.junctions) {
    const dx = j.vertex.px - x
    const dy = j.vertex.py - y
    const d = dx * dx + dy * dy
    if (d < bestD) {
      bestD = d
      best = j.idx
    }
  }
  return best
}

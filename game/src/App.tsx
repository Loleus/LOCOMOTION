import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Engine, TICK_MS, type EngineEvents, type Phase } from './game/engine'
import { renderFrame, invalidateStatic, preloadTileFiles } from './game/render'
import { music } from './game/audio'
import { loadSaveChecked as loadSave, persist, submitScore, recordLevelBest, resetProgress, resetLevels, type SaveData, type Settings } from './game/storage'
import { LEVEL_COUNT, PASSWORDS, gameLetterOf, gameStartLevel, levelName } from './game/level'
import { Menus } from './components/Menus'
import { DPad } from './components/DPad'
import { FsButton } from './components/FsButton'

type Screen = 'menu' | 'game' | 'scores' | 'settings' | 'help' | 'editor'

interface RunState {
  levelIdx1: number
  score: number
  /** score at level start (retry resets the board to this) */
  startScore: number
  /** false = replay of a cleared level: no campaign scoring, level-best only */
  scoring: boolean
}

// physical tile/robot FILES start loading immediately — the progress drives
// the REVOLVE-style loading bar; when done the WHOLE loading screen hides
// (spinner + bar + the LUKAMI credit — the credit lives ONLY on the loading
// screen, never over the menu/board where its link would eat taps)
function hideLoadingScreen() {
  const sp = document.getElementById('loading-spinner')
  if (sp) sp.style.display = 'none'
  const lb = document.getElementById('loadbar')
  if (lb) lb.style.display = 'none'
  const c = document.getElementById('credits')
  if (c) { c.style.visibility = 'hidden'; c.style.pointerEvents = 'none' }
}
void preloadTileFiles((pct) => {
  const bar = document.getElementById('loadbar-fill')
  if (bar) bar.style.width = `${Math.round(pct * 100)}%`
  if (pct >= 1) hideLoadingScreen()
})
// failsafe: even if a file stalls, the loading chrome is gone after 6s
setTimeout(hideLoadingScreen, 6000)

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave())
  const [screen, setScreen] = useState<Screen>('menu')

  const [run, setRun] = useState<RunState | null>(null)
  // HUD during play = DIRECT DOM WRITES (refs) — React state only carries
  // the PHASE (paused/clear/over: rare, and the game is stopped then). The
  // old setHud ran the whole component ~4x/s (fps 2Hz + time 1Hz) — each
  // re-render a micro-hitch on slow devices, visually clustered around
  // robot spawns.
  const [hudPhase, setHudPhase] = useState<Phase>('ready')
  const scoreRef = useRef<HTMLSpanElement | null>(null)
  const timeRef = useRef<HTMLSpanElement | null>(null)
  const delRef = useRef<HTMLSpanElement | null>(null)
  const botsRef = useRef<HTMLSpanElement | null>(null)
  const kolRef = useRef<HTMLSpanElement | null>(null)
  const jankRef = useRef<HTMLSpanElement | null>(null)
  const fpsRefEl = useRef<HTMLSpanElement | null>(null)
  const hudOrders = useRef(1)
  const phaseRef = useRef<Phase>('ready') // the rAF closure must not depend on state
  const optsRef = useRef({ scale: 1, cursor: null as { x: number; y: number } | null, hoverJunction: -1 as number | undefined, showTargets: false })
  const [summary, setSummary] = useState<{ timeBonus: number; orderPoints: number; crashPenalty: number; extraPoints: number; total: number } | null>(null)
  const [gameOver, setGameOver] = useState<{ score: number; newHigh: boolean; win?: boolean; scoredRun: boolean; savedNick: string } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  // contextual board hints (A1 only): fire ON the board at the spot they
  // concern, when the situation actually happens; each shows once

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

  // the engine owns game sfx: mirror the EFEKTY setting into the active engine
  useEffect(() => {
    if (engineRef.current) engineRef.current.sfxEnabled = save.settings.sfxOn
  }, [save.settings.sfxOn, screen, run])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(null), 1600)
  }, [])

  // settings sync — music plays wherever enabled (menu included, per wozzle)
  useEffect(() => {
    if (save.settings.musicOn) {
      music.start().catch(() => {})
    } else {
      music.stop()
    }
  }, [save.settings.musicOn])

  // autoplay policy: an AudioContext only starts after a user gesture — keep
  // retrying on pointerdown (start() is idempotent) until it really runs
  useEffect(() => {
    const kick = () => {
      if (saveRef.current.settings.musicOn) music.start().catch(() => {})
    }
    document.addEventListener('pointerdown', kick)
    return () => document.removeEventListener('pointerdown', kick)
  }, [])

  // scale board to fit stage
  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas || screen !== 'game') return
    const engine = engineRef.current
    if (!engine) return
    const fit = () => {
      const availW = stage.clientWidth
      const availH = stage.clientHeight
      if (availW < 40 || availH < 40) return // layout not settled yet: keep previous scale
      // the board must span the full available height (no top/bottom bars):
      // scale from height, clamped only by width; NO artificial margins - they
      // used to leave 3-4px background strips ("black frame") around the board
      const s = Math.max(0.35, Math.min(availH / engine.level.heightPx, availW / engine.level.widthPx))
      if (Math.abs(s - scaleRef.current) > 1e-9) scaleRef.current = s
    }
    // ResizeObserver = exactly ONE settled fit (no 60ms second pass -> no
    // visible few-pixel scale jump) and instant re-fit on any layout change
    fit()
    const ro = new ResizeObserver(() => fit())
    ro.observe(stage)
    const appEl = stage.parentElement
    if (appEl) ro.observe(appEl)
    window.addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [screen, run?.levelIdx1])

  const makeEvents = useCallback((runState: RunState): EngineEvents => ({
    onDeliver: () => {}, // sfx live in the engine (single source, sfxEnabled)
    onCrash: () => {},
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
      let newSave = recordLevelBest({ ...saveRef.current }, runState.levelIdx1, score)
      let scoredRun = false
      let savedNick = ''
      if (runState.scoring) {
        // the nick comes from the menu field — the score is saved AUTOMATICALLY
        newSave = submitScore(newSave, score, runState.levelIdx1, newSave.playerName)
        savedNick = (newSave.playerName.trim() || 'GRACZ').toUpperCase().slice(0, 12)
        scoredRun = true
        // the run is OVER: zero state (a loss must COST the run — no retrying
        // the level with the carried points)
        newSave = resetProgress()
      } else {
        persist(newSave)
      }
      setSave(newSave)
      const top = newSave.scores[0]
      const isHigh = scoredRun && !!top && top.name === savedNick && top.score === score
      setGameOver({ score, newHigh: isHigh, scoredRun, savedNick })
    },
    onTick: () => {},
  }), [])

  const startLevel = useCallback((levelIdx1: number, score: number) => {
    // campaign scoring only on the frontier level (progress.level); replays of
    // cleared levels are training runs — per-level best ranking only
    const scoring = levelIdx1 <= LEVEL_COUNT && levelIdx1 >= saveRef.current.progress.level // custom (U:) boards never touch campaign scoring
    const runState: RunState = { levelIdx1, score, startScore: score, scoring }
    const engine = new Engine(levelIdx1, score, makeEvents(runState), Math.random, {
      infiniteTime: saveRef.current.settings.trainerTime,
      scoring,
    })
    engineRef.current = engine
    engine.sfxEnabled = saveRef.current.settings.sfxOn
    engine.setPhase('running')
    setSummary(null)
    setGameOver(null)
    setRun(runState)
    hudOrders.current = engineRef.current?.params.orders ?? 1
    setScreen('game')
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
      // campaign complete — the run ends here: the score is saved with the
      // menu nick and the campaign goes back to the zero state (A1/0)
      const score = engineRef.current?.score ?? run.score
      let newSave = submitScore({ ...saveRef.current }, score, run.levelIdx1, saveRef.current.playerName)
      const savedNick = (newSave.playerName.trim() || 'GRACZ').toUpperCase().slice(0, 12)
      newSave = resetProgress()
      setSave(newSave)
      setGameOver({ score, newHigh: true, win: true, scoredRun: true, savedNick })
      return
    }
    startLevel(nxt, engineRef.current?.score ?? run.score)
  }, [run, startLevel])

  const retryLevel = useCallback(() => {
    if (!run) return
    // reset gry = fresh board; score rewinds to the level-start value
    startLevel(run.levelIdx1, run.startScore)
  }, [run, startLevel])

  const restartRun = useCallback(() => {
    // a finished (lost/won) scoring run is DEAD: the fresh run starts at
    // A1 with the ZERO state (progress was reset at game over)
    startLevel(1, 0)
  }, [startLevel])

  const backToMenu = useCallback(() => {
    engineRef.current = null
    setRun(null)
    setSummary(null)
    setGameOver(null)
    setScreen('menu')
  }, [])

  // leaving for USTAWIENIA pauses the engine under the card; coming back
  // resumes automatically - the user never sees a pause screen
  const settingsFromGame = useRef(false)
  const openSettings = () => {
    const en = engineRef.current
    settingsFromGame.current = !!en && en.phase === 'running'
    if (en && en.phase === 'running') en.setPhase('paused')
    setScreen('settings')
  }
  const closeSettings = () => {
    if (settingsFromGame.current) {
      settingsFromGame.current = false
      setScreen('game')
      engineRef.current?.setPhase('running')
    } else {
      setScreen('menu')
    }
  }

  // ===== main loop: fixed 60Hz logic + interpolated render (60–240Hz displays) =====
  useEffect(() => {
    if (screen !== 'game' || !run) return
    let last = performance.now()
    let acc = 0
    let lastHudPush = 0
    // JANK BLACK-BOX: preallocated ring (ZERO per-frame allocations) — long
    // frames (>60ms) are recorded with the cost SPLIT (rAF gap vs engine.step
    // vs renderFrame) so a real machine can tell browser throttling from our
    // compute. Console: locoJank() dumps the ring.
    const JANK_N = 48
    const jankRing: { t: number; gap: number; step: number; draw: number; ticks: number; live: number; phase: string; vis: string }[] = Array.from(
      { length: JANK_N },
      () => ({ t: 0, gap: 0, step: 0, draw: 0, ticks: 0, live: 0, phase: '', vis: '' }),
    )
    let jankI = 0
    let worstGap = 0
    let worstAt = 0
    ;(window as unknown as { locoJank?: () => unknown }).locoJank = () => jankRing.filter((r) => r.t > 0).sort((a, b) => a.t - b.t)
    const frame = (now: number) => {
      rafRef.current = requestAnimationFrame(frame)
      const engine = engineRef.current
      const canvas = canvasRef.current
      if (!engine || !canvas) return
      const rawMs = now - last // the REAL frame gap, before any clamp
      let dt = rawMs / 1000
      last = now
      if (dt > 0.25) dt = 0.25 // tab-switch clamp
      // FRAME-LOCKED RECOVERY (like the original C64): a stalled/throttled
      // frame must NEVER teleport robots. The old loop caught up EVERYTHING
      // per frame (clamp 0.25s = 15 ticks = ~216px of robot travel in ONE
      // rendered frame) — every GC pause / battery-throttle hiccup made ALL
      // robots visibly jump across the board after a few minutes of play.
      // Now: at most 4 logic ticks (~66ms of sim) per rendered frame, the
      // excess backlog is DROPPED — on a slow/throttled machine the game
      // degrades into smooth slow-motion (exactly how the C64 behaves when
      // it misses its 50 Hz frame), never a teleport.
      acc += dt
      let tickN = 0
      let tStep = 0
      while (acc >= TICK_MS / 1000 && tickN < 4) {
        acc -= TICK_MS / 1000
        const s0 = performance.now()
        engine.step(TICK_MS / 1000)
        tStep += performance.now() - s0
        tickN++
      }
      if (acc > TICK_MS / 1000) acc = (TICK_MS / 1000) * 0.999 // drop the backlog
      const alpha = acc / (TICK_MS / 1000)

      // fps
      const f = fpsRef.current
      f.frames++
      if (now - f.last > 500) {
        f.value = Math.round((f.frames * 1000) / (now - f.last))
        f.frames = 0
        f.last = now
      }

      // PERSISTENT opts object — a fresh literal per frame was GC fodder
      const o = optsRef.current
      o.scale = scaleRef.current
      o.cursor = cursorRef.current
      o.hoverJunction = hoverRef.current
      o.showTargets = saveRef.current.settings.trainerShowTargets
      const d0 = performance.now()
      renderFrame(canvas, engine, alpha, o)
      const tDraw = performance.now() - d0
      if (rawMs > 60) {
        const jr = jankRing[jankI]
        jankI = (jankI + 1) % JANK_N
        jr.t = now
        jr.gap = rawMs
        jr.step = tStep
        jr.draw = tDraw
        jr.ticks = tickN
        jr.live = engine.liveCount()
        jr.phase = engine.phase
        jr.vis = document.visibilityState
        if (rawMs > worstGap) {
          worstGap = rawMs
          worstAt = now
        }
      }

      // HUD = direct DOM text writes, throttled to 4/s; NO React state in
      // the hot path (phase changes only)
      if (now - lastHudPush > 250) {
        lastHudPush = now
        if (scoreRef.current) scoreRef.current.textContent = String(engine.score)
        if (timeRef.current) {
          const tt = Math.ceil(engine.timeLeft)
          timeRef.current.textContent = `${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}`
        }
        if (delRef.current) delRef.current.textContent = `${engine.delivered}/${hudOrders.current}`
        if (botsRef.current) botsRef.current.textContent = String(engine.liveCount())
        if (kolRef.current) kolRef.current.textContent = String(engine.crashesLeft)
        if (now - worstAt > 60000) worstGap = 0
        if (jankRef.current) jankRef.current.textContent = String(Math.round(worstGap))
        if (fpsRefEl.current) fpsRefEl.current.textContent = String(f.value)
      }
      if (engine.phase !== phaseRef.current) {
        phaseRef.current = engine.phase
        setHudPhase(engine.phase)
      }
    }
    rafRef.current = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(rafRef.current)
  }, [screen, run])

  // HIDDEN TAB = AUTO-PAUSE (sim + clock freeze when the board cannot be
  // seen; Chrome suspends rAF in occluded/hidden pages — without this the
  // level clock would burn while the tab is in the background). Auto-resume
  // on return, but only if WE paused it (a manual P-pause stays paused).
  const visPausedRef = useRef(false)
  useEffect(() => {
    const onVis = () => {
      const en = engineRef.current
      if (!en) return
      if (document.hidden) {
        if (en.phase === 'running') {
          en.setPhase('paused')
          visPausedRef.current = true
        }
      } else if (visPausedRef.current) {
        visPausedRef.current = false
        if (en.phase === 'paused') en.setPhase('running')
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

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

  if (screen === 'menu' || screen === 'scores' || screen === 'settings' || screen === 'help' || screen === 'editor') {
    return (
      <>
      <FsButton />
      <Menus
        screen={screen}
        setScreen={setScreen}
        save={save}
        setSettings={setSettings}
        onPlayerName={(n) => {
          setSave((prev) => {
            const next = { ...prev, playerName: n.slice(0, 12) }
            persist(next)
            return next
          })
        }}
        onStart={(lvl) => startLevel(lvl, 0)}
        onContinue={() => startLevel(save.progress.level, save.progress.score)}
        onResetProgress={() => {
          if (window.confirm('Wyzerować punkty i pozycję kampanii? Odblokowane levele i wyniki zostają.')) {
            setSave(resetProgress())
            showToast('Progres wyzerowany — odblokowane levele zostają.')
          }
        }}
        onResetLevels={() => {
          setSave(resetLevels())
          showToast('Level i progres wyzerowane — gramy od A1.')
        }}
        onSaveBoard={(b) => {
          setSave((prev) => {
            const next = { ...prev, customBoards: [...prev.customBoards.filter((x) => x.name !== b.name), b] }
            persist(next)
            return next
          })
        }}
        onDeleteBoard={(nm) => {
          setSave((prev) => {
            const next = { ...prev, customBoards: prev.customBoards.filter((x) => x.name !== nm) }
            persist(next)
            return next
          })
        }}
        onImportBoards={(bs) => {
          setSave((prev) => {
            const merged = [...prev.customBoards.filter((x) => !bs.some((b) => b.name === x.name)), ...bs]
            const next = { ...prev, customBoards: merged.slice(0, 40) }
            persist(next)
            return next
          })
        }}
        onUnlockAll={() => {
          setSave((prev) => {
            const next = { ...prev, maxLevel: LEVEL_COUNT }
            persist(next)
            return next
          })
          showToast('Wszystkie poziomy odblokowane.')
        }}
        showToast={showToast}
        onCloseSettings={closeSettings}
      />
      </>
    )
  }

  return (
    <div className="app appGame">
      {/* WOZZLE HEADER: FIXED + TRANSPARENT over the board - takes NO layout
          space. Logo chip LEFT (exit to menu), control chips RIGHT
          (pause / restart / fullscreen / settings) exactly like wozzle.
          RESULTS on the transparent side strip under the logo. Audio lives
          ONLY in USTAWIENIA; the D-pad is a SETTING (default off). */}
      <div className="gameTop">
        <div className="gtLeft">
          <button className="chip gtLogo" onClick={backToMenu} title="MENU" aria-label="Menu">LOCOBOTS</button>
        </div>
        <div className="gtRight">
          <button
            className="chip"
            onClick={() => { const en = engineRef.current; if (en) en.phase === 'paused' ? en.setPhase('running') : en.setPhase('paused') }}
            title={hudPhase === 'paused' ? 'START' : 'PAUZA'}
            aria-label={hudPhase === 'paused' ? 'Start' : 'Pauza'}
          >
            {hudPhase === 'paused' ? '▶' : '⏸'}
          </button>
          <button className="chip" onClick={retryLevel} title="RESTART POZIOMU" aria-label="Restart poziomu">↻</button>
          <FsButton inline />
          <button className="chip" onClick={openSettings} title="USTAWIENIA" aria-label="Ustawienia">⚙</button>
        </div>
      </div>
      <div className="gameSide">
        {run && <span className="stat">POZIOM <b>{run.levelIdx1 > LEVEL_COUNT ? 'WŁASNY' : `${levelName(run.levelIdx1)} · ${run.levelIdx1}/${LEVEL_COUNT}`}</b></span>}
        <span className="stat">WYNIK <b ref={scoreRef} className={run && !run.scoring ? 'statTrain' : ''}>0</b></span>
        <span className="stat">CZAS <b ref={timeRef} className={save.settings.trainerTime ? 'statTimeInf' : ''}>{save.settings.trainerTime ? '∞' : '0:00'}</b></span>
        <span className="stat">KOLIZJE <b ref={kolRef}>0</b></span>
        <span className="stat">DOSTAWY <b ref={delRef}>0/1</b></span>
        <span className="stat">BOTY <b ref={botsRef}>0</b></span>
        {save.settings.showFps && (
          <span className="stat" title="najgorsza klatka w ostatnich 60 s">
            <b ref={fpsRefEl}>0</b> FPS · <b ref={jankRef}>0</b> ms
          </span>
        )}
      </div>
      <div className="stage" ref={stageRef}>
          <canvas className="gameCanvas"
            ref={canvasRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}

          />
          {save.settings.showDpad && hudPhase === 'running' && (
            <div className="dpadWrap"><DPad onMove={dpadMove} onToggle={dpadToggle} /></div>
          )}
          {hudPhase === 'paused' && (
            <div className="overlay"><div className="panelbox bigmsg"><h1>PAUZA</h1><button className="primary" onClick={() => engineRef.current?.setPhase('running')}>WRÓĆ DO GRY</button></div></div>
          )}
          {summary && hudPhase === 'levelclear' && (
            <div className="overlay">
              <div className="panelbox bigmsg">
                <h1>POZIOM ZALICZONY!</h1>
                <div className="score">{summary.total}</div>
                <p>
                  Punkty za dostawy: {summary.orderPoints}<br />
                  Punkty EXTRA: {summary.extraPoints}<br />
                  Bonus czasowy: {summary.timeBonus}<br />
                  Kara za zderzenia: {summary.crashPenalty > 0 ? `−${summary.crashPenalty}` : '0'}<br />
                  {run?.scoring ? 'Bonus za poziom: +500' : 'NO SCORING'}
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
                <h1>{gameOver.win ? 'KAMPANIA UKOŃCZONA!' : gameOver.newHigh ? 'NOWY REKORD!' : 'KONIEC GRY'}</h1>
                <div className="score">{gameOver.score}</div>
                <p>{gameOver.win ? 'Kampania ukończona — 108/108!' : engineRef.current?.overCause === 'crashes' ? 'Licznik kolizji spadł do zera.' : 'Czas minął.'}</p>
                {gameOver.scoredRun ? (
                  <p>Zapisano na liście: <b>{gameOver.savedNick}</b> — {gameOver.score}</p>
                ) : (
                  <p>Trening — bez listy wyników.</p>
                )}
                {gameOver.scoredRun ? (
                  <>
                    <button className="primary" onClick={restartRun}>OD NOWA</button>
                    {' '}<button onClick={backToMenu}>MENU</button>
                  </>
                ) : (
                  <>
                    <button className="primary" onClick={retryLevel}>JESZCZE RAZ</button>
                    {' '}<button onClick={backToMenu}>MENU</button>
                  </>
                )}
              </div>
            </div>
          )}
          {toast && <div className="toast">{toast}</div>}
        </div>
    </div>
  )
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

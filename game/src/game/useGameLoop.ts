/** THE MAIN GAME LOOP (moved verbatim from App.tsx): fixed 60Hz logic +
 *  interpolated render (60-240Hz displays), jank black-box ring, DOM HUD
 *  writes throttled to 4/s, phase changes only through React state.
 *  Everything arrives as REFS - the rAF closure must not depend on state. */
import { useEffect } from 'react'
import { TICK_MS, type Engine, type Phase } from './engine'
import { renderFrame, type RenderOpts } from './render'
import type { SaveData } from './storage'

export interface GameLoopDeps {
  screen: string
  run: unknown
  engineRef: { current: Engine | null }
  canvasRef: { current: HTMLCanvasElement | null }
  rafRef: { current: number }
  fpsRef: { current: { frames: number; last: number; value: number } }
  optsRef: { current: RenderOpts }
  scaleRef: { current: number }
  cursorRef: { current: { x: number; y: number } | null }
  hoverRef: { current: number }
  saveRef: { current: SaveData }
  phaseRef: { current: Phase }
  setHudPhase: (p: Phase) => void
  scoreRef: { current: HTMLElement | null }
  turboRef: { current: HTMLElement | null }
  timeRef: { current: HTMLElement | null }
  delRef: { current: HTMLElement | null }
  botsRef: { current: HTMLElement | null }
  kolRef: { current: HTMLElement | null }
  jankRef: { current: HTMLElement | null }
  fpsRefEl: { current: HTMLElement | null }
  hudOrders: { current: number }
}


export function useGameLoop(d: GameLoopDeps) {
  const { screen, run, engineRef, canvasRef, rafRef, fpsRef, optsRef, scaleRef, cursorRef, hoverRef, saveRef, phaseRef, setHudPhase, scoreRef, turboRef, timeRef, delRef, botsRef, kolRef, jankRef, fpsRefEl, hudOrders } = d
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
    // Keep a cheap 2-second rolling sample of every frame, not only severe
    // (>60ms) stalls. Run `locoPerf()` in DevTools to distinguish dropped RAFs
    // from an image-space CRT shimmer; the snapshot allocates only on demand.
    const PERF_N = 120
    const perfRing: { t: number; gap: number; step: number; draw: number; ticks: number; live: number; mode: string; crt: boolean; robotX: number; robotT: number; spriteX: number }[] = Array.from(
      { length: PERF_N },
      () => ({ t: 0, gap: 0, step: 0, draw: 0, ticks: 0, live: 0, mode: '', crt: false, robotX: 0, robotT: 0, spriteX: 0 }),
    )
    let perfI = 0
    ;(window as unknown as { locoPerf?: () => unknown }).locoPerf = () => perfRing
      .filter((r) => r.t > 0).sort((a, b) => a.t - b.t).map((r) => ({ ...r }))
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
      // Now: at most 8 logic ticks per rendered frame, the
      // excess backlog is DROPPED — on a slow/throttled machine the game
      // degrades into smooth slow-motion (exactly how the C64 behaves when
      // it misses its 50 Hz frame), never a teleport.
      // Keep the short end-of-level presentation in real time, not turbo time.
      const pace = engine.phase === 'running' ? engine.speedMultiplier : 1
      acc += dt * pace
      let tickN = 0
      let tStep = 0
      while (acc >= TICK_MS / 1000 && tickN < 8) {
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
      o.graphicsMode = saveRef.current.settings.graphicsMode
      if (o.crt) {
        o.crt.enabled = saveRef.current.settings.crtEnabled
        o.crt.antialiasing = saveRef.current.settings.crtAntialiasing
        o.crt.rasterWidth = saveRef.current.settings.crtRasterWidth
        o.crt.intensity = saveRef.current.settings.crtIntensity
        o.crt.colorMode = saveRef.current.settings.crtColorMode
      }
      o.showBoardCounter = true
      o.infiniteTime = engine.infiniteTime
      const d0 = performance.now()
      renderFrame(canvas, engine, alpha, o)
      const tDraw = performance.now() - d0
      const perf = perfRing[perfI]
      perfI = (perfI + 1) % PERF_N
      perf.t = now
      perf.gap = rawMs
      perf.step = tStep
      perf.draw = tDraw
      perf.ticks = tickN
      perf.live = engine.robots.length
      perf.mode = canvas.dataset.graphicsMode ?? ''
      perf.crt = !!o.crt?.enabled
      perf.robotX = 0
      perf.robotT = 0
      perf.spriteX = -1
      for (let i = 0; i < engine.robots.length; i++) {
        const robot = engine.robots[i]
        if (robot.dead) continue
        perf.robotX = robot.rpX
        perf.robotT = robot.t
        perf.spriteX = robot.c64SpriteX ?? -1
        break
      }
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
        if (turboRef.current) turboRef.current.textContent = String(engine.turboCount)
        if (timeRef.current) {
          const tt = Math.ceil(engine.timeLeft)
          timeRef.current.textContent = engine.infiniteTime ? '∞' : String(tt)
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
}

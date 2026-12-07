/** Board PREVIEW under the menu (moved verbatim from Menus.tsx): the selected
 *  board is built and rendered (fit like the game screen, centered) but NOT
 *  stepped - the game has NOT started until START. Follows the level SELECT. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Engine, type EngineEvents } from '../../game/engine'
import { renderFrame } from '../../game/render'

/**
 * Board PREVIEW under the menu: the selected board is built and rendered
 * (fit like the game screen, centered) but NOT stepped — the game has NOT
 * started until START. Follows the level SELECT dropdown.
 *
 * FULLSCREEN refit — the DIAGNOSTIC the user's report gave: exiting
 * fullscreen SHRINKS the board (the refit ran, correctly), entering NEVER
 * GROWS it — Firefox dispatches fullscreenchange while innerWidth/Height
 * STILL report the windowed viewport, so an immediate re-measure reads
 * STALE dims. Fix: defer the refit TWO FRAMES after the API's own event —
 * the UA has then applied the fullscreen viewport — and the commit re-runs
 * the layout effect which measures the settled truth and paints ONE
 * complete frame pre-paint (atomic; assets guaranteed by the boot loader).
 * The handler itself draws nothing. Plus: the old 1000px height cap is
 * GONE — the fixed-inset wrapper's height IS the viewport, and fullscreen
 * must fill the height EXACTLY like the editor does (the cap guarded the
 * old scrolled editor-card page; on a windowed screen the values are
 * identical, so nothing but the fullscreen fill changes).
 */
export function MenuBoard({ levelIdx1 }: { levelIdx1: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<Engine | null>(null)
  const [fitTick, setFitTick] = useState(0)
  // one preview engine per level, created PRE-PAINT (a layout effect runs
  // before the draw one below) and NEVER recreated by a refit
  useLayoutEffect(() => {
    const noop = () => {}
    const events: EngineEvents = { onDeliver: noop, onCrash: noop, onLevelClear: noop, onGameOver: noop, onTick: noop }
    // the engine is NEVER stepped: the preview goes through the REAL renderer
    // (renderFrame), so switch tiles ARE visible (dynamic layer) at their
    // initial states; no robots — the game starts only on START
    engineRef.current = new Engine(levelIdx1, 0, events, Math.random, { infiniteTime: true, scoring: false })
    return () => { engineRef.current = null }
  }, [levelIdx1])
  // fullscreen state change → refit with a SETTLED viewport (see above):
  // two rAFs, then a state bump; the layout effect does the only draw
  useEffect(() => {
    const bump = () => requestAnimationFrame(() => requestAnimationFrame(() => setFitTick((t) => t + 1)))
    document.addEventListener('fullscreenchange', bump)
    document.addEventListener('webkitfullscreenchange', bump)
    return () => {
      document.removeEventListener('fullscreenchange', bump)
      document.removeEventListener('webkitfullscreenchange', bump)
    }
  }, [])
  // the draw: PRE-PAINT (useLayoutEffect — runs before the browser paints,
  // so the canvas can never show up empty for a frame) and re-measures the
  // settled viewport on EVERY refit commit (mount, window resize, the
  // fullscreen remount) — the fresh-at-mount measurement pattern
  useLayoutEffect(() => {
    const canvas = ref.current
    const engine = engineRef.current
    if (!canvas || !engine) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    // the EDITOR's measurement: the VIEWPORT (window dims) — for a fixed
    // inset:0 wrapper these equal its clientWidth/Height in windowed mode
    // (identical scale), and after fullscreen they are the settled truth
    const availW = Math.max(200, window.innerWidth)
    // NO 1000px cap: the fixed-inset wrapper's height IS the viewport —
    // the cap guarded the old scrolled editor-card page; fullscreen must
    // fill the height EXACTLY like the editor (windowed screens: the old
    // cap sat above the viewport, so the windowed scale is unchanged)
    const availH = Math.max(200, window.innerHeight)
    const scale = Math.min(availW / engine.level.widthPx, availH / engine.level.heightPx, 6)
    try {
      renderFrame(canvas, engine, 0, { scale, cursor: null, hoverJunction: -1, showTargets: false })
    } catch (err) {
      console.error('MenuBoard render failed for level', levelIdx1, err)
    }
    // plain window resize (no fullscreen): state bump → the commit re-runs
    // THIS effect → one atomic pre-paint redraw, exactly the editor's route
    const onResize = () => setFitTick((t) => t + 1)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [levelIdx1, fitTick])
  return (
    <>
      <canvas ref={ref} className="menuBoard" />
    </>
  )
}

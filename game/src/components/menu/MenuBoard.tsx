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
 * FULLSCREEN refit — the pattern the user PROVED works: the editor "fills
 * the whole height after fullscreen" because it MEASURES FRESH AT MOUNT
 * (it is opened after the toggle, in the settled fullscreen viewport).
 * So the preview REMOUNTS its canvas when the fullscreen state changes
 * (the API's own event — the same one FsButton's working glyph runs on —
 * bumps a tick that is the canvas' key): the fresh mount measures the
 * settled viewport exactly like a freshly opened editor. The event handler
 * itself draws NOTHING; the single redraw happens pre-paint inside the
 * layout effect below — one complete frame, never empty/partial (assets
 * are guaranteed by the boot loader). No timers, no ResizeObserver.
 */
export function MenuBoard({ levelIdx1 }: { levelIdx1: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<Engine | null>(null)
  const [fitTick, setFitTick] = useState(0)
  const [fsTick, setFsTick] = useState(0)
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
  // fullscreen state change → remount the canvas (see the comment above).
  // The handler only bumps a tick — no measurement, no draw.
  useEffect(() => {
    const bump = () => setFsTick((t) => t + 1)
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
    const availH = Math.min(1000, Math.max(200, window.innerHeight))
    // cap: the preview canvas is absolutely positioned WITHOUT max-width —
    // an unclamped scale on a tall page made it wider than the card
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
  }, [levelIdx1, fitTick, fsTick])
  // key = fsTick: the fullscreen tick REMOUNTS the canvas node, so its
  // fresh mount measures the settled fullscreen viewport (the proven
  // pattern) and the layout effect paints it complete before the browser
  // shows it
  return (
    <>
      <canvas key={fsTick} ref={ref} className="menuBoard" />
    </>
  )
}

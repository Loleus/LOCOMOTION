/** Board PREVIEW under the menu (moved verbatim from Menus.tsx): the selected
 *  board is built and rendered (fit like the game screen, centered) but NOT
 *  stepped - the game has NOT started until START. Follows the level SELECT. */
import { useEffect, useRef, useState } from 'react'
import { Engine, type EngineEvents } from '../../game/engine'
import { renderFrame } from '../../game/render'

/**
 * Board PREVIEW under the menu: the selected board is built and rendered
 * (fit like the game screen, centered) but NOT stepped — the game has NOT
 * started until START. Follows the level SELECT dropdown.
 *
 * FULLSCREEN refit = the EDITOR'S OWN mechanism, 1:1 (BoardEditor.tsx — the
 * user's proven reference: "edytor dobrze sie zachowuje po fullscreen").
 * The editor does NOT use ResizeObserver / fullscreenchange / timers: a
 * window-resize listener bumps component STATE (its setVersion), the
 * re-render commits, and the draw effect re-measures THE VIEWPORT
 * (window.innerWidth/innerHeight) in a settled task — correct after the
 * fullscreen transition, no extra draw passes beyond the commit. Assets are
 * guaranteed complete by the boot loader (load-once), so every redraw is a
 * full frame: never a partial/brown board.
 */
export function MenuBoard({ levelIdx1 }: { levelIdx1: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<Engine | null>(null)
  const [fitTick, setFitTick] = useState(0)
  // one preview engine per level (the draw effect below reuses it; a resize
  // must NOT recreate it — the editor also keeps its engine persistent)
  useEffect(() => {
    const noop = () => {}
    const events: EngineEvents = { onDeliver: noop, onCrash: noop, onLevelClear: noop, onGameOver: noop, onTick: noop }
    // the engine is NEVER stepped: the preview goes through the REAL renderer
    // (renderFrame), so switch tiles ARE visible (dynamic layer) at their
    // initial states; no robots — the game starts only on START
    engineRef.current = new Engine(levelIdx1, 0, events, Math.random, { infiniteTime: true, scoring: false })
    return () => { engineRef.current = null }
  }, [levelIdx1])
  useEffect(() => {
    const canvas = ref.current
    const engine = engineRef.current
    if (!canvas || !engine) return
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3)
      // the EDITOR's measurement: the VIEWPORT (window dims) — for a fixed
      // inset:0 wrapper these equal its clientWidth/Height in windowed mode
      // (identical scale), and after fullscreen window dims are the settled
      // truth the editor itself relies on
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
    }
    draw()
    // the editor's refit: resize bumps state; the commit re-runs THIS effect,
    // which re-measures the (now settled) viewport and redraws atomically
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

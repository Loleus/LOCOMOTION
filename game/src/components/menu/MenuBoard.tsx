/** Board PREVIEW under the menu (moved verbatim from Menus.tsx): the selected
 *  board is built and rendered (fit like the game screen, centered) but NOT
 *  stepped - the game has NOT started until START. Follows the level SELECT. */
import { useEffect, useRef } from 'react'
import { Engine, type EngineEvents } from '../../game/engine'
import { renderFrame } from '../../game/render'

/**
 * Board PREVIEW under the menu: the selected board is built and rendered
 * (fit like the game screen, centered) but NOT stepped — the game has NOT
 * started until START. Follows the level SELECT dropdown.
 */
export function MenuBoard({ levelIdx1 }: { levelIdx1: number }) {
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
    // FULLSCREEN: same story as the game screen (50h21) — some browsers
    // deliver no settled resize/RO pass for element fullscreen, the preview
    // stays at the windowed scale ("fixed" board behind the menu card).
    // Refit on the fullscreen API's OWN event after the UA transition has
    // settled the layout (double-rAF + 200 ms belt).
    const refitSoon = () => requestAnimationFrame(() => requestAnimationFrame(draw))
    document.addEventListener('fullscreenchange', refitSoon)
    document.addEventListener('webkitfullscreenchange', refitSoon)
    const settleBelt = window.setTimeout(refitSoon, 200)
    return () => {
      window.removeEventListener('resize', draw)
      document.removeEventListener('fullscreenchange', refitSoon)
      document.removeEventListener('webkitfullscreenchange', refitSoon)
      window.clearTimeout(settleBelt)
    }
  }, [levelIdx1])
  return (
    <>
      <canvas ref={ref} className="menuBoard" />
    </>
  )
}

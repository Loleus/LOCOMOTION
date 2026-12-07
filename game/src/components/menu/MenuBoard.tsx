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
    // draw only when the computed scale ACTUALLY changed: every renderFrame
    // at a new scale resizes the backing store and re-bakes the static
    // layer, and a REDUNDANT one shows as a black-tile flash under the card
    // (the reverted 50h22 lesson: zero visible reloads — a changed frame is
    // composed atomically inside one renderFrame task, never half-drawn)
    let lastScale = -1
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3)
      const parent = canvas.parentElement
      if (!parent) return
      const availW = Math.max(200, parent.clientWidth)
      const availH = Math.min(1000, Math.max(200, parent.clientHeight))
      // cap: the preview canvas is absolutely positioned WITHOUT max-width —
      // an unclamped scale on a tall page made it wider than the card
      const scale = Math.min(availW / engine.level.widthPx, availH / engine.level.heightPx, 6)
      if (scale === lastScale) return
      lastScale = scale
      try {
        renderFrame(canvas, engine, 0, { scale, cursor: null, hoverJunction: -1, showTargets: false })
      } catch (err) {
        console.error('MenuBoard render failed for level', levelIdx1, err)
      }
    }
    draw()
    window.addEventListener('resize', draw)
    // FULLSCREEN like the game screen (the user's working reference: the
    // board under the menu must fill the height after fullscreen "jak
    // podczas gry"). The game refits because a ResizeObserver watches its
    // flex CONTAINER; the preview listened only to window resize, and
    // entering element fullscreen delivers no settled window-resize in some
    // browsers — the board stayed at the windowed scale. Observe the
    // fixed-inset .wwrap parent: the RO fires exactly when its box changes
    // size, and each callback is ONE atomic renderFrame. No timers, no
    // fullscreenchange redraws, no extra frames (50h22 revert lesson).
    const ro = new ResizeObserver(draw)
    if (canvas.parentElement) ro.observe(canvas.parentElement)
    return () => {
      window.removeEventListener('resize', draw)
      ro.disconnect()
    }
  }, [levelIdx1])
  return (
    <>
      <canvas ref={ref} className="menuBoard" />
    </>
  )
}

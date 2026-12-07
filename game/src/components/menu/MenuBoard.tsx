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
    window.addEventListener('resize', draw)
    // FULLSCREEN — the game screen's OWN mechanism (the working reference:
    // the game refits because a ResizeObserver watches its container). The
    // preview observes the fixed-inset .wwrap parent. The guard compares
    // the measured BOX, so the RO's initial callback (same box as the mount
    // draw) draws nothing, and a real box change — fullscreen on/off — is
    // exactly ONE atomic renderFrame. Assets are guaranteed loaded by the
    // boot loader (load-once), so the redraw is complete — never a partial
    // or brown frame. No timers, no fullscreenchange handlers.
    let lastW = -1
    let lastH = -1
    const drawIfBoxChanged = () => {
      const parent = canvas.parentElement
      if (!parent) return
      const w = parent.clientWidth
      const h = parent.clientHeight
      if (w === lastW && h === lastH) return
      lastW = w
      lastH = h
      draw()
    }
    drawIfBoxChanged()
    const ro = new ResizeObserver(drawIfBoxChanged)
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

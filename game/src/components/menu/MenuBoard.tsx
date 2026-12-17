/** Board PREVIEW under the menu: the selected board is built and rendered
 *  (fit like the game screen, centered) but NOT stepped — the game has NOT
 *  started until START. Follows the level SELECT dropdown. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Engine, type EngineEvents } from '../../game/engine'
import { C64_ACTIVE_HEIGHT, C64_ACTIVE_WIDTH, renderFrame, waitForC64Board } from '../../game/render'
import type { CrtShaderParams } from '../../game/render/crtShader'
import { perfStart, perfEnd } from '../../game/perfProbe'

type Props = { levelIdx1: number; graphicsMode: 'hd' | 'c64'; crt: CrtShaderParams }

export function MenuBoard({ levelIdx1, graphicsMode, crt }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<Engine | null>(null)
  const [fitTick, setFitTick] = useState(0)
  // one preview engine per level, created pre-paint and never recreated by a
  // refit; the engine is NEVER stepped — the preview goes through the REAL
  // renderer (renderFrame) so switch tiles are visible at their initial
  // states; no robots — the game starts only on START
  useLayoutEffect(() => {
    const noop = () => {}
    const events: EngineEvents = { onDeliver: noop, onCrash: noop, onLevelClear: noop, onGameOver: noop, onTick: noop }
    engineRef.current = new Engine(levelIdx1, 0, events, Math.random, { infiniteTime: true, scoring: false })
    return () => { engineRef.current = null }
  }, [levelIdx1])
  // The menu board is painted once, not every animation frame. If its native
  // C64 capture is still loading on the first paint, request one clean redraw
  // once that exact board is ready; otherwise the preview could stay on the
  // generic HD tile layer and look like an offset overlay for the whole visit.
  useEffect(() => {
    if (graphicsMode !== 'c64') return
    let active = true
    const boardName = engineRef.current?.level.name
    if (!boardName) return
    void waitForC64Board(boardName).then(() => {
      if (active) setFitTick((tick) => tick + 1)
    })
    return () => { active = false }
  }, [levelIdx1, graphicsMode])
  // the fullscreenchange event fires BEFORE the UA applies the fullscreen
  // viewport dims — the refit is deferred two frames so the measurement
  // below reads the settled viewport; this handler does the only state bump
  useEffect(() => {
    const bump = () => requestAnimationFrame(() => requestAnimationFrame(() => setFitTick((t) => t + 1)))
    document.addEventListener('fullscreenchange', bump)
    document.addEventListener('webkitfullscreenchange', bump)
    return () => {
      document.removeEventListener('fullscreenchange', bump)
      document.removeEventListener('webkitfullscreenchange', bump)
    }
  }, [])
  // pre-paint draw (useLayoutEffect — before the browser paints): measures
  // the viewport (the fixed-inset wrapper spans it) on every commit — mount,
  // window resize, fullscreen toggle — and paints ONE complete frame
  useLayoutEffect(() => {
    const canvas = ref.current
    const engine = engineRef.current
    if (!canvas || !engine) return
    const availW = Math.max(200, window.innerWidth)
    const availH = Math.max(200, window.innerHeight)
    const c64Screen = graphicsMode === 'c64' && /^[A-L][1-3]$/.test(engine.level.name)
    const fitWidth = c64Screen ? C64_ACTIVE_WIDTH : engine.level.widthPx
    const fitHeight = c64Screen ? C64_ACTIVE_HEIGHT : engine.level.heightPx
    const scale = Math.min(availW / fitWidth, availH / fitHeight, 6)
    const renderStartedAt = perfStart()
    try {
      renderFrame(canvas, engine, 0, {
        scale, cursor: null, hoverJunction: -1, graphicsMode, crt,
        showBoardCounter: true, infiniteTime: engine.infiniteTime,
      })
      perfEnd('menu.MenuBoard.render', renderStartedAt, `level=${engine.level.name}, mode=${graphicsMode}, scale=${scale.toFixed(3)}`)
    } catch (err) {
      perfEnd('menu.MenuBoard.render.failed', renderStartedAt, `level=${engine.level.name}`)
      console.error('MenuBoard render failed for level', levelIdx1, err)
    }
    const onResize = () => setFitTick((t) => t + 1)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [levelIdx1, fitTick, graphicsMode, crt.enabled, crt.antialiasing, crt.rasterWidth, crt.intensity, crt.colorMode, crt.palette])
  return (
    <div className="menuBoardViewport" data-graphics-mode={graphicsMode}>
      <div className="menuBoardSurface">
        <canvas ref={ref} className="menuBoard" />
      </div>
    </div>
  )
}

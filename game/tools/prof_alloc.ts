import { Engine } from '../src/game/engine'
import { renderFrame } from '../src/game/render'

;(globalThis as any).window = { devicePixelRatio: 1, addEventListener() {}, dispatchEvent() {} }
;(globalThis as any).Image = class { onload: any = null; src = ''; complete = false; naturalWidth = 0 }
const mkCtx = (): any => new Proxy({}, {
  get(_t, prop) {
    if (prop === 'canvas') return null
    if (prop === 'measureText') return () => ({ width: 10 })
    if (prop === 'createLinearGradient') return () => ({ addColorStop() {} })
    return () => undefined
  },
  set() { return true },
})
;(globalThis as any).document = { createElement(): any { return { width: 0, height: 0, style: {}, getContext: () => mkCtx() } } }

declare const gc: () => void

const e = new Engine(4, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const canvas: any = { width: 1346, height: 1077, style: {}, getContext: () => mkCtx() }
const opts = { scale: 4.7, cursor: null, hoverJunction: -1, showTargets: false }

gc()
const mem0 = (process.memoryUsage as any)?.heapUsed ?? 0
const SECONDS = 20
for (let s = 0; s < SECONDS; s++) {
  for (let f = 0; f < 60; f++) {
    for (let k = 0; k < 1; k++) e.step(1 / 60) // 60Hz logic (1 step per frame @60)
    renderFrame(canvas, e, 0.5, opts)
    if (s % 7 === 0 && f % 72 === 0) {
      const js = (e as any).level.junctions
      const v = js[Math.floor(Math.random() * js.length)].vertex
      e.toggleAt(v.px, v.py)
    }
  }
}
gc()
const mem1 = (process.memoryUsage as any)?.heapUsed ?? 0
console.log(`heap growth after forced GC over ${SECONDS}s of play: ${(mem1 - mem0) / 1024} KB`)
console.log('=> per-frame garbage ≈', ((mem1 - mem0) / 1024 / (SECONDS * 60)).toFixed(3), 'KB (should be ~0)')

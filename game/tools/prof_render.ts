// stub DOM canvas to profile renderFrame work
import { Engine } from '../src/game/engine'
import { renderFrame, invalidateStatic } from '../src/game/render'

const calls: Record<string, number> = {}
const mkCtx = (): any => new Proxy({}, {
  get(_t, prop) {
    if (prop === 'canvas') return null
    if (prop === 'measureText') return () => ({ width: 10 })
    if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} })
    if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) })
    return (...a: any[]) => { calls[prop as string] = (calls[prop as string] ?? 0) + 1 }
  },
  set() { return true },
})
const canvas: any = {
  width: 800, height: 600, style: {},
  getContext: () => mkCtx(),
}
;(globalThis as any).window = { devicePixelRatio: 1, addEventListener() {}, dispatchEvent() {} }
;(globalThis as any).Image = class { onload: any = null; src = ''; complete = false; naturalWidth = 0 }
;(globalThis as any).document = {
  createElement(): any {
    return {
      width: 0, height: 0, style: {},
      getContext: () => mkCtx(),
    }
  },
}

const e = new Engine(1, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
for (let t = 0; t < 400; t++) e.step(0.02)
invalidateStatic()
const t0 = Date.now()
const FRAMES = 600
for (let f = 0; f < FRAMES; f++) {
  e.step(0.02)
  renderFrame(canvas, e, 0.5, { scale: 2, cursor: null, hoverJunction: -1, showTargets: false })
}
const t1 = Date.now()
console.log(`${FRAMES} frames in ${t1 - t0} ms -> ${((t1 - t0) / FRAMES * 1000).toFixed(0)} us/frame (budget 16000)`)
const top = Object.entries(calls).sort((a, b) => b[1] - a[1]).slice(0, 12)
console.log('ctx calls per frame (top):', top.map(([k, v]) => `${k}:${(v / FRAMES).toFixed(0)}`).join(' '))

import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { buildLevel, LEVEL_COUNT } from '../src/game/level'
import { depotPlacement, drawStationDepots } from '../src/game/render/depot'

let created = 0
;(globalThis as any).document = { createElement: () => { created++; return createCanvas(1, 1) } }
assert.deepEqual(depotPlacement(1, 0), depotPlacement(-1, 0), 'horizontal directions share placement')
assert.deepEqual(depotPlacement(0, 1), depotPlacement(0, -1), 'vertical directions share placement')
assert.deepEqual(depotPlacement(1, 0), {x: 0, y: -8.15, angle: 0}, 'horizontal roof up, above track')
assert.deepEqual(depotPlacement(0, 1), {x: 8.15, y: 0, angle: Math.PI / 2}, 'vertical roof right, away from track')
let stations = 0
const sprites = new Set<unknown>()
const ctx = { save() {}, restore() {}, translate() {}, rotate() {}, drawImage(image: unknown, x: number, y: number, w: number, h: number) { sprites.add(image); assert.equal(w, 11.2); assert.equal(h, 6.3) } } as unknown as CanvasRenderingContext2D
for (let i = 0; i < LEVEL_COUNT; i++) {
  const level = buildLevel(i)
  drawStationDepots(ctx, level)
  for (const station of level.stations) {
    const v = station.vertex
    assert.equal(v.deg, 1, `${level.name} station ${station.letter}`)
    const e = v.edges[0], other = e.a === v ? e.b : e.a
    const p = depotPlacement(other.px - v.px, other.py - v.py)
    const hw = p.angle ? 3.15 : 5.6, hh = p.angle ? 5.6 : 3.15
    assert.ok(p.x - hw >= -12 && p.x + hw <= 12 && p.y - hh >= -12 && p.y + hh <= 12, `${level.name} depot outside tile`)
    assert.ok(v.px + p.x - hw >= 0 && v.px + p.x + hw <= level.widthPx && v.py + p.y - hh >= 0 && v.py + p.y + hh <= level.heightPx, `${level.name} depot outside board`)
    stations++
  }
}
assert.equal(created, 1, 'one sprite generated')
assert.equal(sprites.size, 1, 'all stations reuse the same sprite')
console.log(`One original-sized sprite, correct roof orientation at ${stations} stations across ${LEVEL_COUNT} levels`)

import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { buildLevel, LEVEL_COUNT } from '../src/game/level'
import { depotPosition, drawStationDepots } from '../src/game/render/depot'

let created = 0
;(globalThis as any).document = { createElement: () => { created++; return createCanvas(1, 1) } }
assert.deepEqual(depotPosition(1, 0), depotPosition(-1, 0), 'horizontal directions share position')
assert.deepEqual(depotPosition(0, 1), depotPosition(0, -1), 'vertical directions share position')
assert.ok(depotPosition(1, 0).y + 6.3 < 0, 'horizontal depot above track')
assert.ok(depotPosition(0, 1).x > 0, 'vertical depot to the right')
let stations = 0
const sprites = new Set<unknown>()
const ctx = { drawImage(image: unknown) { sprites.add(image) } } as unknown as CanvasRenderingContext2D
for (let i = 0; i < LEVEL_COUNT; i++) {
  const level = buildLevel(i)
  drawStationDepots(ctx, level)
  for (const station of level.stations) {
    const v = station.vertex
    assert.equal(v.deg, 1, `${level.name} station ${station.letter}`)
    const e = v.edges[0], other = e.a === v ? e.b : e.a
    const { x, y } = depotPosition(other.px - v.px, other.py - v.py)
    assert.ok(x >= -12 && x + 6.3 <= 12 && y >= -12 && y + 6.3 <= 12, `${level.name} depot outside tile`)
    assert.ok(v.px + x >= 0 && v.px + x + 6.3 <= level.widthPx && v.py + y >= 0 && v.py + y + 6.3 <= level.heightPx, `${level.name} depot outside board`)
    stations++
  }
}
assert.equal(created, 1, 'one sprite generated')
assert.equal(sprites.size, 1, 'all stations reuse the same sprite')
console.log(`One upright sprite, consistent placement at ${stations} stations across ${LEVEL_COUNT} levels`)

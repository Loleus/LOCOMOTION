import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { buildLevel, LEVEL_COUNT } from '../src/game/level'
import { drawTrackBed, STATION_BED_HALF_WIDTH } from '../src/game/render/trackBed'
import { DEPOT_WIDTH, depotPlacement } from '../src/game/render/depot'
import { drawStationPlatforms, platformAngle, platformStart, PLATFORM_ENTRY_REACH, PLATFORM_LETTER_REACH, PLATFORM_LENGTH, PLATFORM_WIDTH } from '../src/game/render/platform'

let created = 0
;(globalThis as any).document = { createElement: () => { created++; return createCanvas(1, 1) } }
assert.equal(PLATFORM_ENTRY_REACH, 24 * .8 / 2)
assert.equal(PLATFORM_LETTER_REACH, DEPOT_WIDTH / 2)
assert.equal(PLATFORM_LENGTH, PLATFORM_ENTRY_REACH + PLATFORM_LETTER_REACH)
for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
 const start=platformStart(dx,dy), end=start+PLATFORM_LENGTH
 const direction = dx || dy
 if(direction>0) { assert.equal(start,-DEPOT_WIDTH/2); assert.equal(end,PLATFORM_ENTRY_REACH) }
 else { assert.equal(start,-PLATFORM_ENTRY_REACH); assert.equal(end,DEPOT_WIDTH/2) }
}
assert.equal(STATION_BED_HALF_WIDTH, 5)
assert.equal(platformAngle(1, 0), platformAngle(-1, 0))
assert.equal(platformAngle(0, 1), platformAngle(0, -1))
let count = 0
const sprites = new Set<unknown>()
let angle = 0
const ctx = { save() {}, restore() {}, translate() {}, rotate(a: number) { angle = a }, drawImage(image: unknown, x: number, y: number, w: number, h: number) {
  sprites.add(image)
  assert.ok(x === -PLATFORM_LETTER_REACH || x === -PLATFORM_ENTRY_REACH); assert.equal(y, STATION_BED_HALF_WIDTH)
  assert.equal(w, PLATFORM_LENGTH); assert.equal(h, PLATFORM_WIDTH)
  assert.ok(angle === 0 || angle === Math.PI / 2)
}} as unknown as CanvasRenderingContext2D
for (let i = 0; i < LEVEL_COUNT; i++) {
  const level = buildLevel(i)
  drawStationPlatforms(ctx, level)
  const cv = createCanvas(level.widthPx * 2, level.heightPx * 2), g = cv.getContext('2d')
  g.scale(2, 2)
  drawTrackBed(g as unknown as CanvasRenderingContext2D, level, '#fff', 6.2, 10)
  for (const s of level.stations) {
    const v = s.vertex, e = v.edges[0], o = e.a === v ? e.b : e.a
    const dx = o.px - v.px, dy = o.py - v.py
    const horizontal = Math.abs(dx) >= Math.abs(dy)
    const start = platformStart(dx,dy), entry = horizontal ? dx : dy
    if(entry>0) { assert.equal(start,-DEPOT_WIDTH/2); assert.equal(start+PLATFORM_LENGTH,PLATFORM_ENTRY_REACH) }
    else { assert.equal(start,-PLATFORM_ENTRY_REACH); assert.equal(start+PLATFORM_LENGTH,DEPOT_WIDTH/2) }
    const depot = depotPlacement(dx, dy)
    if (horizontal) assert.equal(depot.y + 6.3 / 2, -STATION_BED_HALF_WIDTH)
    else assert.equal(depot.x - 6.3 / 2, STATION_BED_HALF_WIDTH)
    // Solid bed is symmetric and reaches the depot/platform inner edges.
    for (const off of [-4.5, 4.5]) {
      const x = Math.floor((v.px + (horizontal ? 0 : off)) * 2)
      const y = Math.floor((v.py + (horizontal ? off : 0)) * 2)
      assert.equal(g.getImageData(x, y, 1, 1).data[3], 255, `${level.name}: station bed at ${off}`)
    }
    assert.ok(PLATFORM_ENTRY_REACH <= 12 && STATION_BED_HALF_WIDTH + PLATFORM_WIDTH <= 12)
    count++
  }
}
assert.equal(created, 1)
assert.equal(sprites.size, 1)
console.log(`One reused shortened platform, unchanged entrance end and symmetric station bed checked at ${count} stations across ${LEVEL_COUNT} levels`)

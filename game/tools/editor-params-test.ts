import assert from 'node:assert/strict'
import { levelMeta, registerCustomLevel } from '../src/game/level'
import { paramsForLevel } from '../src/game/engine/types'
import { DEFAULT_CUSTOM_PARAMS, type CustomBoardParams } from '../src/game/storage'
import { c64DestinationGlyphVisible } from '../src/game/render/c64DestinationGlyph'

const raw = {
  name: 'U:PARAMS-TEST', W: 10, H: 8, tiles: [], edges: [],
  junctions: [], crossings: [], deadends: [], stations: [],
}
const configured: CustomBoardParams = {
  ...DEFAULT_CUSTOM_PARAMS,
  orders: 7,
  timePerOrder: 31,
  crashes: 4,
  maxRobots: 5,
  density: 'medium',
  speed: 'slow',
  destInfo: false,
}
const levelIdx1 = registerCustomLevel(raw, configured)
const meta = levelMeta(levelIdx1)
assert.equal(meta.orders, 7)
assert.equal(meta.time, 20 + 7 * 31, 'total time is the C64-style fixed allowance plus time per delivery')
assert.equal(meta.crashes, 4)
assert.equal(meta.maxRobots, 5)
assert.equal(meta.traffic, 2, 'medium density maps to the custom scheduler interval')
assert.equal(meta.speed, 0.35)
assert.equal(meta.destInfo, false)
assert.equal(c64DestinationGlyphVisible(false, 0), true,
  'the C64 source writes the destination glyph at birth even when the flag is off')
assert.equal(c64DestinationGlyphVisible(false, 80), true,
  'the glyph remains through the initial station hold')
assert.equal(c64DestinationGlyphVisible(false, 81), false,
  'the source cleanup removes the glyph on the first eligible update')
assert.equal(c64DestinationGlyphVisible(true, 81), true,
  'ZIEL-ANZEIGE AN preserves the glyph through source cleanup')
assert.deepEqual(paramsForLevel(levelIdx1), {
  orders: 7, time: 237, traffic: 2, maxRobots: 5, speed: 0.35, crashes: 4, tick: 0.02, destInfo: false,
})
console.log('Editor parameters ok: orders, per-order time, crashes, train cap, density, speed and destination display reach the game engine')

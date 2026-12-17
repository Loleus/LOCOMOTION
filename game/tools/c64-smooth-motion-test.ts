import assert from 'node:assert/strict'
import { c64TrainRenderCoordinate } from '../src/game/render/c64Train'

// At a slower 25 Hz source logic rate, a train remains at its last VIC write
// for multiple 60 Hz render frames unless the live render path uses the
// interpolated track position. These samples represent the two intervening
// RAFs between two source writes (1px/tick on a straight track).
const source = 40
const renderedBetweenWrites = [40 + 1 / 3, 40 + 2 / 3]
let previous = source
for (const interpolated of renderedBetweenWrites) {
  const actual = c64TrainRenderCoordinate(source, interpolated, true)
  assert.equal(actual, interpolated, 'positioned C64 train advances between VIC writes')
  assert.ok(actual > previous && actual < source + 1, 'inter-frame motion is monotonic and bounded by the next source step')
  previous = actual
}
assert.equal(c64TrainRenderCoordinate(41, 42.5, false), 41,
  'an unpositioned C64 sprite remains anchored to its source coordinate')
assert.equal(c64TrainRenderCoordinate(40, 40.5, true), 40.5,
  'the selector does not quantize fractional interpolated positions')
console.log('C64 train positions advance smoothly between source writes; unpositioned sprites stay source-anchored')

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { Engine } from '../src/game/engine/Engine'
import { sourceRobotRingByte } from '../src/game/engine/c64RandomMemory'
import { C64_PALETTE_RGB, c64TrainColor } from '../src/game/render/c64Train'

const original = spawnSync('python3', ['../tools/c64_palette_ring_transition_oracle.py'], { encoding: 'utf8', maxBuffer: 1024 * 1024 })
assert.equal(original.status, 0, original.stderr)
assert.equal(JSON.parse(original.stdout).length, 107, 'all original campaign transitions preserve a valid rotated ring')

const events = { onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {} }
const spawnFromSource = (engine: Engine) => (engine as unknown as {
  spawnRobotAt(home: number, destination: number): boolean
}).spawnRobotAt(0, 1)

// Source $6B93 starts at palette index 0, advances once per $6AE5 spawn,
// and the ring is not reset by the next original level initialization.
let sessionCount = 1
const first = new Engine(1, 0, events, () => 0.5, {
  sourceSpawnCount: sessionCount,
  onSourceSpawn: count => { sessionCount = count },
})
assert.equal(sourceRobotRingByte(0, sessionCount), 0x0f, 'one prior spawn leaves the old tail $0F at the ring head')
assert.equal(spawnFromSource(first), true)
assert.equal(first.robots.at(-1)?.c64PaletteIndex, 1, 'the next train uses the carried ring position')
assert.equal(c64TrainColor(1), C64_PALETTE_RGB[0x0f], 'the second source train uses old-tail palette index $0F')
assert.equal(first.sourceMaterializationCount, 2)
assert.equal(sessionCount, 2, 'materialization publishes the new session-wide count')

// A fresh Engine represents the next campaign level, while the live C64 ring
// remains where the previous level left it.
const next = new Engine(2, 0, events, () => 0.5, {
  sourceSpawnCount: sessionCount,
  onSourceSpawn: count => { sessionCount = count },
})
assert.equal(sourceRobotRingByte(0, sessionCount), 0x0e, 'next level keeps the source ring state intact')
assert.equal(spawnFromSource(next), true)
assert.equal(next.robots.at(-1)?.c64PaletteIndex, 2)
assert.equal(c64TrainColor(2), C64_PALETTE_RGB[0x0e], 'the next level continues with the source ring head')
assert.equal(next.sourceMaterializationCount, 3)
assert.equal(sessionCount, 3)

const expectedHeads = [1, 15, 14, 13, 10, 9, 8, 7, 6, 5, 4, 3, 2]
for (let count = 0; count < 52; count++) {
  assert.equal(sourceRobotRingByte(0, count), expectedHeads[count % 13])
  assert.equal(c64TrainColor(count), C64_PALETTE_RGB[expectedHeads[count % 13]])
}
console.log('C64 robot palette ring carries across Engine/level instances and rotates once per source materialization')

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { Engine } from '../src/game/engine/Engine'
import { C64_PALETTE_RGB, drawC64Train } from '../src/game/render/c64Train'

type SourceRow = {
  level: number
  divider: number
  birth: { animation: number }
  firstBody: { videoFramesAfterBirth: number; animation: number }
}
const source = spawnSync('python3', ['../tools/c64_spawn_visibility_oracle.py'], { encoding: 'utf8', maxBuffer: 1024 * 1024 })
assert.equal(source.status, 0, source.stderr)
const rows = JSON.parse(source.stdout) as SourceRow[]
assert.deepEqual(rows.map(r => [r.level, r.divider, r.birth.animation, r.firstBody.videoFramesAfterBirth, r.firstBody.animation]), [
  [1, 2, 0x34, 1, 0x20],
  [2, 2, 0x34, 1, 0x20],
  [3, 3, 0x34, 2, 0x20],
])

const events = { onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {} }
const engine = new Engine(1, 0, events, () => 0.5, {
  ghost: true,
  infiniteTime: true,
  trafficRaster: { low: 1, control: 0x1b },
  trafficRandomByte: () => 128,
})
engine.setPhase('running')
const spawn = (engine as unknown as {
  spawnRobotAt(home: number, destination: number): boolean
}).spawnRobotAt
assert.equal(spawn.call(engine, 0, 1), true)
const robot = engine.robots[0]
assert.equal(robot.c64BodyVisible, false, 'source $34 birth frame hides the locomotive body')
assert.ok((robot.holdT ?? 0) > 3, 'the body becomes visible while the source train is still held at its station')

const painted: Array<{ color: string; rect: number[] }> = []
const ctx = {
  fillStyle: '',
  fillRect(x: number, y: number, w: number, h: number) { painted.push({ color: this.fillStyle, rect: [x, y, w, h] }) },
} as unknown as CanvasRenderingContext2D
const render = () => drawC64Train(ctx, robot, 60, 108, 0, -1, true, robot.c64BodyVisible !== false)
const hasPixel = (rect: number[]) => painted.some(p => JSON.stringify(p.rect) === JSON.stringify(rect))
render()
assert.ok(hasPixel([72, 96, 2, 1]), 'the destination glyph remains visible alone in the birth frame')
assert.ok(!hasPixel([54, 95, 2, 1]), 'no body pixel is drawn in the blank $34 frame')

engine.step(0.02)
assert.equal(robot.c64BodyVisible, false, 'half an A1 logic period is not enough to advance the source frame')
engine.step(0.02)
assert.equal(robot.c64BodyVisible, true, 'the body appears on the next source movement tick')
assert.ok((robot.holdT ?? 0) > 3, 'showing the body does not wait out the 80-tick station hold')
painted.length = 0
render()
assert.ok(hasPixel([54, 95, 2, 1]), 'the body appears at the source anchor after the first path step')
assert.ok(hasPixel([72, 96, 2, 1]), 'the destination glyph stays in its source lane')
assert.equal(painted.find(p => JSON.stringify(p.rect) === JSON.stringify([72, 96, 2, 1]))?.color, C64_PALETTE_RGB[1], 'the glyph keeps the source shared-color pixel')

console.log('C64 birth frame $34 shows only its destination glyph; source frame $20 body appears on the next divider-gated movement tick')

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

// In this controlled original A1 trace, the target changes after the station
// warning starts. $6AE5 materializes using the then-current global target.
type SchedulerFrame = [number[][], number, number, number, number, number[], number[], number, number, number, number, number]
const scheduler = spawnSync('python3', ['../tools/c64_campaign_spawner_oracle.py', '--level', '1', '--frames', '1200', '--seed', '8', '--include-home'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
assert.equal(scheduler.status, 0, scheduler.stderr)
const schedule = (JSON.parse(scheduler.stdout) as { trace: SchedulerFrame[] }[])[0]
let previousWarnings = Array(3).fill(0) as number[]
const destinationAtWarning = new Map<number, number>()
const changedDuringWarning: { warningDestination: number; trainDestination: number; globalAtBirth: number }[] = []
for (const frame of schedule.trace) {
  const [created, , globalDestination, , , , warnings] = frame
  for (let station = 0; station < warnings.length; station++) {
    if (previousWarnings[station] === 0 && warnings[station] > 0)
      destinationAtWarning.set(station, globalDestination)
  }
  for (const [, trainDestination, home] of created) {
    if (destinationAtWarning.has(home)) {
      changedDuringWarning.push({ warningDestination: destinationAtWarning.get(home)!, trainDestination, globalAtBirth: globalDestination })
      destinationAtWarning.delete(home)
    }
  }
  previousWarnings = warnings
}
assert.deepEqual(changedDuringWarning[0], { warningDestination: 0, trainDestination: 1, globalAtBirth: 1 },
  'controlled A1 warning starts aimed at A but the born train/glyph uses current B target')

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
assert.equal(robot.destLetter, 'B', 'controlled A1 materialization uses the current B destination')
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
assert.ok(hasPixel([70, 96, 2, 1]) && hasPixel([72, 96, 2, 1]), 'the destination-B top row is visible alone in the birth frame')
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

console.log('C64 birth frame $34 shows only its destination glyph; $6AE5 uses the then-current target after warnings; source frame $20 body appears on the next divider-gated movement tick')

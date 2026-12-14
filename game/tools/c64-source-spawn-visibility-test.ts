import assert from 'node:assert/strict'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { resolve } from 'node:path'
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

// Full source IRQ captures expose a separate initialization stage: the
// materialization IRQ writes the glyph RAM while VIC X/Y are still zero, so
// there is no train at the station yet. The following IRQ projects X/Y and
// exposes only the destination glyph; the body remains blank until $750E.
async function sourceSpritePixels(capture: string): Promise<[number, number][]> {
  const image = await loadImage(resolve(process.cwd(), `../tools/visuals/c64-game-first-natural-train-${capture}.png`))
  const canvas = createCanvas(image.width, image.height)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0)
  const data = ctx.getImageData(0, 0, image.width, image.height).data
  const pixels: [number, number][] = []
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    if (x >= 11 && x <= 17 && y >= 8 && y <= 20) continue // source mouse cursor
    const offset = (y * image.width + x) * 4
    if (data[offset + 3] && (data[offset] || data[offset + 1] || data[offset + 2])) pixels.push([x, y])
  }
  return pixels
}
const birthIrqSpritePixels = await sourceSpritePixels('first-irq-sprites')
const positionedSpritePixels = await sourceSpritePixels('first-visible-sprites')
assert.equal(birthIrqSpritePixels.length, 0, 'source birth IRQ shows no sprite at the station before VIC X/Y projection')
assert.equal(positionedSpritePixels.length, 24, 'next source IRQ exposes only the 24-pixel destination glyph')
assert.deepEqual([
  Math.min(...positionedSpritePixels.map(([x]) => x)), Math.max(...positionedSpritePixels.map(([x]) => x)),
  Math.min(...positionedSpritePixels.map(([, y]) => y)), Math.max(...positionedSpritePixels.map(([, y]) => y)),
], [118, 123, 96, 101])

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
assert.equal(robot.c64SpritePositioned, false, '$6AE5 has not yet been followed by the next-IRQ $7283 VIC X/Y projection')
assert.equal(robot.c64SpriteFrame, 0x34, '$6AE5 selects the blank source animation before the first $750E tick')
assert.equal(robot.c64BodyVisible, false, 'source $34 birth frame hides the locomotive body')
assert.ok((robot.holdT ?? 0) > 3, 'the body becomes visible while the source train is still held at its station')

const painted: Array<{ color: string; rect: number[] }> = []
const ctx = {
  fillStyle: '',
  fillRect(x: number, y: number, w: number, h: number) { painted.push({ color: this.fillStyle, rect: [x, y, w, h] }) },
} as unknown as CanvasRenderingContext2D
const render = () => drawC64Train(ctx, robot, 60, 108, 0, -1,
  robot.c64SpritePositioned !== false,
  robot.c64SpritePositioned !== false && robot.c64BodyVisible !== false)
const hasPixel = (rect: number[]) => painted.some(p => JSON.stringify(p.rect) === JSON.stringify(rect))
render()
assert.equal(painted.length, 0, 'the birth IRQ writes sprite RAM but the port must not place the glyph before VIC X/Y are initialized')

engine.step(0.02)
assert.equal(robot.c64SpritePositioned, true, 'the next PAL IRQ performs the source $7283 VIC X/Y projection')
assert.equal(robot.c64SpriteFrame, 0x34, 'position projection does not invent a body frame before $750E')
assert.equal(robot.c64BodyVisible, false, 'sprite is positioned but still has source blank frame $34')
painted.length = 0
render()
assert.ok(hasPixel([70, 96, 2, 1]) && hasPixel([72, 96, 2, 1]), 'the next-IRQ frame shows only the destination-B glyph')
assert.ok(!hasPixel([54, 95, 2, 1]), 'no body pixel is drawn in the blank $34 frame')

engine.step(0.02)
assert.equal(robot.c64BodyVisible, false, 'the source $750E update is not yet in the VIC-visible sprite RAM')
assert.equal(robot.c64SpriteFrame, 0x34, 'the prior blank frame remains visible until the next PAL IRQ')
assert.equal(robot.c64SpritePendingFrame, 0x20, 'the first $750E path step queues the northbound source bitmap')
assert.ok((robot.holdT ?? 0) > 3, 'the source body-frame update happens during the station hold')
painted.length = 0
render()
assert.ok(!hasPixel([54, 95, 2, 1]), 'the body does not appear before the next source sprite-builder IRQ')

engine.step(0.02)
assert.equal(robot.c64BodyVisible, true, 'the following PAL IRQ exposes the updated active sprite bytes')
assert.equal(robot.c64SpriteFrame, 0x20, 'the next IRQ commits the pending northbound source bitmap')
painted.length = 0
render()
assert.ok(hasPixel([54, 95, 2, 1]), 'the body appears at the source anchor after the sprite-builder IRQ')
assert.ok(hasPixel([72, 96, 2, 1]), 'the destination glyph stays in its source lane')
assert.equal(painted.find(p => JSON.stringify(p.rect) === JSON.stringify([72, 96, 2, 1]))?.color, C64_PALETTE_RGB[1], 'the glyph keeps the source shared-color pixel')

// Between source logic IRQs, HD simulation has already interpolated more than
// half a C64 pixel. Keep the C64 sprite at the last VIC X/Y until the following
// IRQ writes $D000/$D001; otherwise the glyph/body moves a PAL frame early.
robot.holdT = 0
const vicBeforeStep: [number, number] = [robot.c64SpriteX!, robot.c64SpriteY!]
engine.step(0.03)
const interpolatedPosition = [
  robot.from.px + (robot.to.px - robot.from.px) * robot.t,
  robot.from.py + (robot.to.py - robot.from.py) * robot.t,
]
assert.deepEqual([robot.c64SpriteX, robot.c64SpriteY], vicBeforeStep, 'VIC coordinates remain latched between divider ticks')
assert.notDeepEqual([Math.round(interpolatedPosition[0]), Math.round(interpolatedPosition[1])], vicBeforeStep,
  'test interval crosses the port’s former early pixel transition')
engine.step(0.01)
assert.notDeepEqual([robot.c64SpriteX, robot.c64SpriteY], vicBeforeStep, 'following PAL frame commits the position queued by $750E')

console.log('C64 train init/motion: birth IRQ hidden before $7283; $750E updates queue until the following sprite-builder IRQ')

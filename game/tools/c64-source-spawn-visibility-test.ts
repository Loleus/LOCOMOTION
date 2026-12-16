import assert from 'node:assert/strict'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { Engine } from '../src/game/engine/Engine'
import { C64_TRAIN_FRAMES, C64_TRAIN_RENDER_FRAMES, drawC64Train } from '../src/game/render/c64Train'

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

// Re-run the authentic scheduler rather than spawning in between video frames:
// the birth IRQ occurs inside the PAL frame loop, after movement. In the source,
// that produces no sprite at birth or +1 IRQ, glyph only at +2, and the body at
// +3. This is the critical phase for the two white $20 pixels above/left of the
// goal glyph: they belong to the body row, not to the glyph.
const phaseEngine = new Engine(1, 0, events, () => 0.5, {
  ghost: true,
  infiniteTime: true,
  trafficRaster: { low: 1, control: 0x1b },
  trafficRandomByte: () => 128,
  trafficBootstrapRaw: true,
})
phaseEngine.setPhase('running')
let birthFrame = -1
let glyphOnlyRaster: Uint8ClampedArray | undefined
let glyphOnlyPositioned = false
let glyphOnlyBodyVisible = false
let glyphOnlyFrame: number | undefined
let phaseRobotForRaster: (typeof phaseEngine.robots)[number] | undefined
for (let frame = 1; frame <= 320; frame++) {
  phaseEngine.step(0.02)
  if (birthFrame < 0 && phaseEngine.robots.length) birthFrame = frame
  const newborn = phaseEngine.robots[0]
  if (!newborn) continue
  const elapsed = frame - birthFrame
  if (elapsed <= 1) {
    assert.equal(newborn.c64SpritePositioned, false, `source birth/+1 frame ${elapsed} must not yet project VIC X/Y`)
    assert.equal(newborn.c64BodyVisible, false, `source birth/+1 frame ${elapsed} must not expose body bytes`)
  } else if (elapsed === 2) {
    assert.equal(newborn.c64SpritePositioned, true, 'source IRQ +2 projects the train and destination glyph')
    assert.equal(newborn.c64BodyVisible, false, 'source IRQ +2 still has only glyph bytes in sprite RAM')
    assert.equal(newborn.c64SpriteFrame, 0x34, 'source glyph-only pose retains the blank body frame')
    phaseRobotForRaster = newborn
    glyphOnlyPositioned = newborn.c64SpritePositioned !== false
    glyphOnlyBodyVisible = newborn.c64BodyVisible !== false
    glyphOnlyFrame = newborn.c64SpriteFrame
    const raster = createCanvas(320, 200), rasterCtx = raster.getContext('2d')
    drawC64Train(rasterCtx as unknown as CanvasRenderingContext2D, newborn,
      108, 108, 1, 0, glyphOnlyPositioned, glyphOnlyPositioned && glyphOnlyBodyVisible, glyphOnlyFrame)
    glyphOnlyRaster = rasterCtx.getImageData(0, 0, 320, 200).data
  } else if (elapsed === 3) {
    assert.equal(newborn.c64BodyVisible, true, 'source IRQ +3 is the first body-visible pose')
    assert.equal(newborn.c64SpriteFrame, 0x20, 'the first copied body frame is the source $20 bitmap')
  }
}
assert.equal(birthFrame, 317, 'deterministic source scheduler birth aligns with the source IRQ trace')
const phaseRobot = phaseEngine.robots[0]
assert.equal(phaseRobot.c64BodyVisible, true)

// At the source glyph-only phase, rendering a northbound train at B must add
// exactly the destination letter. The raw FLT `$C875` table has `$3C` in
// frame `$20` byte 0, but the live `[I]` VICE capture has source byte
// `$0800=$00`; use that captured source frame for rendering, not a pixel mask.
const phaseCanvas = createCanvas(128, 128), phaseCtx = phaseCanvas.getContext('2d')
const paintPhase = (bodyVisible: boolean, sourceFrame: number) => {
  phaseCtx.clearRect(0, 0, 128, 128)
  drawC64Train(phaseCtx as unknown as CanvasRenderingContext2D, phaseRobot,
    60, 108, 0, -1, true, bodyVisible, sourceFrame)
  return phaseCtx.getImageData(0, 0, 128, 128).data
}
const visiblePixels = (rgba: Uint8ClampedArray, width: number, height: number): [number, number][] => {
  const points: [number, number][] = []
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (rgba[(y * width + x) * 4 + 3]) points.push([x, y])
  }
  return points
}
assert.ok(glyphOnlyRaster && phaseRobotForRaster, 'captured the live Engine raster state at source IRQ +2')
assert.equal(glyphOnlyPositioned, true)
assert.equal(glyphOnlyBodyVisible, false)
assert.equal(glyphOnlyFrame, 0x34)
const naturalGlyphOnlyPixels = await sourceSpritePixels('first-visible-sprites')
const liveGlyphOnlyPixels = visiblePixels(glyphOnlyRaster, 320, 200)
assert.deepEqual(liveGlyphOnlyPixels, naturalGlyphOnlyPixels,
  'live Engine IRQ +2 must match the natural source glyph-only sprite layer pixel-for-pixel')

const glyphOnlyAtB = paintPhase(false, 0x34)
const bodyVisibleAtB = paintPhase(true, 0x20)
const glyphOnlyAtBPixels = visiblePixels(glyphOnlyAtB, 128, 128)
const bodyVisibleAtBPixels = visiblePixels(bodyVisibleAtB, 128, 128)
const topBodyPair = ([x, y]: [number, number]) => y === 95 && x >= 54 && x <= 57
assert.equal(glyphOnlyAtBPixels.length, 24, `source IRQ +2 at B contains only the 24-pixel goal glyph; got ${JSON.stringify(glyphOnlyAtBPixels.slice(0, 4))}`)
assert.equal(C64_TRAIN_FRAMES['20'][0], 0x3c, 'preserve the raw FLT frame extraction for provenance')
assert.equal(C64_TRAIN_RENDER_FRAMES['20'][0], 0x00, 'use the captured VICE [I] source byte at $0800 in rendered frame $20')
assert.deepEqual(C64_TRAIN_RENDER_FRAMES['20'].slice(1), C64_TRAIN_FRAMES['20'].slice(1), 'VICE capture differs from FLT extraction only at frame byte 0')
const leakedPairs = bodyVisibleAtBPixels.filter(topBodyPair)
assert.equal(leakedPairs.length, 0, 'captured VICE [I] frame $20 has a blank first byte; render the source bytes rather than FLT art')
assert.ok(!glyphOnlyAtBPixels.some(topBodyPair),
  'the glyph-only pose has no detached white pixels above/left of the destination letter')

console.log('C64 birth phase matches the original [I] VICE capture: exact glyph-only sprite at +2; no FLT-only white pixels when frame $20 becomes visible at +3')

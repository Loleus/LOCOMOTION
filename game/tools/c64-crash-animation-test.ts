import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createCanvas} from '@napi-rs/canvas'
import {createC64CrashSprite, setC64CrashDirections, tickC64CrashSprite} from '../src/game/engine/c64CrashAnimation'
import {Engine} from '../src/game/engine/Engine'
import type {Robot} from '../src/game/engine/types'
import {C64_PALETTE_RGB, C64_TRAIN_FRAMES, C64_TRAIN_RENDER_FRAMES, c64TrainColor, drawC64CrashTrain, drawC64CrashTrainAtScale} from '../src/game/render/c64Train'

type Trace = {tick:number;frame:number[];x:number[];y:number[];directions:number[];states:number[]}
type Case = {randomLowBits:number;directions:number[];trace:Trace[]}
const cases = JSON.parse(execFileSync('python3', ['../tools/c64_crash_animation_oracle.py'], {encoding:'utf8'})) as Case[]
assert.equal(cases.length, 4, 'exercise all four low-bit outcomes from original $71F1')
for (const source of cases) {
  const sprites = [createC64CrashSprite(80, 80, 0), createC64CrashSprite(80, 80, 1)] as const
  setC64CrashDirections(sprites, source.randomLowBits)
  assert.deepEqual(sprites.map(sprite => sprite.direction), source.directions, '$70CF must select its paired opposite directions from $7176/$717A')
  for (const expected of source.trace) {
    const alive = sprites.map(tickC64CrashSprite)
    assert.deepEqual(sprites.map(sprite => sprite.frame), expected.frame, `$7053 frame at tick ${expected.tick}`)
    assert.deepEqual(sprites.map(sprite => sprite.x), expected.x, `$7053 x movement at tick ${expected.tick}`)
    assert.deepEqual(sprites.map(sprite => sprite.y), expected.y, `$7053 y movement at tick ${expected.tick}`)
    assert.deepEqual(sprites.map(sprite => sprite.direction), expected.directions, `$7053 direction retention at tick ${expected.tick}`)
    assert.deepEqual(sprites.map(sprite => alive.every(Boolean) ? 3 : 1), expected.states, `$7053 slot lifetime at tick ${expected.tick}`)
  }
}

// The display port must consume the source 24x21 frame bytes as hard VIC
// colors, including transparent pairs; it must not rotate or smooth them.
const trainRgb = c64TrainColor(5)
const c64Color = (code:number) => code === 0 ? null : code === 1 ? C64_PALETTE_RGB[0] : code === 2 ? trainRgb : C64_PALETTE_RGB[1]
const initialFrame = C64_TRAIN_RENDER_FRAMES['20']
assert.equal(C64_TRAIN_FRAMES['20'][0], 0x3c, 'raw FLT extraction retains its first-frame byte for provenance')
assert.equal(initialFrame[0], 0x00, 'collision frame $20 uses the first byte captured from VICE source RAM $0800')
const initialCanvas = createCanvas(56, 52), initialCtx = initialCanvas.getContext('2d')
const initialSprite = createC64CrashSprite(28, 26, 5)
initialSprite.previousX = initialSprite.x
initialSprite.previousY = initialSprite.y
drawC64CrashTrain(initialCtx as unknown as CanvasRenderingContext2D, initialSprite)
const initialPixels = initialCtx.getImageData(0, 0, 56, 52).data
for (let row = 0; row < 21; row++) for (let column = 0; column < 24; column++) {
  const packed = initialFrame[row * 3 + Math.floor(column / 8)]
  const code = (packed >> (6 - 2 * Math.floor((column % 8) / 2))) & 3
  const expected = c64Color(code)
  const at = ((26 - 10 + row) * 56 + 28 - 8 + column) * 4
  assert.deepEqual(Array.from(initialPixels.slice(at, at + 4)), expected ? [...expected.slice(1).match(/.{2}/g)!.map(v => parseInt(v, 16)), 255] : [0, 0, 0, 0], `captured VICE collision frame $20 pixel ${column},${row}`)
}
assert.ok(Array.from({length: 4}, (_, i) => initialPixels[((26 - 10) * 56 + 28 - 8 + 2 + i) * 4 + 3]).every(alpha => alpha === 0),
  'the first collision frame must not emit the four FLT-only white pixels')

const frame = C64_TRAIN_FRAMES['21']
const canvas = createCanvas(56, 52), ctx = canvas.getContext('2d')
const sprite = createC64CrashSprite(28, 26, 5)
sprite.frame = 0x21
sprite.previousX = sprite.x
sprite.previousY = sprite.y
drawC64CrashTrain(ctx as unknown as CanvasRenderingContext2D, sprite)
const pixels = ctx.getImageData(0, 0, 56, 52).data
for (let row = 0; row < 21; row++) for (let column = 0; column < 24; column++) {
  const packed = frame[row * 3 + Math.floor(column / 8)]
  const code = (packed >> (6 - 2 * Math.floor((column % 8) / 2))) & 3
  const expected = c64Color(code)
  const at = ((26 - 10 + row) * 56 + 28 - 8 + column) * 4
  assert.deepEqual(Array.from(pixels.slice(at, at + 4)), expected ? [...expected.slice(1).match(/.{2}/g)!.map(v => parseInt(v, 16)), 255] : [0, 0, 0, 0], `source VIC frame $21 pixel ${column},${row}`)
}
const crashStartCanvas = createCanvas(112, 104), crashBetweenCanvas = createCanvas(112, 104)
sprite.direction = 0x02
drawC64CrashTrainAtScale(crashStartCanvas.getContext('2d') as unknown as CanvasRenderingContext2D, sprite, 2, 2, 0)
drawC64CrashTrainAtScale(crashBetweenCanvas.getContext('2d') as unknown as CanvasRenderingContext2D, sprite, 2, 2, 0.5)
const crashStartPixels = crashStartCanvas.getContext('2d').getImageData(0, 0, 112, 104).data
const crashBetweenPixels = crashBetweenCanvas.getContext('2d').getImageData(0, 0, 112, 104).data
for (let y = 0; y < 104; y++) for (let x = 0; x < 112; x++) {
  const expected = x > 0 ? crashStartPixels.slice((y * 112 + x - 1) * 4, (y * 112 + x) * 4) : [0, 0, 0, 0]
  const actual = crashBetweenPixels.slice((y * 112 + x) * 4, (y * 112 + x + 1) * 4)
  assert.deepEqual(Array.from(actual), Array.from(expected), 'fractional PAL recoil moves one crisp output pixel at 2x backing scale')
}
const events = {onDeliver(){}, onCrash(){}, onTick(){}, onLevelClear(){}, onGameOver(){}}
const engine = new Engine(1, 0, events, () => 0.8, {c64CollisionGeometry:true, infiniteTime:true})
engine.sourceTrafficEnabled = false
assert.ok(engine.spawnRobot())
const first = engine.robots[0]
const second = {...first, id:first.id + 1}
engine.robots.push(second)
const internals = engine as unknown as {crash(a:Robot,b:Robot):void}
internals.crash(first, second)
assert.equal(first.dead && second.dead, true, 'a C64 collision removes both moving trains before crash sprites render')
assert.equal(engine.c64CrashSprites.length, 2, 'a real campaign collision queues both source sprites')
assert.deepEqual(engine.c64CrashSprites.map(sprite => sprite.frame), [0x20, 0x20], 'the immediate collision render begins on corrected source frame $20')
engine.setPhase('running')
engine.step(0.01)
assert.ok(Math.abs(engine.c64RenderTickFraction() - 0.25) < 1e-9, 'renderer exposes fractional progress within the 25 Hz PAL logic interval')
assert.ok(Math.abs(engine.c64RenderTickFraction(1) - (0.25 + 25 / 60)) < 1e-9, 'render alpha projects PAL progress from the 60 Hz simulation step')
engine.step(0.03)
assert.deepEqual(engine.c64CrashSprites.map(sprite => sprite.frame), [0x21, 0x21], 'production engine starts source animation on its first logic tick')
assert.deepEqual(engine.c64CrashSprites.map(sprite => sprite.direction), [0x09, 0x06], 'production collision uses a paired opposite recoil')
for (let tick = 1; tick < 32; tick++) engine.step(0.04)
assert.equal(engine.c64CrashSprites.length, 0, 'production renderer state expires with the original 32-tick sprite lifetime')
console.log(`C64 crash direction, opposite recoil, frame loop, 32-tick lifetime, production wiring, and VIC pixels match original 6502 for ${cases.length} RNG outcomes`)

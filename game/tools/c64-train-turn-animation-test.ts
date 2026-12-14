import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createCanvas} from '@napi-rs/canvas'
import {C64_PALETTE_RGB, C64_TRAIN_FRAMES, C64_TRAIN_RENDER_FRAMES, C64_TRAIN_GLYPHS, c64TrainColor, c64TrainFrameForCurve, c64TrainFrameForHeading, drawC64Train} from '../src/game/render/c64Train'
import {projectRobotOnCurve} from '../src/game/render/robotPath'

type TraceRow = {
  tile: number
  entry: number
  frameSequence: number[]
  steps: [number, number][]
  diagonalTicks: number
}

const traces = JSON.parse(execFileSync('python3', ['../tools/c64_tile_trace_oracle.py'], {encoding: 'utf8'})) as TraceRow[]
// Every original curve script, not just one board/tile example for each turn.
// The ROM writes a frame byte every tick, including repeated authored frames.
const curveTraces = traces.filter(trace => trace.diagonalTicks > 0)
assert.equal(curveTraces.length, 24, 'all 24 source curve entries must be covered')
const direction = ([x,y]: [number,number]) => Math.abs(x) > Math.abs(y) ? (x < 0 ? 'W' : 'E') : (y < 0 ? 'N' : 'S')
const directionVector: Record<string, [number, number]> = {E:[1,0],W:[-1,0],N:[0,-1],S:[0,1]}
const coveredTurns = new Set<string>()
let comparedFrames = 0
let canonicalNaturalProgress: number[] | undefined
for (const trace of curveTraces) {
  const {tile, entry} = trace
  const firstStep = trace.steps.find(([dx, dy]) => dx !== 0 || dy !== 0)
  const lastStep = [...trace.steps].reverse().find(([dx, dy]) => dx !== 0 || dy !== 0)
  assert.ok(firstStep && lastStep, `source tile ${tile}, entry ${entry} must move`)
  const incoming = direction(firstStep), outgoing = direction(lastStep)
  coveredTurns.add(`${incoming}>${outgoing}`)
  assert.equal(trace.frameSequence.length, 15, `source tile ${tile}, entry ${entry} is a 15-tick turn script`)
  const incomingVector = directionVector[incoming], outgoingVector = directionVector[outgoing]
  let alongIncoming = 0, alongOutgoing = 0
  const sourcePositionProgress = trace.steps.map(([dx, dy]) => {
    alongIncoming += dx * incomingVector[0] + dy * incomingVector[1]
    alongOutgoing += dx * outgoingVector[0] + dy * outgoingVector[1]
    // The source's cardinal/diagonal steps lie on the same quarter-circle;
    // invert its local position into the port's `curvePoint` parameter.
    return 2 * Math.atan2(alongIncoming, 12 - alongOutgoing) / Math.PI
  })
  if (!canonicalNaturalProgress) canonicalNaturalProgress = sourcePositionProgress
  else sourcePositionProgress.forEach((progress, tick) => assert.ok(
    Math.abs(progress - canonicalNaturalProgress![tick]) < 1e-12,
    `normalized C64 path progress differs at tick ${tick + 1} for tile ${tile}, entry ${entry}`,
  ))
  for (let tick = 0; tick < trace.frameSequence.length; tick++) {
    const progressAtTickEnd = sourcePositionProgress[tick]
    assert.equal(
      c64TrainFrameForCurve(firstStep[0], firstStep[1], lastStep[0], lastStep[1], progressAtTickEnd),
      trace.frameSequence[tick],
      `port frame must match original $70 write at natural path point ${tick + 1} for tile ${tile}, entry ${entry}`,
    )
    const previousProgress = tick === 0 ? 0 : sourcePositionProgress[tick - 1]
    assert.equal(
      c64TrainFrameForCurve(firstStep[0], firstStep[1], lastStep[0], lastStep[1], (previousProgress + progressAtTickEnd) / 2),
      tick === 0 ? trace.frameSequence[0] : trace.frameSequence[tick - 1],
      `renderer must hold the previous source frame before the next $70 write for tile ${tile}, entry ${entry}, tick ${tick + 1}`,
    )
    comparedFrames++
  }
}
assert.equal(coveredTurns.size, 8, 'the source traces cover all eight cardinal quarter-turn orientations')
assert.equal(comparedFrames, 360, 'all 24 original curve scripts match at source positions and in between')

// The natural SPIEL→START E>N source trace independently records VIC sprite
// coordinates and actual frame RAM. Its screen-to-route transform is x-16/y-37;
// the resulting natural curve parameters must select the live source frames.
const naturalTurnSamples: [number, number, number][] = [
  [185,145,0x2a], [186,144,0x29], [187,144,0x29], [188,143,0x28],
  [189,142,0x27], [190,142,0x26], [191,141,0x25], [192,140,0x25],
  [193,139,0x24], [193,138,0x24], [194,137,0x23], [195,136,0x22],
  [195,135,0x21], [196,134,0x21],
]
for (const [vicX, vicY, sourceFrame] of naturalTurnSamples) {
  const routeX = vicX - 16, routeY = vicY - 37
  const naturalProgress = 2 * Math.atan2(routeX - 168, routeY - 96) / Math.PI
  assert.equal(c64TrainFrameForCurve(1, 0, 0, -1, naturalProgress), sourceFrame,
    `natural E>N VIC pose [${vicX},${vicY}] must select source frame $${sourceFrame.toString(16)}`)
}
assert.equal(c64TrainFrameForCurve(1, 0, 0, -1, 0), 0x2a)
assert.equal(c64TrainFrameForCurve(1, 0, 0, -1, 1), 0x20)
const straightTraces = traces.filter(trace => trace.diagonalTicks === 0)
assert.equal(straightTraces.length, 24, 'all 24 straight source entries must be covered')
let comparedStraightFrames = 0
for (const trace of straightTraces) {
  assert.equal(trace.frameSequence.length, 24, `source tile ${trace.tile}, entry ${trace.entry} is a 24-tick straight script`)
  for (let tick = 0; tick < trace.frameSequence.length; tick++) {
    const [dx,dy] = trace.steps[tick]
    assert.ok((dx === 0) !== (dy === 0), `straight tile ${trace.tile}, entry ${trace.entry} must move on exactly one axis`)
    assert.equal(c64TrainFrameForHeading(dx,dy), trace.frameSequence[tick], `port straight frame must match original $70 write for tile ${trace.tile}, entry ${trace.entry}, tick ${tick + 1}`)
    comparedStraightFrames++
  }
}
assert.equal(comparedStraightFrames, 576, 'all 24 original straight scripts match frame-by-frame')
assert.equal(comparedFrames + comparedStraightFrames, 936, 'all source movement frame writes across the oracle set are covered')
const sourceFrames = JSON.parse(execFileSync('python3', ['../tools/c64_train_sprite_oracle.py','--frames-json'], {encoding:'utf8'})) as Record<string,number[]>
assert.deepEqual(C64_TRAIN_FRAMES,sourceFrames,'rendered turn frame bytes must be extracted from the live original $C875 routine')

// Raster-check every original frame that the scripts actually select, including
// the fixed destination glyph byte, through the same canvas renderer used live.
const sourceFrameIds = new Set(traces.flatMap(trace => trace.frameSequence))
assert.equal(sourceFrameIds.size, 20, 'movement scripts must exercise all source train frames $20-$33')
const canvas = createCanvas(48,48), context = canvas.getContext('2d')
const robot = {id:1,c64PaletteIndex:5,dest:0,destLetter:'A'} as never
for (const frameId of sourceFrameIds) {
  context.clearRect(0,0,48,48)
  drawC64Train(context as never,robot,24,24,1,0,true,true,frameId)
  const pixels = context.getImageData(0,0,48,48).data
  const frame = C64_TRAIN_RENDER_FRAMES[frameId.toString(16)]
  const glyph = C64_TRAIN_GLYPHS.A
  for (let y = 0; y < 21; y++) for (let x = 0; x < 24; x++) {
    const packed = frame[y * 3 + Math.floor(x / 8)]
    const bodyCode = frameId === 0x20 && y === 0 && x < 8
      ? 0
      : (packed >> (6 - 2 * (Math.floor(x % 8 / 2)))) & 3
    let expectedCode = bodyCode
    const glyphRow = y - 1, glyphColumn = x - 16
    if (glyphRow >= 0 && glyphRow < glyph.length && glyphColumn >= 0 && glyphColumn < 8) {
      const glyphCode = (glyph[glyphRow] >> (6 - 2 * Math.floor(glyphColumn / 2))) & 3
      if (glyphCode !== 0) expectedCode = glyphCode
    }
    const color = expectedCode === 1 ? C64_PALETTE_RGB[0]
      : expectedCode === 2 ? c64TrainColor(5)
      : expectedCode === 3 ? C64_PALETTE_RGB[1] : null
    const expectedRgba = color ? [1,3,5].map(offset => Number.parseInt(color.slice(offset, offset + 2),16)).concat(255) : [0,0,0,0]
    const pixel = ((11 + y) * 48 + 16 + x) * 4
    assert.deepEqual(Array.from(pixels.slice(pixel,pixel + 4)),expectedRgba,`renderer frame $${frameId.toString(16)} body/glyph pixel at (${x},${y})`)
  }
}

// Verify the live renderer projection exposes the same source-progress basis
// before and after a right-angle bend, not just the standalone sequence table.
const a = {px:0,py:0,stationIdx:-1,deg:1,edges:[],junctionIdx:-1}
const b = {px:24,py:0,stationIdx:-1,deg:2,edges:[],junctionIdx:-1}
const c = {px:24,py:24,stationIdx:-1,deg:1,edges:[],junctionIdx:-1}
const ab = {a,b}, bc = {a:b,b:c}
a.edges.push(ab); b.edges.push(ab,bc); c.edges.push(bc)
const level = {junctions:[]} as never
const incomingTrain = {edge:ab,from:a,to:b,previousVertex:undefined,state:'moving',forcedExit:undefined} as never
const beforeBend = projectRobotOnCurve(level,incomingTrain,18,0,1,0)
assert.ok(beforeBend.curved)
assert.equal(beforeBend.progress,0.25)
assert.equal(c64TrainFrameForCurve(beforeBend.incomingX,beforeBend.incomingY,beforeBend.outgoingX,beforeBend.outgoingY,beforeBend.progress),0x2c)
const outgoingTrain = {edge:bc,from:b,to:c,previousVertex:a,state:'moving',forcedExit:undefined} as never
const afterBend = projectRobotOnCurve(level,outgoingTrain,24,6,0,1)
assert.ok(afterBend.curved)
assert.equal(afterBend.progress,0.75)
assert.equal(c64TrainFrameForCurve(afterBend.incomingX,afterBend.incomingY,afterBend.outgoingX,afterBend.outgoingY,afterBend.progress),0x30)
console.log('C64 train matches all 936 source frame writes, holds turn frames between source ticks, and renders all 20 source frames/glyphs')

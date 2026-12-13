import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {c64TrainFrameForCurve, c64TrainFrameForHeading} from '../src/game/render/c64Train'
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
const coveredTurns = new Set<string>()
let comparedFrames = 0
for (const trace of curveTraces) {
  const {tile, entry} = trace
  const firstStep = trace.steps.find(([dx, dy]) => dx !== 0 || dy !== 0)
  const lastStep = [...trace.steps].reverse().find(([dx, dy]) => dx !== 0 || dy !== 0)
  assert.ok(firstStep && lastStep, `source tile ${tile}, entry ${entry} must move`)
  coveredTurns.add(`${direction(firstStep)}>${direction(lastStep)}`)
  assert.equal(trace.frameSequence.length, 15, `source tile ${tile}, entry ${entry} is a 15-tick turn script`)
  for (let tick = 0; tick < trace.frameSequence.length; tick++) {
    // c64CurvePace gives every quarter-turn exactly 15 source ticks, so test
    // the frame after each source tick, not a guessed heading at each pixel.
    const progressAtTickEnd = (tick + 1) / trace.frameSequence.length
    assert.equal(
      c64TrainFrameForCurve(firstStep[0], firstStep[1], lastStep[0], lastStep[1], progressAtTickEnd),
      trace.frameSequence[tick],
      `port frame must match original $70 write at tick ${tick + 1} for tile ${tile}, entry ${entry}`,
    )
    comparedFrames++
  }
}
assert.equal(coveredTurns.size, 8, 'the source traces cover all eight cardinal quarter-turn orientations')
assert.equal(comparedFrames, 360, 'all 24 original curve scripts match frame-by-frame')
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
assert.equal(c64TrainFrameForCurve(afterBend.incomingX,afterBend.incomingY,afterBend.outgoingX,afterBend.outgoingY,afterBend.progress),0x32)
console.log('C64 train frames match all 936 source writes across 48 entries, plus renderer curve progress')

import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {c64TrainFrameForCurve} from '../src/game/render/c64Train'
import {projectRobotOnCurve} from '../src/game/render/robotPath'

type TraceRow = {
  tile: number
  entry: number
  frameSequence: number[]
  steps: [number, number][]
}

const traces = JSON.parse(execFileSync('python3', ['../tools/c64_tile_trace_oracle.py'], {encoding: 'utf8'})) as TraceRow[]
// One representative source tile for each cardinal quarter-turn. The ROM
// script stores a frame byte every tick, including repeated authored frames.
const cases = [[4,2],[4,4],[6,4],[6,6],[8,0],[8,2],[10,0],[10,6]] as const
const sourceCurveProgresses = (steps: [number,number][], first: [number,number], last: [number,number]) => {
  const incomingLength = Math.hypot(...first), outgoingLength = Math.hypot(...last)
  const ix = first[0] / incomingLength, iy = first[1] / incomingLength
  const ox = last[0] / outgoingLength, oy = last[1] / outgoingLength
  const centerX = 12 * ox, centerY = 12 * oy
  const startAngle = Math.atan2(-oy, -ox)
  const turnSign = Math.sign(ix * oy - iy * ox)
  let x = 0, y = 0
  return steps.map(([dx,dy]) => {
    x += dx; y += dy
    const angle = Math.atan2(y - centerY, x - centerX) - startAngle
    let swept = angle
    while (turnSign * swept < 0) swept += turnSign * 2 * Math.PI
    return Math.max(0, Math.min(1, turnSign * swept / (Math.PI / 2)))
  })
}
let comparedFrames = 0
for (const [tile, entry] of cases) {
  const trace = traces.find(row => row.tile === tile && row.entry === entry)
  assert.ok(trace, `source tile ${tile}, entry ${entry} must have an open movement script`)
  const firstStep = trace.steps.find(([dx, dy]) => dx !== 0 || dy !== 0)
  const lastStep = [...trace.steps].reverse().find(([dx, dy]) => dx !== 0 || dy !== 0)
  assert.ok(firstStep && lastStep, `source tile ${tile}, entry ${entry} must move`)
  assert.equal(trace.frameSequence.length, 15, `source tile ${tile}, entry ${entry} is a 15-tick turn script`)
  const progressAtSourcePose = sourceCurveProgresses(trace.steps, firstStep, lastStep)
  assert.equal(progressAtSourcePose.length, trace.frameSequence.length)
  for (let tick = 0; tick < trace.frameSequence.length; tick++) {
    assert.equal(
      c64TrainFrameForCurve(firstStep[0], firstStep[1], lastStep[0], lastStep[1], progressAtSourcePose[tick]),
      trace.frameSequence[tick],
      `port frame must match original $70 write at source pose ${tick + 1} for tile ${tile}, entry ${entry}`,
    )
    comparedFrames++
  }
}
assert.equal(comparedFrames, 120, 'all eight original turn scripts match frame-by-frame')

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
assert.equal(c64TrainFrameForCurve(afterBend.incomingX,afterBend.incomingY,afterBend.outgoingX,afterBend.outgoingY,afterBend.progress),0x31)
console.log('C64 train turn animation matches 120 source frame writes and renderer curve progress')

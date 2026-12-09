import assert from 'node:assert/strict'
import { CELL, buildLevel } from '../src/game/level'
import { contactPass } from '../src/game/engine/collisions'
import { ROBOT_BODY_LENGTH, ROBOT_DRAW_SCALE } from '../src/game/render/robot'
import type { Robot } from '../src/game/engine/types'

const contactDistance = CELL * 0.5
const bodyLength = ROBOT_BODY_LENGTH * ROBOT_DRAW_SCALE
assert.ok(bodyLength > contactDistance && bodyLength - contactDistance < 0.2, `visible body ${bodyLength}, contact distance ${contactDistance}`)
const e = buildLevel(0).edges.find(e => Math.hypot(e.a.px - e.b.px, e.a.py - e.b.py) === CELL)!
const make = (from: typeof e.a, t: number) => ({edge:e,from,to:from === e.a ? e.b : e.a,t,dead:false,spawnGrace:0,state:'run',holdT:0} as Robot)
function hits(a: Robot, b: Robot) { let n = 0; contactPass([a,b], () => n++); return n }
// A 24 px edge: 0.5 corresponds to 12 px separation in both cases.
assert.equal(hits(make(e.a, .1), make(e.a, .601)), 0, 'rear-end: no contact beyond threshold')
assert.equal(hits(make(e.a, .1), make(e.a, .599)), 1, 'rear-end: contact at threshold')
assert.equal(hits(make(e.a, .25), make(e.b, .249)), 0, 'head-on: no contact beyond threshold')
assert.equal(hits(make(e.a, .25), make(e.b, .251)), 1, 'head-on: contact at threshold')
console.log(`Robot body ${bodyLength.toFixed(2)}px vs same-edge collision threshold ${contactDistance}px; head-on and rear-end verified`)

import assert from 'node:assert/strict'
import { Engine, STATION_WARNING_SECONDS, STATION_HOLD_SECONDS } from '../src/game/engine/Engine'
const events = { onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {} }
const e = new Engine(1, 0, events, () => 0.1, { infiniteTime: true, ghost: true })
e.sourceTrafficEnabled=false;e.setPhase('running')
let blink = -1, spawn = -1, depart = -1, second = -1, initial = 0, speed = 0
for (let i = 0; i < 3600; i++) {
 e.step(1/60); const t = (i+1)/60
 if (blink < 0 && e.pendingEntries.length) blink = t
 if (spawn < 0 && e.robots.length) { spawn = t; initial = e.robots[0].t; speed = e.robots[0].speed }
 if (spawn > 0 && depart < 0 && e.robots[0]?.t > initial) depart = t
 if (spawn > 0 && e.pendingEntries.length) { second = t; break }
}
assert.ok(blink >= 2 && blink < 2.1)
assert.ok(spawn - blink >= STATION_WARNING_SECONDS - 0.02 && spawn - blink < STATION_WARNING_SECONDS + 0.04)
assert.ok(depart - spawn >= STATION_HOLD_SECONDS - 0.02 && depart - spawn < STATION_HOLD_SECONDS + 0.04)
assert.ok(second - spawn >= 24 && second - spawn < 26)
assert.ok(speed > 1.03 && speed < 1.05, `A1 average tiles/s: ${speed}`)
assert.deepEqual([e.speedMultiplier, e.cycleSpeed(), e.cycleSpeed(), e.cycleSpeed()], [1, 2, 4, 1])
let successes=0, deliveries=0
for (let seed=1; seed<=30; seed++) {
 let state=seed; const rnd=()=> {state=(Math.imul(state,1664525)+1013904223)>>>0; return state/4294967296}
 const sim=new Engine(1,0,events,rnd,{ghost:true}); sim.setPhase('running')
 for(let i=0; i<(sim.params.time / 0.45 + 1)*60 && sim.phase==='running';i++) sim.step(1/60)
 deliveries+=sim.delivered; if(sim.delivered>=sim.params.orders) successes++
}
console.log({blink, spawn, depart, second, tilesPerSecond:speed, meanDeliveriesA1:deliveries/30, completedA1:successes, runs:30})
assert.ok(successes > 0, 'A1 must be feasible at normal speed, even with ideal routing')

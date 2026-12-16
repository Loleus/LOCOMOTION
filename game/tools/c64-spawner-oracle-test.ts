import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { C64Spawner } from '../src/game/engine/c64Spawner'
const result = spawnSync('python3', ['../tools/c64_spawn_oracle.py'], { encoding:'utf8', maxBuffer: 16 * 1024 * 1024 })
assert.equal(result.status,0,result.stderr)
const cases = JSON.parse(result.stdout) as {seed:number;clocks:number;counters:number[];cap:number;states:{timer:number;destination:number;reserved:number;counters:number[];warnings:number[];calls:number}[]}[]
let ticks=0
for (const c of cases) {
 let value=c.seed,calls=0
 const generator=()=> { calls++;value=(value*73+41)&255;return value }
 const port = new C64Spawner(c.clocks,c.counters,c.cap,generator)
 for (const expected of c.states) {
  port.step();ticks++
  assert.deepEqual({timer:port.timer,destination:port.destination,reserved:port.reserved,counters:port.counters,warnings:port.warnings,calls},expected,`seed ${c.seed} tick ${ticks}`)
 }
}
console.log(`C64 $6AB3 port matches actual 6502 execution for ${ticks} calls; injected bytes, no full gameplay yet`)

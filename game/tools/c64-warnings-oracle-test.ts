import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { C64Warnings } from '../src/game/engine/c64Warnings'
const result=spawnSync('python3',['../tools/c64_warnings_oracle.py'],{encoding:'utf8',maxBuffer:16*1024*1024})
assert.equal(result.status,0,result.stderr)
const cases=JSON.parse(result.stdout) as {size:number;trace:{starts:number[];tick:boolean;colors:(number|null)[];ready:number[];timers:number[];phase:number}[]}[]
let frames=0, deliveries=0
for(const c of cases) {
 const warnings=new C64Warnings(Array(c.size).fill(0))
 for(const expected of c.trace) {
  for(const station of expected.starts) warnings.timers[station]=100
  const ready:number[]=[]
  const colors=warnings.frame(station=>ready.push(station))
  if(expected.tick) warnings.logicTick()
  assert.deepEqual({colors,frameColors:warnings.frameColors,ready,timers:warnings.timers,phase:warnings.phase},
                   {colors:expected.colors,frameColors:expected.colors,ready:expected.ready,timers:expected.timers,phase:expected.phase},`frame ${frames}`)
  frames++; deliveries+=ready.length
 }
}
console.log(`C64 $6BAF/$6BA0 warning timing matches ${frames} video frames and ${deliveries} creation callbacks (creation itself stubbed)`)

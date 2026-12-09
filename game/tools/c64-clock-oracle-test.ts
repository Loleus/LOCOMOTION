import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
const out=spawnSync('python3',['../tools/c64_clock_oracle.py'],{encoding:'utf8',maxBuffer:4*1024*1024})
assert.equal(out.status,0,out.stderr)
const trace=JSON.parse(out.stdout) as {active:number;counter:number;time:number}[]
let counter=49,time=999
for(const [i, original] of trace.entries()) {
 counter-=original.active
 if(counter<0){counter=49;time--}
 assert.equal(counter,original.counter,`counter at ${i}`)
 assert.equal(time,original.time,`budget at ${i}`)
}
console.log(`C64 clock arithmetic matches actual 6502 for ${trace.length} varying-occupancy calls; integration ordering not yet verified`)

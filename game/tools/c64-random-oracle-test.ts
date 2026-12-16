import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { C64Random } from '../src/game/engine/c64Random'
const result=spawnSync('python3',['../tools/c64_random_oracle.py'],{encoding:'utf8',maxBuffer:8*1024*1024})
assert.equal(result.status,0,result.stderr)
const cases=JSON.parse(result.stdout) as {seed:number;pointer:number;a:number;b:number;trace:{value:number;pointer:number;a:number;b:number}[]}[]
let count=0
for(const c of cases) {
 const rng=new C64Random(c.pointer,c.a,c.b,address=>(address*97+c.seed*53+(address>>4))&255)
 for(const original of c.trace) {
  const value=rng.next();count++
  assert.deepEqual({value,pointer:rng.pointer,a:rng.counterA,b:rng.counterB},original,`seed ${c.seed} call ${count}`)
 }
}
console.log(`C64 $71F1 RNG matches actual 6502 for ${count} calls, including byte and page wraps`)

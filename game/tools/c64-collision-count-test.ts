import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import levels from '../src/data/levels.json'
const result=spawnSync('python3',['../tools/c64_collision_count_oracle.py'],{encoding:'utf8'})
assert.equal(result.status,0,result.stderr)
const cases=JSON.parse(result.stdout) as {before:number;after:number;changes:{tick:number;before:number;after:number}[];result:number}[]
for(const c of cases){
 assert.equal(c.after,Math.max(0,c.before-2),`budget ${c.before}`)
 assert.equal(c.result,c.after===0?1:0)
 if(c.before>0){assert.equal(c.changes.length,1);assert.equal(c.changes[0].tick,32)}
}
assert.deepEqual([...new Set(levels.levels.map(l=>l.crashes))].sort((a,b)=>a-b),[4,6,8,10])
console.log('Original collision: two units per pair, or one when only one remains; all exported campaign budgets are even (4, 6, 8, 10)')

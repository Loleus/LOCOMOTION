import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {calculateC64Score} from '../src/game/engine/c64Score'
const out=spawnSync('python3',['../tools/c64_score_oracle.py'],{encoding:'utf8',maxBuffer:1024*1024})
assert.equal(out.status,0,out.stderr)
type Row={success:boolean;time:number;crashes:number;delivered:number;turbo:number;prior:number;groups:number[];cumulative:number}
const rows=JSON.parse(out.stdout) as Row[]
assert.equal(rows.length,384)
for(const c of rows){
 const r=calculateC64Score(c)
 assert.deepEqual([r.cumulative,r.timePoints,r.crashPoints,r.deliveryPoints,r.turboPoints,r.level],c.groups,JSON.stringify(c))
 assert.equal(r.cumulative,c.cumulative)
}
console.log(`${rows.length} score breakdowns and cumulative totals match original result routines, including failures and six-digit overflow`)

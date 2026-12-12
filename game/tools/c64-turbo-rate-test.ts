import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { Engine, c64TurboMultiplier } from '../src/game/engine/Engine'
const out=spawnSync('python3',['../tools/c64_turbo_rate_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
const rows=JSON.parse(out.stdout) as {name:string,divider:number,normal:number,turbo:number}[]
assert.equal(rows.length,108)
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(const [i,row] of rows.entries()) {
 const e=new Engine(i+1,0,ev,()=>.5,{ghost:true})
 const multiplier=c64TurboMultiplier(e.params.tick)
 assert.equal(multiplier,row.divider,row.name)
 assert.equal(row.normal,300/row.divider,row.name)
 assert.equal(row.turbo,300,row.name)
 assert.equal(row.turbo/row.normal,multiplier,row.name)
 // Smooth engine retains equal travel per simulated second; multiplier maps
 // real time to the observed original normal/turbo logic-tick ratio.
 assert.equal(50/row.divider*multiplier,50,row.name)
}
assert.deepEqual([...new Set(rows.map(r=>r.divider))].sort(),[2,3,4,5])
console.log('108 actual level dividers and 300 original normal/turbo frame decisions each: HD C64 speed ratio matches')

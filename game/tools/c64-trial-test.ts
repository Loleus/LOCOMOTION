import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildLevel} from '../src/game/level'
import {C64Core,type C64CoreInitial} from '../src/game/engine/c64Core'
const memory=new Uint8Array(readFileSync('public/c64/a1-memory.bin'))
const initial=JSON.parse(readFileSync('public/c64/a1-initial.json','utf8')) as C64CoreInitial
assert.equal(memory.length,65536)
const core=new C64Core(initial,a=>memory[a],(a,v)=>{memory[a]=v})
const level=buildLevel(0)
for(const j of level.junctions){
 const x=Math.floor(j.vertex.px/24),y=Math.floor(j.vertex.py/24),i=y*13+x,old=memory[0x78e5+i]
 assert.equal(old,level.tiles[y][x],`board mapping ${x},${y}`)
 assert.ok(core.toggleTile(i),`switch at ${x},${y}`)
 assert.notEqual(memory[0x78e5+i],old)
 assert.ok(core.toggleTile(i));assert.equal(memory[0x78e5+i],old)
}
assert.equal(core.toggleTile(104),false)
let firstWarning=-1,firstTrain=-1
for(let frame=0;frame<2600;frame++){
 core.frame()
 if(firstWarning<0&&core.spawner.warnings.some(Boolean))firstWarning=frame+1
 if(firstTrain<0&&core.pool.active>0)firstTrain=frame+1
}
assert.ok(firstWarning>0&&firstTrain>firstWarning)
assert.ok(core.time<initial.time)
console.log(`A1 browser fixture: ${level.junctions.length} switches mapped and reversible; warning frame ${firstWarning}, train frame ${firstTrain}; clock advances`)

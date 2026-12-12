import assert from 'node:assert/strict'
import {Engine} from '../src/game/engine/Engine'
import {junctionAtTile} from '../src/game/engine/routing'
import {CELL} from '../src/game/level'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
let switches=0,empty=0
for(let n=1;n<=108;n++){
 const e=new Engine(n,0,ev,()=>.5);e.setPhase('running')
 for(let y=0;y<e.level.heightPx/CELL;y++)for(let x=0;x<e.level.widthPx/CELL;x++){
  const expected=e.level.junctions.find(j=>Math.floor(j.vertex.px/CELL)===x&&Math.floor(j.vertex.py/CELL)===y)
  for(const [dx,dy] of [[.01,.01],[CELL/2,CELL/2],[CELL-.01,CELL-.01]])
   assert.equal(junctionAtTile(e.level,x*CELL+dx,y*CELL+dy),expected?.idx??-1,`${n}:${x},${y}`)
  const old=expected?.state;assert.equal(e.toggleAt((x+.5)*CELL,(y+.5)*CELL),!!expected)
  if(expected){assert.notEqual(expected.state,old);switches++}else empty++
 }
 assert.equal(junctionAtTile(e.level,-.001,12),-1);assert.equal(junctionAtTile(e.level,12,-.001),-1)
}
assert.ok(switches>0&&empty>0)
console.log(`108 boards: ${switches} switch tiles and ${empty} non-switch tiles, including tile edges, have consistent hit and hover selection`)

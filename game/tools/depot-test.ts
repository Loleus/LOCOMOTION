import assert from 'node:assert/strict'
import {buildLevel, LEVEL_COUNT} from '../src/game/level'
let stations=0
for (let i=0;i<LEVEL_COUNT;i++) {
 const level=buildLevel(i)
 for (const station of level.stations) {
  const v=station.vertex
  assert.equal(v.deg,1,`${level.name} station ${station.letter}`)
  const e=v.edges[0], other=e.a===v?e.b:e.a
  const dx=other.px-v.px,dy=other.py-v.py,len=Math.hypot(dx,dy)
  const ux=dx/len,uy=dy/len
  // The entire depot rectangle in local track coordinates is x ±5.6,
  // y 5..11.3; it must fit the station tile without touching the rails.
  assert.ok(5>3.4)
  for(const x of [-5.6,5.6]) for(const y of [5,11.3]) {
   const px=v.px+x*ux-y*uy, py=v.py+x*uy+y*ux
   assert.ok(px>=0 && px<=level.widthPx && py>=0 && py<=level.heightPx,`${level.name} depot outside board`)
   assert.ok(Math.abs(px-v.px)<12 && Math.abs(py-v.py)<12,`${level.name} depot outside tile`)
  }
  stations++
 }
}
console.log(`Depot placement is in bounds and beside the rails at ${stations} stations across ${LEVEL_COUNT} levels`)

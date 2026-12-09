import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
import { buildLevel, LEVEL_COUNT } from '../src/game/level'
import { drawSwitchMarkers } from '../src/game/render/switchMarker'
import { drawYMerged } from '../src/game/render/yatlas'
;(globalThis as any).document = { createElement: () => createCanvas(1,1) }
assert.match(readFileSync('src/styles/04-menu.css','utf8'), /\.logoChip\s*\{[^}]*background:\s*#dbaf76/i, 'fill matches menu logo')
let three=0,four=0
for(let i=0;i<LEVEL_COUNT;i++) {
 const level=buildLevel(i)
 const cv=createCanvas(level.widthPx*2,level.heightPx*2), g=cv.getContext('2d');g.scale(2,2)
 drawSwitchMarkers(g as unknown as CanvasRenderingContext2D,level)
 for(const j of level.junctions) {
  const {px,py}=j.vertex
  const centre=g.getImageData(px*2,py*2,1,1).data
  assert.deepEqual([...centre],[219,175,118,255],`${level.name}: logo-coloured centre`)
  const edge=g.getImageData((px+3)*2,py*2,1,1).data
  assert.ok(edge[0]>230 && edge[1]>220 && edge[2]>210 && edge[3]>90,`${level.name}: white ring`)
  if(j.vertex.deg===3)three++; else if(j.vertex.deg===4)four++
 }
}
assert.ok(three>0 && four>0)
// Under the live switch, rails/sleepers cover the ring where they cross it.
const cv=createCanvas(240,240),g=cv.getContext('2d');g.scale(10,10)
const ctx=g as unknown as CanvasRenderingContext2D
const dummy={junctions:[{vertex:{px:12,py:12}}]} as unknown as ReturnType<typeof buildLevel>
drawSwitchMarkers(ctx,dummy)
const E={x:1,y:0},W={x:-1,y:0},N={x:0,y:-1},S={x:0,y:1}
drawYMerged(ctx,12,12,E,W,N,S)
const sample=(x:number,y:number)=>g.getImageData(Math.floor(x*10),Math.floor(y*10),1,1).data
const centre=sample(12,12)
assert.ok(centre[0]<160 && centre[1]<120,`centre sleeper above ring: ${centre}`)
const all=g.getImageData(0,0,240,240).data
let visible=0
for(let i=0;i<all.length;i+=4) if(all[i]>245 && all[i+1]>245 && all[i+2]>245 && all[i+3]>100) visible++
assert.ok(visible>15, `white ring visible under rails: ${visible}`)
console.log(`Logo-coloured centres with white rings under the track on ${three} three-way and ${four} four-way switches across ${LEVEL_COUNT} levels`)

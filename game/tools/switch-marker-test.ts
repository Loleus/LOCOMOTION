import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { buildLevel, LEVEL_COUNT } from '../src/game/level'
import { drawSwitchMarkers } from '../src/game/render/switchMarker'
import { drawYMerged } from '../src/game/render/yatlas'
;(globalThis as any).document = { createElement: () => createCanvas(1,1) }
let three=0,four=0
for(let i=0;i<LEVEL_COUNT;i++) {
 const level=buildLevel(i)
 const cv=createCanvas(level.widthPx*2,level.heightPx*2), g=cv.getContext('2d');g.scale(2,2)
 drawSwitchMarkers(g as unknown as CanvasRenderingContext2D,level)
 for(const j of level.junctions) {
  const {px,py}=j.vertex; const pix=g.getImageData(px*2,py*2,1,1).data
  assert.ok(pix[0]>250 && pix[1]>250 && pix[2]>250 && pix[3]>210, `${level.name} marker centre`)
  if(j.vertex.deg===3)three++; else if(j.vertex.deg===4)four++
 }
}
assert.ok(three>0 && four>0)
// Render the marker first and a live switch on top. The central sleeper must
// cover the disk, while white remains visible between its rails/sleepers.
const cv=createCanvas(240,240),g=cv.getContext('2d');g.scale(10,10)
const ctx=g as unknown as CanvasRenderingContext2D
const dummy={junctions:[{vertex:{px:12,py:12}}]} as unknown as ReturnType<typeof buildLevel>
drawSwitchMarkers(ctx,dummy)
const E={x:1,y:0},W={x:-1,y:0},N={x:0,y:-1},S={x:0,y:1}
drawYMerged(ctx,12,12,E,W,N,S)
const sample=(x:number,y:number)=>g.getImageData(Math.floor(x*10),Math.floor(y*10),1,1).data
const centre=sample(12,12), white=sample(14.8,14.8)
assert.ok(centre[0]<160 && centre[1]<120,`centre sleeper covers disk: ${centre}`)
assert.ok(white[0]>235 && white[1]>235 && white[2]>235,`disk visible between rails: ${white}`)
console.log(`Markers under the track on ${three} three-way and ${four} four-way switches across ${LEVEL_COUNT} levels`)

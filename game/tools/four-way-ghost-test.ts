import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {drawYMerged} from '../src/game/render/yatlas'
const E={x:1,y:0},W={x:-1,y:0},N={x:0,y:-1},S={x:0,y:1}
for (const vertical of [false,true]) {
  const cv=createCanvas(240,240), g=cv.getContext('2d'); g.scale(10,10)
  drawYMerged(g as unknown as CanvasRenderingContext2D,12,12,...(vertical ? [N,S,E,W] as const : [E,W,N,S] as const))
  const data=g.getImageData(0,0,240,240).data
  const alpha=(x:number,y:number)=>data[(Math.round(y*10)*240+Math.round(x*10))*4+3]
  const horizontal=alpha(5,10.3), upright=alpha(10.3,5)
  assert.ok(vertical ? upright>horizontal*1.25 : horizontal>upright*1.25, `selected=${vertical?'vertical':'horizontal'} H=${horizontal} V=${upright}`)
  assert.ok(horizontal>120 && upright>120, 'both tracks visible')
  assert.equal(vertical ? alpha(7.2,12) : alpha(12,7.2), 0, 'inactive track has no sleepers')
}
console.log('Four-way preview shows both straight tracks with selected route brighter')

// The alternate of a Y is also rails-only (no sleeper across the ghost).
{
  const cv=createCanvas(240,240), g=cv.getContext('2d'); g.scale(10,10)
  drawYMerged(g as unknown as CanvasRenderingContext2D,12,12,N,E,S,undefined,N)
  const data=g.getImageData(0,0,240,240).data
  const alpha=(x:number,y:number)=>data[(Math.round(y*10)*240+Math.round(x*10))*4+3]
  assert.ok(alpha(10.3,18)>120, 'Y alternate rail is visible')
  assert.equal(alpha(12,16.8),0, 'Y alternate has no sleeper')
}
console.log('Y switch alternate rails have no sleepers')

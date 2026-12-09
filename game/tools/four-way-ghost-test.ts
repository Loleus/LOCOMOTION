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
  assert.ok(horizontal>240 && upright>240, 'both tracks fully opaque')
  assert.equal(horizontal, upright, 'ghost and active rails have equal opacity')
  const rgba=(x:number,y:number)=>Array.from(data.slice((Math.round(y*10)*240+Math.round(x*10))*4,(Math.round(y*10)*240+Math.round(x*10))*4+4))
  assert.deepEqual(rgba(5,10.3),rgba(10.3,5), 'ghost and active rails have identical colour')
  assert.equal(vertical ? alpha(7.2,12) : alpha(12,7.2), 0, 'inactive track has no sleepers')
}
console.log('Four-way rails have equal colour and opacity; ghost has no sleepers')

// The alternate of a Y is also rails-only (no sleeper across the ghost).
{
  const cv=createCanvas(240,240), g=cv.getContext('2d'); g.scale(10,10)
  drawYMerged(g as unknown as CanvasRenderingContext2D,12,12,N,E,S,undefined,N)
  const data=g.getImageData(0,0,240,240).data
  const alpha=(x:number,y:number)=>data[(Math.round(y*10)*240+Math.round(x*10))*4+3]
  assert.ok(alpha(10.3,18)>240, 'Y alternate rail is visible')
  assert.equal(alpha(12,16.8),0, 'Y alternate has no sleeper')
}
console.log('Y switch alternate rails have no sleepers')

// At the tile borders, both rails continue into neighbouring normal track.
for (const vertical of [false,true]) {
  const cv=createCanvas(720,720), g=cv.getContext('2d'); g.scale(10,10)
  const ctx=g as unknown as CanvasRenderingContext2D
  drawYMerged(ctx,36,36,...(vertical ? [N,S,E,W] as const : [E,W,N,S] as const))
  drawYMerged(ctx,36,12,N,S); drawYMerged(ctx,36,60,N,S)
  drawYMerged(ctx,12,36,E,W); drawYMerged(ctx,60,36,E,W)
  const data=g.getImageData(0,0,720,720).data
  const alpha=(x:number,y:number)=>data[(Math.round(y*10)*720+Math.round(x*10))*4+3]
  for (const pos of [23.8,24.1,47.8,48.1]) for (const side of [34.3,37.7]) {
    assert.ok(alpha(pos,side)>240, `horizontal seam ${pos},${side}`)
    assert.ok(alpha(side,pos)>240, `vertical seam ${side},${pos}`)
  }
}
console.log('Rail colour and opacity continue across four-way tile seams')

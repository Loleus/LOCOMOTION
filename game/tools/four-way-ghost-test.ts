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
  assert.ok(vertical ? upright>horizontal*2 : horizontal>upright*2, `selected=${vertical?'vertical':'horizontal'} H=${horizontal} V=${upright}`)
  assert.ok(horizontal>20 && upright>20, 'both tracks visible')
}
console.log('Four-way preview shows both straight tracks with selected route brighter')

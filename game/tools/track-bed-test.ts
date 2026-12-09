import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {buildLevel, LEVEL_COUNT} from '../src/game/level'
import {drawTrackBed} from '../src/game/render/trackBed'
let count = 0
for(let i=0;i<LEVEL_COUNT;i++) {
 const l=buildLevel(i),cv=createCanvas(l.widthPx,l.heightPx),g=cv.getContext('2d')
 drawTrackBed(g as unknown as CanvasRenderingContext2D,l,'#ffffff')
 const pixels=g.getImageData(0,0,cv.width,cv.height).data
 for(const e of l.edges){
   const x=Math.floor((e.a.px+e.b.px)/2),y=Math.floor((e.a.py+e.b.py)/2)
   assert.ok(pixels[(y*cv.width+x)*4+3]>128,`${l.name}: gap at ${x},${y}`);count++
 }
}
console.log(`Continuous bed at ${count} edge joins across ${LEVEL_COUNT} levels`)

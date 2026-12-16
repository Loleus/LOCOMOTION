import assert from 'node:assert/strict'
import { curvePoint } from '../src/game/render/trackCurve'
const directions = [[0,-1],[1,0],[0,1],[-1,0]]
const near = (a: number,b: number) => assert.ok(Math.abs(a-b)<1e-9, `${a} != ${b}`)
for (const a of directions) for (const b of directions) {
  if (a[0]*b[0]+a[1]*b[1] !== 0) continue
  const start=curvePoint(0,0,a[0],a[1],b[0],b[1],0)
  const end=curvePoint(0,0,a[0],a[1],b[0],b[1],1)
  near(start.x,a[0]*12); near(start.y,a[1]*12); near(start.ux,-a[0]); near(start.uy,-a[1])
  near(end.x,b[0]*12); near(end.y,b[1]*12); near(end.ux,b[0]); near(end.uy,b[1])
  for(let i=0;i<=20;i++) {
    const p=i/20, forward=curvePoint(0,0,a[0],a[1],b[0],b[1],p)
    const reverse=curvePoint(0,0,b[0],b[1],a[0],a[1],1-p)
    near(forward.x,reverse.x); near(forward.y,reverse.y)
    near(forward.ux,-reverse.ux); near(forward.uy,-reverse.uy)
    near(Math.hypot(forward.ux,forward.uy),1)
  }
}
console.log('Curve endpoints, tangents and reverse travel verified in all orientations')

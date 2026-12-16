/** COLLISION PASSES — the two contact scans split out of Engine.step as pure
 *  functions (verbatim loop bodies; the engine supplies its crash callback).
 *  CONTACT model, like the original: robots that touch crash (head-on,
 *  rear-end, merged convoys), trains with a visible gap ride safely. */
import type { Robot } from './types'
import type { LevelGraph } from '../level'
import { robotCurvePosition } from '../render/robotPath'
import { ROBOT_DRAW_SCALE } from '../render/robot'

/** Original $70CF byte-window check: unsigned SBC accepts 0..9 and -11..-1. */
export function c64CollisionCoordinatesOverlap(ax: number, ay: number, bx: number, by: number): boolean {
  const near = (a: number, b: number) => {
    const delta = (Math.round(a) - Math.round(b)) & 255
    return delta < 10 || delta >= 245
  }
  return near(ax, bx) && near(ay, by)
}

/** Apply the original sprite-coordinate collision window to campaign trains.
 *  Positions are the same rounded board-pixel coordinates used by C64 art. */
export function c64CollisionPass(live: Robot[], level: LevelGraph, onCrash: (a: Robot, b: Robot) => void) {
  for (let i = 0; i < live.length - 1; i++) {
    const a = live[i]
    if (a.dead) continue
    const pa = robotCurvePosition(level, a)
    for (let j = i + 1; j < live.length; j++) {
      const b = live[j]
      if (b.dead) continue
      const pb = robotCurvePosition(level, b)
      if (c64CollisionCoordinatesOverlap(pa.x, pa.y, pb.x, pb.y)) onCrash(a, b)
    }
  }
}

/** same-edge contact scan: rear-end/merged convoys and head-on hits.
 *  (ghost mode skips the call entirely — the engine guards it.) */
export function contactPass(live: Robot[], onCrash: (a: Robot, b: Robot) => void, level?: LevelGraph) {
  for (let i = 0; i < live.length; i++) {
    const a = live[i]
    if (a.dead) continue
    for (let j = i + 1; j < live.length; j++) {
      const b = live[j]
      if (b.dead || b.edge !== a.edge) continue
      // On a curve the graph positions are not the visible positions.
      if (level && (robotCurvePosition(level, a).curved || robotCurvePosition(level, b).curved)) continue
      const sameDir = a.from === b.from
      if (sameDir) {
        // Rear-end contact also hits a train stopped at a closed switch.
        if (Math.abs(a.t - b.t) < 0.5) onCrash(a, b)
      } else if (a.t + b.t > 0.5) {
        // head-on: centres closer than a body length
        onCrash(a, b)
      }
    }
  }
}

/** (b) junction conflicts — two robots arriving at the same vertex from
 *  different edges at (nearly) the same moment; pass-throughs are fatal.
 *  `scratch` is the engine's REUSED arrival list (no per-tick allocation). */
export function approachPass(live: Robot[], scratch: Robot[], ghost: boolean, onCrash: (a: Robot, b: Robot) => void, level?: LevelGraph) {
  const appr = scratch
  appr.length = 0
  if (ghost) appr.length = 0
  for (const q of live) {
    if (!q.dead && q.state !== 'blocked' && (1 - q.t) / q.speed < 0.25) appr.push(q)
  }
  for (let i = 0; i < appr.length; i++) {
    const a = appr[i]
    if (a.dead) continue
    for (let j = i + 1; j < appr.length; j++) {
      const b = appr[j]
      if (b.dead || a.dead || a.to !== b.to || a.edge === b.edge) continue
      if (level && (robotCurvePosition(level, a).curved || robotCurvePosition(level, b).curved)) continue
      const ta = (1 - a.t) / a.speed
      const tb = (1 - b.t) / b.speed
      if (Math.abs(ta - tb) < 0.12) {
        onCrash(a, b)
      }
    }
  }
}

// The visible backing is a rounded 22×19 rectangle (local x=-11..11,
// y=-9..10, radius 4). Approximate its arcs closely with a convex polygon;
// unlike a bounding rectangle this does not collide at empty rounded corners.
const BODY_POINTS: [number,number][] = []
for (const [cx,cy,start] of [[7,-5,-Math.PI/2],[7,6,0],[-7,6,Math.PI/2],[-7,-5,Math.PI]]) {
  for(let i=0;i<=4;i++) {
    const angle=start+i*Math.PI/8
    BODY_POINTS.push([(cx+4*Math.cos(angle))*ROBOT_DRAW_SCALE,(cy+4*Math.sin(angle))*ROBOT_DRAW_SCALE])
  }
}

/** Signed overlap of the visibly rendered rounded bodies. Negative is a gap,
 * zero is touching; positive is penetration. Soft shadows are excluded. */
export function curveBodyOverlap(level: LevelGraph, a: Robot, b: Robot): { overlap: number; curved: boolean } {
  const pose = (r: Robot) => {
    const p=robotCurvePosition(level,r)
    const moving=r.state==='run' && (r.holdT??0)<=0
    const angle=(moving && Math.hypot(p.ux,p.uy)>0.5 ? Math.atan2(p.uy,p.ux) : (r.angle??Math.atan2(p.uy,p.ux)))
      +(moving ? Math.sin(r.wobble)*0.025 : 0)
    const c=Math.cos(angle),s=Math.sin(angle)
    const points=BODY_POINTS.map(([x,y])=>({x:p.x+x*c-y*s,y:p.y+x*s+y*c}))
    return {curved:p.curved,points}
  }
  const pa=pose(a),pb=pose(b)
  let overlap=Infinity
  for(const points of [pa.points,pb.points]) for(let i=0;i<points.length;i++) {
    const p=points[i],q=points[(i+1)%points.length],dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy)
    if(len<1e-9) continue
    const nx=-dy/len,ny=dx/len
    let amin=Infinity,amax=-Infinity,bmin=Infinity,bmax=-Infinity
    for(const pt of pa.points){const v=pt.x*nx+pt.y*ny;amin=Math.min(amin,v);amax=Math.max(amax,v)}
    for(const pt of pb.points){const v=pt.x*nx+pt.y*ny;bmin=Math.min(bmin,v);bmax=Math.max(bmax,v)}
    overlap=Math.min(overlap,Math.min(amax-bmin,bmax-amin))
  }
  return {overlap,curved:pa.curved||pb.curved}
}

/** On a curve, collision happens as soon as the visible body edges meet. */
export function curveContactPass(live: Robot[], level: LevelGraph, onCrash: (a: Robot, b: Robot) => void) {
  for(let i=0;i<live.length;i++) {
    const a=live[i]
    if(a.dead) continue
    const pa=robotCurvePosition(level,a)
    for(let j=i+1;j<live.length;j++) {
      const b=live[j]
      if(b.dead||a.dead) continue
      const pb=robotCurvePosition(level,b)
      if ((!pa.curved && !pb.curved) || Math.hypot(pa.x-pb.x,pa.y-pb.y)>18) continue
      const hit=curveBodyOverlap(level,a,b)
      if(hit.curved && hit.overlap>=0) onCrash(a,b)
    }
  }
}

/** Detect a follower touching a train stopped on the NEXT straight edge.
 * The graph boundary must not provide a gap in collision detection. */
export function adjacentRearEndPass(live: Robot[], level: LevelGraph, onCrash: (a: Robot, b: Robot) => void) {
  for (let i=0;i<live.length;i++) for (let j=i+1;j<live.length;j++) {
    const a=live[i], b=live[j]
    if(a.dead||b.dead||a.edge===b.edge) continue
    const follow = a.to===b.from ? a : b.to===a.from ? b : null
    if(!follow) continue
    const lead=follow===a?b:a
    if(lead.state!=='blocked' && (lead.holdT??0)<=0) continue
    const fx=follow.to.px-follow.from.px, fy=follow.to.py-follow.from.py
    const lx=lead.to.px-lead.from.px, ly=lead.to.py-lead.from.py
    const fl=Math.hypot(fx,fy),ll=Math.hypot(lx,ly)
    if(!fl||!ll||(fx*lx+fy*ly)/(fl*ll)<0.999) continue
    const pa=robotCurvePosition(level,follow),pb=robotCurvePosition(level,lead)
    if(pa.curved||pb.curved) continue // rounded-body collision pass handles curves
    if(Math.hypot(pa.x-pb.x,pa.y-pb.y)<12) onCrash(follow,lead)
  }
}

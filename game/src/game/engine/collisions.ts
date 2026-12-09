/** COLLISION PASSES — the two contact scans split out of Engine.step as pure
 *  functions (verbatim loop bodies; the engine supplies its crash callback).
 *  CONTACT model, like the original: robots that touch crash (head-on,
 *  rear-end, merged convoys), trains with a visible gap ride safely. */
import type { Robot } from './types'
import type { LevelGraph } from '../level'
import { robotCurvePosition } from '../render/robotPath'
import { ROBOT_DRAW_SCALE } from '../render/robot'

/** same-edge contact scan: rear-end/merged convoys and head-on hits.
 *  (ghost mode skips the call entirely — the engine guards it.) */
export function contactPass(live: Robot[], onCrash: (a: Robot, b: Robot) => void, level?: LevelGraph) {
  for (let i = 0; i < live.length; i++) {
    const a = live[i]
    if (a.dead) continue
    for (let j = i + 1; j < live.length; j++) {
      const b = live[j]
      if (b.dead || b.edge !== a.edge) continue
      if (a.spawnGrace > 0 || b.spawnGrace > 0) continue
      // On a curve the graph positions are not the visible positions.
      if (level && (robotCurvePosition(level, a).curved || robotCurvePosition(level, b).curved)) continue
      const sameDir = a.from === b.from
      if (sameDir) {
        // rear-end / merged convoy: both MOVING and overlapping
        const bothMoving = a.state !== 'blocked' && (a.holdT ?? 0) <= 0 && b.state !== 'blocked' && (b.holdT ?? 0) <= 0
        if (bothMoving && Math.abs(a.t - b.t) < 0.5) onCrash(a, b)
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
      if (a.spawnGrace > 0 || b.spawnGrace > 0) continue // entry protection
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
    if(a.dead||a.spawnGrace>0) continue
    const pa=robotCurvePosition(level,a)
    for(let j=i+1;j<live.length;j++) {
      const b=live[j]
      if(b.dead||b.spawnGrace>0||a.dead) continue
      const pb=robotCurvePosition(level,b)
      if ((!pa.curved && !pb.curved) || Math.hypot(pa.x-pb.x,pa.y-pb.y)>18) continue
      const hit=curveBodyOverlap(level,a,b)
      if(hit.curved && hit.overlap>=0) onCrash(a,b)
    }
  }
}

/** QUEUE KEEPING scan — a robot stops BEHIND a STOPPED one (blocked at a
 *  closed switch, standing before departure), nose to tail: one body length
 *  (~0.5 of the edge) of spacing, like the trains queueing against a signal
 *  in the original. Two MOVING robots that touch crash instead — the contact
 *  pass above; the original has no graceful braking for moving trains.
 *  (verbatim scan from Engine.step; FREEZE IN PLACE, no rewind) */
export function queueBlocked(r: Robot, live: Robot[], ghost: boolean): boolean {
  let wait = false
  if (!ghost) for (const q of live) {
    if (q === r || q.dead || q.edge !== r.edge || q.from !== r.from || q.t <= r.t) continue
    if ((q.state === 'blocked' || (q.holdT ?? 0) > 0) && q.t - r.t < 0.5) {
      // FREEZE IN PLACE (no rewind): the old r.t = max(0, q.t - 0.5)
      // snapped the follower backward up to a couple of px
      wait = true
      break
    }
  }
  // stop just before a junction where another robot is stuck
  if (!wait && !ghost && r.t > 0.85) {
    for (const q of live) {
      if (q === r || q.dead || q.state !== 'blocked' || q.to !== r.to) continue
      if (q.t >= 0.95) {
        // FREEZE IN PLACE (no rewind)
        wait = true
        break
      }
    }
  }
  return wait
}

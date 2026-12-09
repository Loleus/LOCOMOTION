/** COLLISION PASSES — the two contact scans split out of Engine.step as pure
 *  functions (verbatim loop bodies; the engine supplies its crash callback).
 *  CONTACT model, like the original: robots that touch crash (head-on,
 *  rear-end, merged convoys), trains with a visible gap ride safely. */
import type { Robot } from './types'
import type { LevelGraph } from '../level'
import { robotCurvePosition } from '../render/robotPath'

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

/** On curves, collide only at almost identical rendered centres (roughly full
 * overlap), rather than using graph-edge distances or predicted arrival times. */
export function curveContactPass(live: Robot[], level: LevelGraph, onCrash: (a: Robot, b: Robot) => void) {
  for (let i=0; i<live.length; i++) {
    const a=live[i]
    if (a.dead || a.spawnGrace>0) continue
    const pa=robotCurvePosition(level,a)
    for (let j=i+1; j<live.length; j++) {
      const b=live[j]
      if (b.dead || b.spawnGrace>0 || a.dead) continue
      const pb=robotCurvePosition(level,b)
      if (!pa.curved && !pb.curved) continue
      if (Math.hypot(pa.x-pb.x,pa.y-pb.y)<=0.2) onCrash(a,b)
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

/** COLLISION PASSES — the two contact scans split out of Engine.step as pure
 *  functions (verbatim loop bodies; the engine supplies its crash callback).
 *  CONTACT model, like the original: robots that touch crash (head-on,
 *  rear-end, merged convoys), trains with a visible gap ride safely. */
import type { Robot } from './types'

/** same-edge contact scan: rear-end/merged convoys and head-on hits.
 *  (ghost mode skips the call entirely — the engine guards it.) */
export function contactPass(live: Robot[], onCrash: (a: Robot, b: Robot) => void) {
  for (let i = 0; i < live.length; i++) {
    const a = live[i]
    if (a.dead) continue
    for (let j = i + 1; j < live.length; j++) {
      const b = live[j]
      if (b.dead || b.edge !== a.edge) continue
      if (a.spawnGrace > 0 || b.spawnGrace > 0) continue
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
export function approachPass(live: Robot[], scratch: Robot[], ghost: boolean, onCrash: (a: Robot, b: Robot) => void) {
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
      const ta = (1 - a.t) / a.speed
      const tb = (1 - b.t) / b.speed
      if (Math.abs(ta - tb) < 0.12) {
        onCrash(a, b)
      }
    }
  }
}

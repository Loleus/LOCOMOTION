import type {LevelGraph,Vertex} from '../level'
import type {Robot} from './types'
import {takesCurveAt} from '../render/robotPath'

/** The original traverses a straight tile in 24 logic ticks and a 90°
 * curve in 15 (including the diagonal steps). This changes only time along
 * the smooth HD path, not its coordinates, interpolation or sprite art. */
export const C64_STRAIGHT_TICKS = 24
export const C64_CURVE_TICKS = 15
const CURVE_FACTOR = C64_STRAIGHT_TICKS / C64_CURVE_TICKS

function outgoingIsCurve(previous:Vertex | undefined, from:Vertex, to:Vertex):boolean {
  if (!previous || from.stationIdx >= 0) return false
  const ax=previous.px-from.px,ay=previous.py-from.py,bx=to.px-from.px,by=to.py-from.py
  return (ax!==0||ay!==0)&&(bx!==0||by!==0)&&Math.abs(ax*bx+ay*by)<0.01
}

/** Distance in graph edges during this web step, splitting at the half-edge
 * tile boundary so crossing it in mid-step does not add or lose time. */
export function c64SmoothTravelDistance(level:LevelGraph,r:Robot,dt:number):number {
  if(dt<=0||r.speed<=0)return 0
  const before=r.t<0.5
  const firstCurve=outgoingIsCurve(r.previousVertex,r.from,r.to)
  const secondCurve=takesCurveAt(level,r,r.to)
  const firstRate=r.speed*(before&&firstCurve?CURVE_FACTOR:!before&&secondCurve?CURVE_FACTOR:1)
  if(!before)return dt*firstRate
  const toBoundary=0.5-r.t
  const firstDistance=dt*firstRate
  if(firstDistance<=toBoundary)return firstDistance
  const rest=dt-toBoundary/firstRate
  return toBoundary+rest*r.speed*(secondCurve?CURVE_FACTOR:1)
}

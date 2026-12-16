import type { Edge, LevelGraph, Vertex } from '../level'
import type { Robot } from '../engine/types'
import { curvePoint } from './trackCurve'

/** The committed (or currently selected) exit, as used for drawing a turn. */
function curveExit(level: LevelGraph, r: Robot, v: Vertex): Edge | undefined {
  if (r.forcedExit && v === r.to) return r.forcedExit
  if (v.junctionIdx >= 0) {
    const j=level.junctions[v.junctionIdx], pair=j.pairings[j.state], i=v.edges.indexOf(r.edge)
    return pair.includes(i) ? v.edges[pair[0] === i ? pair[1] : pair[0]] : undefined
  }
  return v.deg === 2 ? v.edges.find(e=>e!==r.edge) : undefined
}

export function takesCurveAt(level: LevelGraph, r: Robot, v: Vertex): boolean {
  if (v.stationIdx >= 0) return false
  const e=curveExit(level,r,v)
  if (!e) return false
  const next=e.a===v?e.b:e.a, prev=r.edge.a===v?r.edge.b:r.edge.a
  const ax=prev.px-v.px,ay=prev.py-v.py,bx=next.px-v.px,by=next.py-v.py
  return Math.abs(ax*bx+ay*by)<0.01 && (ax!==0||ay!==0) && (bx!==0||by!==0)
}

/** Convert a graph position to exactly the arc used for drawing the robot. */
export function projectRobotOnCurve(level: LevelGraph, r: Robot, x: number, y: number, ux: number, uy: number) {
  const apply = (v: Vertex, incoming: Vertex, outgoing: Vertex, progress: number) => {
    const al=Math.hypot(incoming.px-v.px,incoming.py-v.py)||1
    const bl=Math.hypot(outgoing.px-v.px,outgoing.py-v.py)||1
    const ax=(incoming.px-v.px)/al, ay=(incoming.py-v.py)/al
    const bx=(outgoing.px-v.px)/bl, by=(outgoing.py-v.py)/bl
    if (Math.abs(ax*bx+ay*by)>0.01) return null
    return {
      ...curvePoint(v.px,v.py,ax,ay,bx,by,progress),
      progress,
      incomingX: -ax,
      incomingY: -ay,
      outgoingX: bx,
      outgoingY: by,
    }
  }
  let p: (ReturnType<typeof curvePoint> & {progress:number; incomingX:number; incomingY:number; outgoingX:number; outgoingY:number}) | null = null
  const from=r.from, to=r.to
  if (r.previousVertex && from.stationIdx < 0) {
    const outLen=Math.hypot(to.px-from.px,to.py-from.py)||1
    const ox=(to.px-from.px)/outLen, oy=(to.py-from.py)/outLen
    const d=(x-from.px)*ox+(y-from.py)*oy
    const ilen=Math.hypot(r.previousVertex.px-from.px,r.previousVertex.py-from.py)||1
    const ix=(r.previousVertex.px-from.px)/ilen, iy=(r.previousVertex.py-from.py)/ilen
    const incomingDist=(x-from.px)*ix+(y-from.py)*iy
    if(d>=-0.01&&d<=12&&incomingDist<0.01) p=apply(from,r.previousVertex,to,0.5+d/24)
    else if(r.bendN>0&&incomingDist>=0&&incomingDist<=12) p=apply(from,r.previousVertex,to,0.5-incomingDist/24)
  }
  if(!p && to.stationIdx<0) {
    const len=Math.hypot(to.px-from.px,to.py-from.py)||1, d=Math.hypot(to.px-x,to.py-y)
    const exit=curveExit(level,r,to)
    if(exit && d<=Math.min(12,len) && (r.state!=='blocked'||r.committed)) {
      const next=exit.a===to?exit.b:exit.a
      p=apply(to,from,next,0.5-d/24)
    }
  }
  return p ? {...p,curved:true as const} : {x,y,ux,uy,curved:false as const}
}

export function robotCurvePosition(level: LevelGraph, r: Robot) {
  const x=r.from.px+(r.to.px-r.from.px)*r.t
  const y=r.from.py+(r.to.py-r.from.py)*r.t
  return projectRobotOnCurve(level,r,x,y,r.to.px-r.from.px,r.to.py-r.from.py)
}

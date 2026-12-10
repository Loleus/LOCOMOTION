/** PATH ROUTING helpers — pure graph functions split out of Engine (verbatim
 *  bodies): BFS distance maps for destination-seeking robots and the 4-way
 *  crossing exit choice. No engine state — fully testable in isolation. */
import { CELL, type Edge, type LevelGraph, type Vertex } from '../level'

/** BFS distances over the undirected graph, seeded at the destination station */
export function bfsDistances(level: LevelGraph, dest: number): Map<Vertex, number> {
  const dist = new Map<Vertex, number>()
  const goal = level.stations[dest]?.vertex
  if (goal) {
    dist.set(goal, 0)
    const q: Vertex[] = [goal]
    while (q.length) {
      const v = q.shift()!
      const d = dist.get(v)!
      for (const e of v.edges) {
        const o = e.a === v ? e.b : e.a
        if (!dist.has(o)) {
          dist.set(o, d + 1)
          q.push(o)
        }
      }
    }
  }
  return dist
}

/** 4-way crossing: the robot CLOSES its route — it takes the branch
 *  (PROF ghost mode: junctions too — BFS-optimal exit, no switch read)
 *  that leads to its destination station (BFS distances), preferring
 *  straight through when straight is at least as good (original
 *  pass-through behaviour for crossings on the way) */
export function chooseCrossingExit(v: Vertex, from: Vertex, entryEdge: Edge, dmap: Map<Vertex, number>): Edge | null {
  const score = (e: Edge) => {
    const o = e.a === v ? e.b : e.a
    return dmap.get(o) ?? 9999
  }
  const dx = v.px - from.px
  const dy = v.py - from.py
  const straight = v.edges.find((e) => {
    const o = e.a === v ? e.b : e.a
    return o !== from && (o.px - v.px) * dx + (o.py - v.py) * dy > 0 && Math.abs((o.px - v.px) * dy - (o.py - v.py) * dx) < 1
  })
  let best = straight ?? null
  let bestScore = best ? score(best) : 9999
  for (const e of v.edges) {
    if (e === entryEdge || e === best) continue
    const sc = score(e)
    if (sc < bestScore) {
      bestScore = sc
      best = e
    }
  }
  return best ?? v.edges.find((e) => e !== entryEdge) ?? null
}

/** A switch owns exactly its board tile; adjacent tiles never select it. */
export function junctionAtTile(level: { junctions: { idx: number; vertex: { px: number; py: number } }[] }, px: number, py: number): number {
  if (px < 0 || py < 0) return -1
  const x = Math.floor(px / CELL), y = Math.floor(py / CELL)
  const j = level.junctions.find(j => Math.floor(j.vertex.px / CELL) === x && Math.floor(j.vertex.py / CELL) === y)
  return j?.idx ?? -1
}

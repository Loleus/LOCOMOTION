import { buildGraph, type RawLevel } from './level'

/**
 * User-made boards (plan editor). The editor state is a per-tile 4-bit
 * connection mask (N=1, E=2, S=4, W=8) — the carve model of the REVOLVE
 * generator: dragging between two adjacent tiles opens a channel on BOTH
 * sides. From the mask we derive the RawLevel polylines (unit segments
 * between tile centres, same units as the campaign boards), and the
 * junction list is DERIVED FROM THE GRAPH (every degree-3 vertex), so the
 * player never has to think about switch placement.
 */
export const EDITOR_W = 10
export const EDITOR_H = 8

const tmpRaw = (edges: number[][], stations: [number, number][]): RawLevel => ({
  name: 'U:tmp',
  W: EDITOR_W,
  H: EDITOR_H,
  tiles: [],
  edges,
  junctions: [],
  crossings: [],
  deadends: [],
  stations,
})

/** every degree-3 vertex becomes a switch tile, in tile coords (t+0.5 units) */
export function deriveJunctions(edges: number[][]): [number, number][] {
  const g = buildGraph(-1, tmpRaw(edges, []))
  return g.vertices.filter((v) => v.deg === 3).map((v) => [v.kx / 2, v.ky / 2])
}

/** editor connection mask -> RawLevel ready for registerCustomLevel() */
export function customRaw(b: { name: string; edges: number[][]; stations: [number, number][] }): RawLevel {
  const name = b.name.startsWith('U:') ? b.name : 'U:' + b.name
  // editor stations are INT tile coords; the graph wants tile-centre (t+0.5)
  const st = b.stations.map(([x, y]) => [x + 0.5, y + 0.5] as [number, number])
  return { name, W: EDITOR_W, H: EDITOR_H, tiles: [], edges: b.edges, junctions: deriveJunctions(b.edges), crossings: [], deadends: [], stations: st }
}

/** connection mask -> unit-segment polylines (E and S only; N/W come from the neighbour) */
export function edgesFromConns(conns: number[][]): number[][] {
  const out: number[][] = []
  for (let y = 0; y < EDITOR_H; y++) {
    for (let x = 0; x < EDITOR_W; x++) {
      const c = conns[y]?.[x] ?? 0
      if (c & 2 && x + 1 < EDITOR_W) out.push([x + 0.5, y + 0.5, x + 1.5, y + 0.5])
      if (c & 4 && y + 1 < EDITOR_H) out.push([x + 0.5, y + 0.5, x + 0.5, y + 1.5])
    }
  }
  return out
}

/** polylines -> connection mask (for editing a saved board) */
export function connsFromEdges(edges: number[][]): number[][] {
  const c: number[][] = Array.from({ length: EDITOR_H }, () => Array(EDITOR_W).fill(0))
  for (const pl of edges) {
    for (let i = 0; i + 3 < pl.length; i += 2) {
      const x0 = Math.floor(pl[i])
      const y0 = Math.floor(pl[i + 1])
      const x1 = Math.floor(pl[i + 2])
      const y1 = Math.floor(pl[i + 3])
      const dx = x1 - x0
      const dy = y1 - y0
      if (Math.abs(dx) + Math.abs(dy) !== 1) continue
      if (dx === 1) { c[y0][x0] |= 2; c[y1][x1] |= 8 }
      else if (dx === -1) { c[y0][x0] |= 8; c[y1][x1] |= 2 }
      else if (dy === 1) { c[y0][x0] |= 4; c[y1][x1] |= 1 }
      else if (dy === -1) { c[y0][x0] |= 1; c[y1][x1] |= 4 }
    }
  }
  return c
}

/** null = playable, otherwise a Polish error message for the toast */
export function validateDraft(edges: number[][], stations: [number, number][]): string | null {
  if (stations.length < 2) return 'Dodaj co najmniej 2 stacje (narzędzie STACJA).'
  if (!edges.length) return 'Narysuj tory — przeciągnij między sąsiednimi kafelkami.'
  const st = stations.map(([x, y]) => [x + 0.5, y + 0.5] as [number, number])
  const g = buildGraph(-1, tmpRaw(edges, st))
  // the graph SNAPS stations to the nearest vertex — a station next to the
  // track would silently ride a far vertex, so require an actual vertex AT
  // the station's tile centre
  const centreKeys = new Set(g.vertices.map((v) => v.kx + ',' + v.ky))
  for (const [sx, sy] of stations) {
    if (!centreKeys.has(sx * 2 + 1 + ',' + (sy * 2 + 1))) return 'Każda stacja musi stać NA torze (kafel z połączeniem).'
  }
  if (g.stations.length < 2) return 'Stacje muszą trafiać na tory (co najmniej 2).'
  // every station must be reachable from station 0
  const start = g.stations[0].vertex
  const seen = new Set<typeof start>([start])
  const queue = [start]
  while (queue.length) {
    const v = queue.pop()!
    for (const e of v.edges) {
      const o = e.a === v ? e.b : e.a
      if (!seen.has(o)) {
        seen.add(o)
        queue.push(o)
      }
    }
  }
  for (const s2 of g.stations) {
    if (!seen.has(s2.vertex)) return 'Któraś stacja jest odcięta od reszty torów.'
  }
  return null
}

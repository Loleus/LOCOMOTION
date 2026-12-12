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

/**
 * ORIGINAL editor piece set (C64/Amiga screens): discrete track tiles
 * STAMPED onto the empty grass board — straights, curves, switches, the
 * crossing and the lettered stations — plus the eraser. Each piece is a
 * 4-bit connection mask (N=1, E=2, S=4, W=8), exactly the tile model of
 * the C64 board data (port bitmask at $9A21), so stamping a piece is the
 * authentic "układanie kafli" and the whole engine/graph pipeline is
 * reused unchanged.
 */
export interface EditorPiece {
  id: string
  label: string
  mask: number
  station: boolean
}
export const EDITOR_PIECES: EditorPiece[] = [
  { id: 'ns', label: 'PROSTO N-S', mask: 1 | 4, station: false },
  { id: 'ew', label: 'PROSTO E-W', mask: 2 | 8, station: false },
  { id: 'ne', label: 'ŁUK N-E', mask: 1 | 2, station: false },
  { id: 'nw', label: 'ŁUK N-W', mask: 1 | 8, station: false },
  { id: 'se', label: 'ŁUK S-E', mask: 4 | 2, station: false },
  { id: 'sw', label: 'ŁUK S-W', mask: 4 | 8, station: false },
  { id: 't-nes', label: 'ZWROTNICA N-E-S', mask: 1 | 2 | 4, station: false },
  { id: 't-new', label: 'ZWROTNICA N-E-W', mask: 1 | 2 | 8, station: false },
  { id: 't-nsw', label: 'ZWROTNICA N-S-W', mask: 1 | 4 | 8, station: false },
  { id: 't-esw', label: 'ZWROTNICA E-S-W', mask: 2 | 4 | 8, station: false },
  { id: 'cross', label: 'ZWROTNICA N-E-S-W', mask: 1 | 2 | 4 | 8, station: false },
  { id: 'st-n', label: 'STACJA wjazd z N', mask: 1, station: true },
  { id: 'st-e', label: 'STACJA wjazd z E', mask: 2, station: true },
  { id: 'st-s', label: 'STACJA wjazd z S', mask: 4, station: true },
  { id: 'st-w', label: 'STACJA wjazd z W', mask: 8, station: true },
]
export const PIECE_ERASE = 'erase'
/** editor station cap (engine letters run A..L; the editor palette offers A..F) */
export const EDITOR_MAX_STATIONS = 6

/** one 3x3 icon board per piece: the stamped tile at the centre + stubs
 *  running out of the frame, so every open port renders as in-game rail */
export function iconEdges(mask: number): number[][] {
  const C = [1.5, 1.5]
  const port: Record<number, [number, number, number, number]> = {
    1: [1.5, 1.0, 1.5, 0.0],
    2: [2.0, 1.5, 3.0, 1.5],
    4: [1.5, 2.0, 1.5, 3.0],
    8: [1.0, 1.5, 0.0, 1.5],
  }
  const out: number[][] = []
  for (const bit of [1, 2, 4, 8]) {
    if (mask & bit) {
      const [mx, my, ox, oy] = port[bit]
      out.push([C[0], C[1], mx, my])
      out.push([mx, my, ox, oy])
    }
  }
  return out
}

const tmpRaw = (edges: number[][], stations: [number, number][], w = EDITOR_W, h = EDITOR_H): RawLevel => ({
  name: 'U:tmp',
  W: w,
  H: h,
  tiles: [],
  edges,
  junctions: [],
  crossings: [],
  deadends: [],
  stations,
})

/** every degree-3 vertex becomes a switch tile, in tile coords (t+0.5 units) */
export function deriveJunctions(edges: number[][], w = EDITOR_W, h = EDITOR_H): [number, number][] {
  const g = buildGraph(-1, tmpRaw(edges, [], w, h))
  return g.vertices.filter((v) => v.deg === 3).map((v) => [v.kx / 2, v.ky / 2])
}

/** editor connection mask -> RawLevel ready for registerCustomLevel();
 *  w/h override lets callers build smaller boards (palette icons = 3x3) */
export function customRaw(b: { name: string; edges: number[][]; stations: [number, number][]; w?: number; h?: number }): RawLevel {
  const name = b.name.startsWith('U:') ? b.name : 'U:' + b.name
  const W = b.w ?? EDITOR_W
  const H = b.h ?? EDITOR_H
  // editor stations are INT tile coords; the graph wants tile-centre (t+0.5).
  // SCAN ORDER (row-major) — the engine letters stations in list order and
  // the original assigned letters in scan order ($7321), so the editor
  // overlay and the game chips always agree
  const st = b.stations
    .map(([x, y]) => [x + 0.5, y + 0.5] as [number, number])
    .sort((p, q) => p[1] - q[1] || p[0] - q[0])
  return { name, W, H, tiles: [], edges: b.edges, junctions: deriveJunctions(b.edges, W, H), crossings: [], deadends: [], stations: st }
}

/** connection mask -> polylines. PIECE-STAMP model (the original editor):
 *  a port renders EVEN WITHOUT a matching neighbour — matched pairs give one
 *  centre-to-centre edge, every unmatched port gives a STUB to the shared
 *  tile boundary (isolated pieces look exactly like their palette icons;
 *  the old E/S-only emission made N/W pieces ('nw' arc, station-w) render
 *  EMPTY = "arcs erase, straights paint half-arcs"). */
export function edgesFromConns(conns: number[][], stations?: [number, number][]): number[][] {
  const out: number[][] = []
  // STATION ACCEPTANCE: a station tile accepts track ONLY from its entry
  // side (its mask bit). A neighbour's unmatched port must NOT draw a stub
  // touching the station's other edges — that read as "the station takes
  // track from every side". stationMask(x,y) = the station cell's own mask.
  const stSet = new Set<string>((stations ?? []).map(([sx, sy]) => sx + ',' + sy))
  const stationMask = (sx: number, sy: number): number => {
    if (!stSet.has(sx + ',' + sy)) return -1
    return conns[sy]?.[sx] ?? 0
  }
  // does the station at (sx,sy) accept a track coming FROM direction dir?
  // (dir = the neighbour's facing bit: N=1 E=2 S=4 W=8; the station's
  // accepting port is the OPPOSITE edge)
  const accepts = (sm: number, dir: number): boolean => {
    const need = dir === 1 ? 4 : dir === 2 ? 8 : dir === 4 ? 1 : 2
    return (sm & need) !== 0
  }
  for (let y = 0; y < EDITOR_H; y++) {
    for (let x = 0; x < EDITOR_W; x++) {
      const c = conns[y]?.[x] ?? 0
      if (!c) continue
      const n = conns[y - 1]?.[x] ?? 0
      const s = conns[y + 1]?.[x] ?? 0
      const w = conns[y]?.[x - 1] ?? 0
      const e = conns[y]?.[x + 1] ?? 0
      const cx = x + 0.5
      const cy = y + 0.5
      if (c & 2) {
        // EAST: full centre-to-centre edge when the neighbour reciprocates
        // (emitted by THIS tile only), otherwise a stub to the boundary —
        // but NEVER into a station that does not accept from that side
        if (e & 8) out.push([cx, cy, x + 1.5, cy])
        else if (stationMask(x + 1, y) < 0 || accepts(stationMask(x + 1, y), 2)) out.push([cx, cy, x + 1.0, cy])
      }
      if (c & 4) {
        if (s & 1) out.push([cx, cy, cx, y + 1.5])
        else if (stationMask(x, y + 1) < 0 || accepts(stationMask(x, y + 1), 4)) out.push([cx, cy, cx, y + 1.0])
      }
      // NORTH/WEST: the full edge is emitted by the neighbour's S/E case —
      // here only the unmatched-port stub remains (station refusal applies)
      if (c & 1 && !(n & 4) && (stationMask(x, y - 1) < 0 || accepts(stationMask(x, y - 1), 1))) out.push([cx, cy, cx, y])
      if (c & 8 && !(w & 2) && (stationMask(x - 1, y) < 0 || accepts(stationMask(x - 1, y), 8))) out.push([cx, cy, x, cy])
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
  if (stations.length < 2) return 'Dodaj co najmniej 2 stacje (kafel STACJA z palety).'
  if (!edges.length) return 'Układaj tory — klikaj/draguj kafle z palety.'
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

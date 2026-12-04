import rawData from '../data/levels.json'

export interface RawLevel {
  name: string
  W: number
  H: number
  /** polylines in tile-center coords: [x0,y0,x1,y1,...] */
  edges: number[][]
  junctions: [number, number][]
  crossings: [number, number][]
  deadends: [number, number][]
  stations: [number, number][]
}

export const CELL = 24 // px per C64 character cell

export interface Vertex {
  /** half-tile grid coords (tile center = 2t+1) */
  kx: number
  ky: number
  px: number
  py: number
  edges: Edge[]
  deg: number
  junctionIdx: number // -1 if not switchable
  crossing: boolean
  stationIdx: number // -1 if not a station
}

export interface Edge {
  a: Vertex
  b: Vertex
  key: string
}

export interface Station {
  idx: number
  letter: string
  px: number
  py: number
  vertex: Vertex
}

export interface Junction {
  idx: number
  vertex: Vertex
  state: 0 | 1
  pairings: [number, number][]
}

export interface LevelGraph {
  idx: number
  name: string
  W: number
  H: number
  widthPx: number
  heightPx: number
  vertices: Vertex[]
  edges: Edge[]
  junctions: Junction[]
  stations: Station[]
}

const keyOf = (kx: number, ky: number) => kx + ',' + ky

export function buildGraph(idx: number, raw: RawLevel): LevelGraph {
  const vertexMap = new Map<string, Vertex>()
  const getV = (kx: number, ky: number): Vertex => {
    const k = keyOf(kx, ky)
    let v = vertexMap.get(k)
    if (!v) {
      v = { kx, ky, px: kx * (CELL / 2), py: ky * (CELL / 2), edges: [], deg: 0, junctionIdx: -1, crossing: false, stationIdx: -1 }
      vertexMap.set(k, v)
    }
    return v
  }

  const edges: Edge[] = []
  const addEdge = (a: Vertex, b: Vertex) => {
    if (a === b) return
    const key = a.kx < b.kx || (a.kx === b.kx && a.ky < b.ky) ? keyOf(a.kx, a.ky) + '|' + keyOf(b.kx, b.ky) : keyOf(b.kx, b.ky) + '|' + keyOf(a.kx, a.ky)
    if (a.edges.some((e) => e.key === key)) return
    const e: Edge = { a, b, key }
    edges.push(e)
    a.edges.push(e)
    b.edges.push(e)
  }

  // tile center -> half-grid key
  const centerKey = (tx: number, ty: number) => [tx * 2 + 1, ty * 2 + 1] as const
  // polyline point (already tile+0.5) -> half-grid key
  const polyKey = (v: number) => Math.round(v * 2)

  for (const pl of raw.edges) {
    for (let i = 0; i + 3 < pl.length; i += 2) {
      const [x0, y0] = [polyKey(pl[i]), polyKey(pl[i + 1])]
      const [x1, y1] = [polyKey(pl[i + 2]), polyKey(pl[i + 3])]
      addEdge(getV(x0, y0), getV(x1, y1))
    }
  }

  const vertices = [...vertexMap.values()]
  for (const v of vertices) {
    v.deg = v.edges.length
    v.crossing = v.deg >= 4
  }

  // switchable junctions: exactly degree 3
  const junctions: Junction[] = []
  for (const [jx, jy] of raw.junctions) {
    const [kx, ky] = [polyKey(jx), polyKey(jy)]
    const v = vertexMap.get(keyOf(kx, ky))
    if (!v || v.deg !== 3) continue
    const pairings: [number, number][] = []
    for (let out = 0; out < 3; out++) {
      const pair: number[] = []
      for (let i = 0; i < 3; i++) if (i !== out) pair.push(i)
      pairings.push([pair[0], pair[1]])
    }
    junctions.push({ idx: junctions.length, vertex: v, state: 0, pairings: [pairings[0], pairings[1]] })
    v.junctionIdx = junctions.length - 1
  }

  // stations: snap exported node coords to nearest existing vertex
  const stations: Station[] = []
  const letters = 'ABCDEFGH'
  for (const [sx, sy] of raw.stations) {
    const [kx, ky] = [polyKey(sx), polyKey(sy)]
    let best: Vertex | null = null
    let bestD = Infinity
    for (const v of vertices) {
      const d = (v.kx - kx) * (v.kx - kx) + (v.ky - ky) * (v.ky - ky)
      if (d < bestD) {
        bestD = d
        best = v
      }
    }
    if (!best) continue
    if (best.stationIdx >= 0) {
      let alt: Vertex | null = null
      let altD = Infinity
      for (const v of vertices) {
        if (v.stationIdx >= 0) continue
        const d = (v.kx - kx) * (v.kx - kx) + (v.ky - ky) * (v.ky - ky)
        if (d < altD) {
          altD = d
          alt = v
        }
      }
      if (!alt) continue
      best = alt
    }
    best.stationIdx = stations.length
    stations.push({ idx: stations.length, letter: letters[stations.length % 8], px: best.px, py: best.py, vertex: best })
  }

  return {
    idx,
    name: raw.name,
    W: raw.W,
    H: raw.H,
    widthPx: raw.W * CELL,
    heightPx: raw.H * CELL,
    vertices,
    edges,
    junctions,
    stations,
  }
}

export const RAW_LEVELS = rawData as unknown as RawLevel[]
export const LEVEL_COUNT = RAW_LEVELS.length

export function buildLevel(idx: number): LevelGraph {
  return buildGraph(idx, RAW_LEVELS[idx])
}

/** Progress passwords: PASSWORDS[i] unlocks level i+1 (index 0 unused). 36 levels = 12 boards x 3 levels. */
export const PASSWORDS = ['',
  'ROBO','GEAR','WREN','PIST','COGS','BOLT','FUSE','WIRE','DYNO','STEM','RAIL','TURB',
  'SERV','CRNK','VALV','WELD','RIVT','ANVL','MOTR','DRIL','AXLE','SPNG','SOCK','PSTN',
  'TORQ','GASK','SOLR','CAMS','SPRO','MAGN','COIL','PLAS','NUTS','JAWS','SAWS','CHAS',
]

/** Display name of a 1-based level: 'A1' .. 'L3' (board letter + level digit). */
export function levelName(levelIdx1: number): string {
  return RAW_LEVELS[levelIdx1 - 1]?.name ?? String(levelIdx1)
}

/** Board letter ('A'..'L') and level digit (1..3) of a 1-based level index. */
export function boardLevelOf(levelIdx1: number): { board: string; level: number } {
  const n = levelName(levelIdx1)
  return { board: n[0], level: Number(n[1]) || 1 }
}

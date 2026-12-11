import rawData from '../data/levels.json'
import type { CustomBoardParams } from './storage'

/** A track board (BRETT 1-3 of a game) — the network layout.
 *  W/H are in TILE units (10x8, CELL px per tile); `tiles` = the original
 *  10x8 C64 tile-ID grid for the authentic art (sheets tiles_1..6.png, one
 *  per game pair A/B..K/L: tile t at ((t%10)*24,(t//10)*24) on sheet n). */
export interface RawLevel {
  name: string
  W: number
  H: number
  tiles: number[][]
  /** polylines in tile-center coords: [x0,y0,x1,y1,...] */
  edges: number[][]
  junctions: [number, number][]
  crossings: [number, number][]
  deadends: [number, number][]
  stations: [number, number][]
}

/** A playable level: original model = 12 games (A-L) x 9 levels, each level
 *  plays on one of the game's 3 boards with its own parameter set. */
export interface RawLevelMeta {
  name: string
  board: string
  orders: number
  time: number // countdown cycles, not wall-clock seconds
  traffic: number
  /** Exact original $3D scheduler reload; absent for custom boards. */
  spawnInterval?: number
  maxRobots: number
  speed: number
  /** C64 UNFALL-ZAEHLER (w3, $6C1A): tolerated collisions this level; 0 = game over */
  crashes?: number
  /** C64 game-tick seconds — paces the station announcement blink */
  tick?: number
  /** Custom editor option: show each train's destination marker. */
  destInfo?: boolean
}

export const CELL = 24 // px per board tile (a 3x3-char C64 tile, native 24x24 px)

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
  state: number // index of the currently connected pair of arms
  pairings: [number, number][]
}

export interface LevelGraph {
  idx: number
  name: string
  W: number
  H: number
  widthPx: number
  heightPx: number
  /** original tile-ID grid (10x8) for the authentic renderer */
  tiles: number[][]
  /** tile-sheet number 1-6 (SHAPESn charset of the game pair A/B..K/L) */
  sheetN: number
  vertices: Vertex[]
  edges: Edge[]
  junctions: Junction[]
  stations: Station[]
}

const keyOf = (kx: number, ky: number) => kx + ',' + ky

/**
 * C64 tile IDs 01–12 toggle in pairs ($6D10). These are the two
 * connected ports in the ORIGINAL initial tile and its alternate state.
 * N/E/S/W correspond to the port mask at $9A21. A four-arm switch
 * connects opposite arms only; a three-arm switch has one common stem.
 *
 * The keys are the DECIMAL values of the original tile codes, so $01 is 1
 * and $12 is 18. The values are the arms the original's tile scripts
 * connect; `game/tools/c64-route-parity-test.ts` checks every entry
 * against the wiring the ROM tile table produces.
 */
export const TILE_PAIRS: Record<number, [string, string]> = {
  1: ['E', 'W'], 2: ['N', 'S'],
  3: ['N', 'S'], 4: ['E', 'S'], 5: ['N', 'S'], 6: ['S', 'W'],
  7: ['N', 'S'], 8: ['N', 'E'], 9: ['N', 'S'], 10: ['N', 'W'],
  11: ['E', 'W'], 12: ['S', 'W'], 13: ['E', 'W'], 14: ['N', 'W'],
  15: ['E', 'W'], 16: ['E', 'S'], 17: ['E', 'W'], 18: ['N', 'E'],
}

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

  const junctions: Junction[] = []
  for (const v of vertices) {
    const named = raw.junctions.some(([x, y]) => polyKey(x) === v.kx && polyKey(y) === v.ky)
    // $6D10 also toggles straight stop signals 25↔26 and 27↔28.
    // Unlike a Y switch, these have two arms and a fully closed state.
    const tile = raw.tiles[Math.floor(v.ky / 2)]?.[Math.floor(v.kx / 2)]
    const signal = v.deg === 2 && tile >= 25 && tile <= 28
    if (!(signal || v.deg === 4 || (v.deg === 3 && named))) continue
    const directions: string[] = v.edges.map((e) => {
      const o = e.a === v ? e.b : e.a
      const dx = o.px - v.px, dy = o.py - v.py
      return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N')
    })
    const pair = (a: string, b: string): [number, number] => [directions.indexOf(a), directions.indexOf(b)]
    const initial = TILE_PAIRS[tile]
    const alternate = TILE_PAIRS[tile % 2 === 1 ? tile + 1 : tile - 1]
    let pairings: [number, number][]
    if (signal) {
      // $C979: 25/27 have null pointers in both directions; 26/28
      // permit the straight path. -1 denotes no open route, not an edge.
      const closed: [number, number] = [-1, -1], open: [number, number] = [0, 1]
      pairings = tile === 25 || tile === 27 ? [closed, open] : [open, closed]
    } else if (initial && alternate && [...initial, ...alternate].every((d) => directions.includes(d))) {
      pairings = [pair(...initial), pair(...alternate)]
    } else if (v.deg === 4) {
      pairings = [pair('E', 'W'), pair('N', 'S')]
    } else {
      // Editor boards have no original tile ID; choose a stable stem on the
      // straight axis, with two branches, rather than allowing every pair.
      const stem = directions.includes('N') && directions.includes('S') ? 'N' : 'W'
      const branches = directions.filter((d) => d !== stem)
      pairings = [pair(stem, branches[0]), pair(stem, branches[1])]
    }
    junctions.push({ idx: junctions.length, vertex: v, state: 0, pairings })
    v.junctionIdx = junctions.length - 1
    v.crossing = false
  }

  // stations: snap exported node coords to nearest existing vertex
  // (BEFORE junctions: a station tile wins its cell — a switch must never
  // be assigned to (and cover) a station tile)
  const stations: Station[] = []
  const letters = 'ABCDEFGHIJKL' // C64 stations: up to 12 lettered slots per board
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
    stations.push({ idx: stations.length, letter: letters[stations.length % 12], px: best.px, py: best.py, vertex: best })
  }

  // a station tile WINS its cell: drop switch tiles that landed on (and would
  // cover) a station, then reindex the surviving junctions
  const switchTiles: Junction[] = []
  for (const v of vertices) if (v.junctionIdx >= 0) v.junctionIdx = -1
  for (const j of junctions) {
    if (j.vertex.stationIdx >= 0) {
      j.vertex.crossing = j.vertex.deg >= 4
      continue
    }
    j.idx = switchTiles.length
    j.vertex.junctionIdx = switchTiles.length
    switchTiles.push(j)
  }

  return {
    idx,
    name: raw.name,
    W: raw.W,
    H: raw.H,
    widthPx: raw.W * CELL,
    heightPx: raw.H * CELL,
    tiles: raw.tiles,
    sheetN: 1 + ((raw.name.charCodeAt(0) - 65) >> 1),
    vertices,
    edges,
    junctions: switchTiles,
    stations,
  }
}

const DATA = rawData as unknown as { boards: RawLevel[]; levels: RawLevelMeta[] }
export const BOARDS = DATA.boards // 36 boards (12 games x BRETT 1-3)
// Campaign limits are the original C64 20 + orders × time-per-order.
export const RAW_LEVELS = DATA.levels
export const LEVEL_COUNT = RAW_LEVELS.length
export const LEVELS_PER_GAME = 9

const boardIdxByName = new Map(BOARDS.map((b, i) => [b.name, i]))
const graphCache = new Map<number, LevelGraph>()

/** Build (and cache) the board graph a level plays on. idx is 0-based level index. */
/** Register (or update) a USER-MADE board from the editor: appends to
 *  BOARDS + RAW_LEVELS so buildLevel()/paramsForLevel() work by index.
 *  Returns the 1-based level index to play. Names are namespaced 'U:' so
 *  they can never collide with the campaign (A1..L3). Updating a name
 *  invalidates its cached graph. */
export function registerCustomLevel(raw: RawLevel, customParams?: CustomBoardParams): number {
  const densityValue = customParams?.density
  const density: CustomBoardParams['density'] = densityValue === 'low' || densityValue === 'medium' || densityValue === 'high' ? densityValue : 'high'
  const speedValue = customParams?.speed
  const speed: CustomBoardParams['speed'] = speedValue === 'slow' || speedValue === 'normal' || speedValue === 'fast' ? speedValue : 'normal'
  const intParam = (value: number | undefined, fallback: number, min: number, max: number) =>
    Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value!))) : fallback
  const orders = intParam(customParams?.orders, 1, 1, 99)
  const timePerOrder = intParam(customParams?.timePerOrder, 130, 1, 999)
  const meta: RawLevelMeta = {
    name: raw.name,
    board: raw.name,
    orders,
    time: customParams ? 20 + orders * timePerOrder : 150,
    traffic: customParams ? ({ low: 4, medium: 2, high: 0.5 } as const)[density] : 0.5,
    maxRobots: intParam(customParams?.maxRobots, 6, 1, 12),
    speed: customParams ? ({ slow: 0.35, normal: 0.6, fast: 0.9 } as const)[speed] : 0.6,
    crashes: intParam(customParams?.crashes, 6, 0, 99),
    tick: 0.02,
    destInfo: typeof customParams?.destInfo === 'boolean' ? customParams.destInfo : true,
  }
  const existingBoard = boardIdxByName.get(raw.name)
  if (existingBoard !== undefined) {
    BOARDS[existingBoard] = raw
    graphCache.delete(existingBoard)
  } else {
    boardIdxByName.set(raw.name, BOARDS.length)
    BOARDS.push(raw)
  }
  const lvlIdx0 = RAW_LEVELS.findIndex((m) => m.name === raw.name)
  if (lvlIdx0 >= 0) RAW_LEVELS[lvlIdx0] = meta
  else RAW_LEVELS.push(meta)
  return lvlIdx0 >= 0 ? lvlIdx0 + 1 : RAW_LEVELS.length
}

export function buildLevel(idx: number): LevelGraph {
  const meta = RAW_LEVELS[idx]
  const bIdx = boardIdxByName.get(meta.board) ?? 0
  let g = graphCache.get(bIdx)
  if (!g) {
    g = buildGraph(bIdx, BOARDS[bIdx])
    graphCache.set(bIdx, g)
  }
  return g
}

/** 1-based level index at which game g1 (1 = B, 11 = L) starts. */
export function gameStartLevel(g1: number): number {
  return g1 * LEVELS_PER_GAME + 1
}

/** Game letter ('A'..'L') of a 1-based level index. */
export function gameLetterOf(levelIdx1: number): string {
  return levelName(levelIdx1)[0]
}

/** Display name of a 1-based level: 'A1'..'A9', 'B1'..'B9', ... 'L9'. */
export function levelName(levelIdx1: number): string {
  return RAW_LEVELS[levelIdx1 - 1]?.name ?? String(levelIdx1)
}

/** Level metadata (board + parameters) of a 1-based level index. */
export function levelMeta(levelIdx1: number): RawLevelMeta {
  const m = RAW_LEVELS[levelIdx1 - 1]
  if (!m) throw new Error('bad level index ' + levelIdx1)
  return m
}

/** Board name ('A1'..'L3' = game letter + BRETT number) a level plays on. */
export function boardNameOf(levelIdx1: number): string {
  return RAW_LEVELS[levelIdx1 - 1]?.board ?? ''
}

/**
 * ORIGINAL passwords from the C64 code (table at $80F1: AYTB..AYTL).
 * PASSWORDS[i] unlocks game i+1 (B..L); the manual: you get it after
 * clearing level 9 of the previous game.
 */
export const PASSWORDS = ['AYTB', 'AYTC', 'AYTD', 'AYTE', 'AYTF', 'AYTG', 'AYTH', 'AYTI', 'AYTJ', 'AYTK', 'AYTL']

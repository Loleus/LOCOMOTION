import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {BOARDS, buildGraph, TILE_PAIRS} from '../src/game/level'

/**
 * Route parity between the original and the HD graph.
 *
 * `tools/c64_route_export.py` runs the ORIGINAL tile script interpreter
 * ($75CA-$7642) over every station of every campaign level and writes the
 * visited map cells as JSON.  The original does not search a graph: the
 * tile code of a cell owns a script per heading, and the script walks the
 * train to the next cell, where an `$FF` record carries the map index delta
 * and the new heading.
 *
 * This regression replays those routes on the HD graph that
 * `game/src/game/level.ts` builds and requires the SAME cells in the SAME
 * order, the SAME arms and the SAME length.  The HD graph must therefore
 *
 *   - have a vertex on every cell the original routes through,
 *   - connect the same neighbours (the port masks at $9A21),
 *   - pair the arms of a switch the way the original's tile scripts do,
 *   - keep the same state of every switch the original had.
 *
 * The HD switch pairing comes from the production table `TILE_PAIRS` in
 * `level.ts`.  The original's pairing comes from the tile scripts
 * themselves: a tile code owns one entry per heading and the script names
 * the arm the train leaves through.  The regression therefore also checks
 * that every `TILE_PAIRS` entry matches the wiring the original derives
 * from the ROM, and that the "alternate" tile of a switch is the one the
 * original's partner table at $6D10 names.
 *
 * The last cell of a route is the reason the train stops there:
 *   - `arrive`  — the cell carries the station platform ($FE): delivery.
 *   - `blocked` — the cell has no script for the arriving heading: the arm
 *     is closed, so the train waits at the cell boundary.
 *   - `wait`    — the script exists but carries no `$FF` record.
 *
 * Run it with `npm run test:routes` from the `game/` directory.
 */

type Step = {
  cell: [number, number]
  tile: number
  heading: number
  entry: string | null
  exit: string | null
  event: 'next' | 'arrive' | 'blocked' | 'wait'
}

type TileInfo = {
  tile: number
  mask: number
  arms: string[]
  kind: 'empty' | 'track' | 'switch' | 'signal' | 'station'
  partner: number
  wiring: [string, string][]
  partner_wiring?: [string, string][]
  closed?: boolean
}

type Exported = {
  levels: {
    level: number
    board: string
    grid: number[][]
    tiles: Record<string, TileInfo>
    stations: {
      index: number
      cell: [number, number]
      tile: number
      route: [number, number][]
      steps: Step[]
      final: 'arrive' | 'blocked' | 'wait'
    }[]
  }[]
}

/** The arms a tile code connects, sorted for a stable comparison. */
function armsOfWiring(wiring: [string, string][]): string {
  const arms = new Set<string>()
  for (const [entry, exit] of wiring) { arms.add(entry); arms.add(exit) }
  return [...arms].sort().join('')
}

const ARM_VECTORS: Record<string, [number, number]> = {
  N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0],
}
const OPPOSITE: Record<string, string> = {N: 'S', S: 'N', E: 'W', W: 'E'}

/**
 * The digest of every exported route.  It changes when the original's
 * routing changes; a deliberate change of the source data has to update
 * this constant together with the review of the diff.
 */
const ROUTE_DIGEST =
  'd6fc365fa83bdcdfd6fd031d80bdc92d280993563f55598a050a719ec30916df'

const out = spawnSync('python3', ['../tools/c64_route_export.py'],
  {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024})
assert.equal(out.status, 0, out.stderr)
const data = JSON.parse(out.stdout) as Exported
assert.equal(data.levels.length, 108, 'the export covers the whole campaign')

const boardByName = new Map(BOARDS.map(b => [b.name, b]))

type Vertex = {
  kx: number
  ky: number
  edges: any[]
  deg: number
  junctionIdx: number
  stationIdx: number
}

/** The arms of an HD vertex, in the order of its edges. */
function vertexArms(v: Vertex): string[] {
  return v.edges.map((e: any) => {
    const o = e.a === v ? e.b : e.a
    const dx = o.px - v.px, dy = o.py - v.py
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N')
  })
}

let totalStations = 0
let totalCells = 0
let totalSteps = 0
let totalSwitches = 0
let totalSignals = 0
const terminals: Record<string, number> = {arrive: 0, blocked: 0, wait: 0}
const problems: string[] = []
const digest = createHash('sha256')

for (const lvl of data.levels) {
  const raw = boardByName.get(lvl.board)
  assert.ok(raw, `level ${lvl.level} board ${lvl.board}`)
  const g = buildGraph(0, raw)

  // HD vertices sit on the half grid (kx, ky odd); the map cell of a
  // vertex is ((kx - 1) / 2, (ky - 1) / 2).
  const vertAt = new Map<string, Vertex>()
  for (const v of g.vertices) {
    vertAt.set(`${(v.kx - 1) / 2},${(v.ky - 1) / 2}`, v as unknown as Vertex)
  }

  // 1. The port masks of the original and the HD degrees must agree.
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 10; c++) {
      const tile = lvl.grid[r][c]
      const info = lvl.tiles[String(tile)]
      assert.ok(info, `tile ${tile} is described`)
      const v = vertAt.get(`${c},${r}`)
      totalCells++
      if (info.arms.length === 0) {
        if (v) problems.push(`${lvl.board} ${c},${r}: HD vertex on a cell without ports`)
        continue
      }
      if (!v) {
        problems.push(`${lvl.board} ${c},${r}: no HD vertex on a cell with ports`)
        continue
      }
      if (v.deg !== info.arms.length) {
        problems.push(`${lvl.board} ${c},${r}: original ${info.arms.length} ports, HD degree ${v.deg}`)
      }
      // the same arms, not only the same number of them
      const hdArms = vertexArms(v).slice().sort().join('')
      const srcArms = info.arms.slice().sort().join('')
      if (hdArms !== srcArms) {
        problems.push(`${lvl.board} ${c},${r}: original ports ${srcArms}, HD ports ${hdArms}`)
      }
    }
  }

  // 2. The production wiring table must agree with the ROM, and every
  //    switch of the level must start in the state the ROM describes.
  for (const key of Object.keys(lvl.tiles)) {
    const info = lvl.tiles[key]
    if (info.kind !== 'switch') continue
    const tile = info.tile
    const pair = TILE_PAIRS[tile]
    if (!pair) {
      problems.push(`${lvl.board}: no TILE_PAIRS entry for switch tile $${tile.toString(16)}`)
      continue
    }
    const source = armsOfWiring(info.wiring)
    const hd = [...pair].sort().join('')
    if (hd !== source) {
      problems.push(`${lvl.board}: TILE_PAIRS[${tile}] is ${hd}, the original wires ${source}`)
    }
    const alt = TILE_PAIRS[info.partner]
    if (!alt) {
      problems.push(`${lvl.board}: no TILE_PAIRS entry for the partner $${info.partner.toString(16)} of tile $${tile.toString(16)}`)
      continue
    }
    const altSource = armsOfWiring(info.partner_wiring ?? [])
    const altHd = [...alt].sort().join('')
    if (altHd !== altSource) {
      problems.push(`${lvl.board}: TILE_PAIRS[${info.partner}] is ${altHd}, the original wires ${altSource}`)
    }
  }

  // 3. Every HD junction must be in the state the original had: the
  //    wiring of the tile code of its cell (state 0) and the wiring of
  //    the other state of that switch (state 1).
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 10; c++) {
      const v = vertAt.get(`${c},${r}`)
      if (!v || v.junctionIdx < 0) continue
      const info = lvl.tiles[String(lvl.grid[r][c])]
      const j = g.junctions[v.junctionIdx]
      const arms = vertexArms(v)
      const paired = (pairing: [number, number]) =>
        pairing.map(i => arms[i]).filter(a => a !== undefined).sort().join('')
      if (info.kind === 'signal') {
        totalSignals++
        const closed = j.pairings[0].some(i => i < 0)
        if (closed !== !!info.closed) {
          problems.push(`${lvl.board} ${c},${r}: HD signal state is ${closed ? 'closed' : 'open'}, the original is ${info.closed ? 'closed' : 'open'}`)
        }
        continue
      }
      totalSwitches++
      const state = armsOfWiring(info.wiring)
      if (paired(j.pairings[0]) !== state) {
        problems.push(`${lvl.board} ${c},${r}: HD switch state 0 wires ${paired(j.pairings[0])}, the original wires ${state}`)
      }
      if (info.kind === 'switch' && j.pairings.length > 1) {
        const other = armsOfWiring(info.partner_wiring ?? [])
        if (paired(j.pairings[1]) !== other) {
          problems.push(`${lvl.board} ${c},${r}: HD switch state 1 wires ${paired(j.pairings[1])}, the original wires ${other}`)
        }
      }
    }
  }

  // 4. Replay every route of the original on the HD graph.
  for (const st of lvl.stations) {
    totalStations++
    const label = `level ${lvl.level} (${lvl.board}) station ${st.index} at ${st.cell}`
    let cell: [number, number] = st.cell
    let entry: string | null = null
    const visited: [number, number][] = [cell]

    // the train spawns on a platform
    const spawnVertex = vertAt.get(`${cell[0]},${cell[1]}`)
    if (!spawnVertex || spawnVertex.stationIdx < 0) {
      problems.push(`${label}: the route starts on ${cell}, which is not an HD station`)
    }

    for (const step of st.steps) {
      if (step.cell[0] !== cell[0] || step.cell[1] !== cell[1]) {
        problems.push(`${label}: the source route jumps to ${step.cell}, expected ${cell}`)
        break
      }
      const v = vertAt.get(`${cell[0]},${cell[1]}`)
      if (!v) { problems.push(`${label}: HD has no vertex at ${cell}`); break }

      const arms = vertexArms(v)
      let exit: string | null = null
      if (v.stationIdx >= 0) {
        // a platform: the train spawns on it and leaves through its only
        // port, and it reverses on that port when it arrives.
        if (arms.length !== 1) {
          problems.push(`${label}: the station at ${cell} has ${arms.length} arms`)
        }
        exit = entry === null ? (arms[0] ?? null) : entry
      } else if (v.junctionIdx >= 0) {
        const j = g.junctions[v.junctionIdx]
        const pairing = j.pairings[j.state]
        if (entry === null) {
          problems.push(`${label}: the train spawns on the switch at ${cell}`)
        } else if (pairing.some(i => i < 0)) {
          exit = null                       // a closed stop signal
        } else if (!pairing.some(i => arms[i] === entry)) {
          exit = null                       // the switch is closed on the train
        } else {
          const idx = arms.indexOf(entry)
          exit = arms[pairing[0] === idx ? pairing[1] : pairing[0]]
        }
      } else {
        // a plain piece of track: the train leaves through the other arm
        if (entry === null) {
          problems.push(`${label}: the train spawns on a plain cell at ${cell}`)
        } else {
          exit = arms.find(a => a !== entry) ?? null
          if (exit === null) {
            problems.push(`${label}: the cell at ${cell} has no second arm`)
          }
        }
      }

      if (exit !== step.exit) {
        problems.push(`${label}: at ${cell} the original leaves through ${step.exit}, the HD through ${exit}`)
        break
      }
      if (step.event === 'next') {
        if (exit === null) break
        const [dx, dy] = ARM_VECTORS[exit]
        cell = [cell[0] + dx, cell[1] + dy]
        visited.push(cell)
        entry = OPPOSITE[exit]
      }
    }

    // the source route and the replayed one must be the same cells
    const same = visited.length === st.route.length &&
      visited.every((p, i) => p[0] === st.route[i][0] && p[1] === st.route[i][1])
    if (!same) {
      problems.push(`${label}: the original route has ${st.route.length} cells, the HD ${visited.length}\n` +
        `  original ${JSON.stringify(st.route)}\n  HD       ${JSON.stringify(visited)}`)
    }

    // and the terminal must be the same reason
    const last = st.steps[st.steps.length - 1]
    terminals[st.final] = (terminals[st.final] ?? 0) + 1
    if (last.event !== st.final) {
      problems.push(`${label}: the terminal says ${st.final}, the last step says ${last.event}`)
    }
    const endVertex = vertAt.get(`${last.cell[0]},${last.cell[1]}`)
    if (st.final === 'arrive' && (!endVertex || endVertex.stationIdx < 0)) {
      problems.push(`${label}: the route arrives at ${last.cell}, which is not a station`)
    }
    if (st.final === 'blocked') {
      if (!endVertex || endVertex.junctionIdx < 0) {
        problems.push(`${label}: the route is blocked at ${last.cell}, which is not a switch`)
      } else {
        const j = g.junctions[endVertex.junctionIdx]
        const arms = vertexArms(endVertex)
        const pairing = j.pairings[j.state]
        if (last.entry !== null && pairing.some(i => i >= 0 && arms[i] === last.entry)) {
          problems.push(`${label}: the route is blocked at ${last.cell}, but the HD switch is open on that arm`)
        }
      }
    }

    totalSteps += st.steps.length
    digest.update(`${st.final}:`)
    for (const step of st.steps) digest.update(`${step.cell[0]},${step.cell[1]}:${step.entry ?? '-'}>${step.exit ?? '-'};`)
  }
}

assert.equal(totalCells, 108 * 80, 'every map cell of the campaign is checked')
assert.equal(totalStations, 575, 'every station of the campaign is routed')
assert.deepEqual(problems, [], `route parity problems:\n${problems.join('\n')}`)
assert.deepEqual(terminals, {arrive: 168, blocked: 407, wait: 0},
  'every terminal of the campaign has the same reason as the original')
assert.equal(digest.digest('hex'), ROUTE_DIGEST,
  'the exported routes changed — review the source data and update the digest')

console.log(`route parity ok: ${totalStations} station routes, ${totalCells} cells, ` +
  `${totalSteps} steps, ${totalSwitches} switches, ${totalSignals} signals, ` +
  `terminals ${terminals.arrive} arrive / ${terminals.blocked} blocked / ${terminals.wait} wait`)

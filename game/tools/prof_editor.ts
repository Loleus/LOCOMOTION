// 50ei probe: original-style piece editor pipeline — stamp pieces (port
// masks), derive graph via customRaw/buildGraph, boot an Engine on it.
import { Engine, TICK_MS } from '../src/game/engine'
import { registerCustomLevel, buildGraph } from '../src/game/level'
import { customRaw, edgesFromConns, validateDraft, connsFromEdges, EDITOR_PIECES, iconEdges } from '../src/game/customBoard'
const P = (id: string) => EDITOR_PIECES.find((x) => x.id === id)!

function grid(): number[][] { return Array.from({ length: 8 }, () => Array(10).fill(0)) }
function stamp(c: number[][], x: number, y: number, pieceId: string) { c[y][x] = P(pieceId).mask }

// A) a straight line: station W -> 3 straights -> station N
{
  const c = grid()
  stamp(c, 0, 2, 'st-e')      // station piece: ONE port, open EAST (track leaves eastwards)
  stamp(c, 1, 2, 'ew')
  stamp(c, 2, 2, 'ew')
  stamp(c, 3, 2, 'st-w')      // one port open WEST
  const edges = edgesFromConns(c)
  const stations: [number, number][] = [[0, 2], [3, 2]]
  const err = validateDraft(edges, stations)
  const raw = customRaw({ name: 'U:PROBE1', edges, stations })
  console.log('A line: validate =', err, '| edges =', edges.length, '| raw.stations order =', raw.stations.map((s) => `${s[0]},${s[1]}`).join(' -> '))
  const idx = registerCustomLevel(raw)
  const e = new Engine(idx, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random, {})
  e.setPhase('running')
  for (let t = 0; t < 60 * 8; t++) e.step(TICK_MS / 1000)
  console.log('A engine: stations =', (e as any).level.stations.map((s: any) => s.letter + '@' + s.px / 24 + ',' + s.py / 24).join(' '), '| delivered =', e.delivered, '| robots =', e.robots.length)
}

// B) switch piece: T junction with 3 station stubs -> junction derived, 3 pairings
{
  const c = grid()
  stamp(c, 1, 0, 'st-s')
  stamp(c, 1, 1, 't-nes')
  stamp(c, 1, 2, 'st-n')
  stamp(c, 2, 1, 'st-w')
  const edges = edgesFromConns(c)
  const stations: [number, number][] = [[1, 0], [1, 2], [2, 1]]
  const err = validateDraft(edges, stations)
  const raw = customRaw({ name: 'U:PROBE2', edges, stations })
  console.log('B switch: validate =', err, '| junctions =', raw.junctions.length, '@', raw.junctions.map((j) => j.join(',')).join(' | '))
  const idx = registerCustomLevel(raw)
  const g = buildGraph(idx - 1 < 108 ? 500 : 500, raw) // draft graph anyway
  console.log('B graph: junction pairings =', g.junctions.length, g.junctions[0]?.pairings.length, '| crossing at deg-4?')
}

// C) crossing piece: deg-4 vertex auto-marks crossing
{
  const c = grid()
  stamp(c, 2, 2, 'cross')
  stamp(c, 1, 2, 'ew')
  stamp(c, 3, 2, 'ew')
  stamp(c, 2, 1, 'ns')
  stamp(c, 2, 3, 'ns')
  const edges = edgesFromConns(c)
  const stations: [number, number][] = [[1, 2], [3, 2], [2, 1], [2, 3]]
  const err = validateDraft(edges, stations)
  const g = buildGraph(501, customRaw({ name: 'U:PROBE3', edges, stations }))
  const cross = g.vertices.filter((v) => v.crossing).length
  console.log('C crossing: validate =', err, '| crossing vertices =', cross)
}

// D) letters in scan order regardless of placement order
{
  const c = grid()
  stamp(c, 0, 1, 'st-s')      // open SOUTH -> connects down
  stamp(c, 0, 2, 'ns')
  stamp(c, 0, 3, 'st-n')      // open NORTH
  const edges2 = edgesFromConns(c)
  const stations: [number, number][] = [[0, 3], [0, 1]] // placement order reversed on purpose
  const err = validateDraft(edges2, stations)
  const raw = customRaw({ name: 'U:PROBE4', edges: edges2, stations })
  const g = buildGraph(502, raw)
  const at = (x: number, y: number) => g.stations.find((s) => s.px === (x + 0.5) * 24 && s.py === (y + 0.5) * 24)?.letter
  console.log('D letters: validate =', err, '| letter@(0,1) =', at(0, 1), '| letter@(0,3) =', at(0, 3), '(scan order: y=1 first => A at (0,1), B at (0,3))')
}

// E) old saved plan compat: connsFromEdges roundtrip
{
  const c = connsFromEdges([[0.5, 0.5, 1.5, 0.5], [1.5, 0.5, 1.5, 1.5]])
  console.log('E compat: mask(0,0) =', c[0][0], '(expect 2=E) mask(1,0) =', c[0][1], '(expect 2|8|4=14) mask(1,1) =', c[1][1], '(expect 1=N)')
  const edges = edgesFromConns(c)
  console.log('E roundtrip edges =', JSON.stringify(edges))
}

// F) icon boards build for ALL 15 pieces
{
  let ok = 0
  for (const p of EDITOR_PIECES) {
    const g = buildGraph(30000 + p.mask * 2 + (p.station ? 1 : 0), customRaw({ name: 'U:icon', edges: iconEdges(p.mask), stations: p.station ? [[1, 1]] : [] }))
    if (g.vertices.length > 0) ok++
  }
  console.log('F icons: ' + ok + '/15 piece icon boards build OK')
}

// 50ek probe: piece -> mask -> graph mapping (are arcs/straights swapped?)
import { edgesFromConns, EDITOR_PIECES, iconEdges, customRaw } from '../src/game/customBoard'
import { buildGraph } from '../src/game/level'
const grid = () => Array.from({ length: 8 }, () => Array(10).fill(0))
let bad = 0
for (const p of EDITOR_PIECES) {
  const c = grid()
  c[2][2] = p.mask
  const edges = edgesFromConns(c)
  // directions from the CENTRE vertex (2.5,2.5) i.e. key (5,5)
  const dirs: string[] = []
  for (const pl of edges) {
    const [x0, y0, x1, y1] = pl
    if (x0 === 2.5 && y0 === 2.5) dirs.push(y1 < y0 ? 'N' : y1 > y0 ? 'S' : x1 > x0 ? 'E' : 'W')
    else if (x1 === 2.5 && y1 === 2.5) dirs.push(y0 < y1 ? 'N' : y0 > y1 ? 'S' : x0 > x1 ? 'E' : 'W')
  }
  dirs.sort()
  const expected = ([1, 2, 4, 8] as const).filter((b) => p.mask & b).map((b) => (b === 1 ? 'N' : b === 2 ? 'E' : b === 4 ? 'S' : 'W')).sort()
  const ok = dirs.join('') === expected.join('') && edges.length === expected.length
  if (!ok) { bad++; console.log('BAD', p.id, 'mask', p.mask, 'dirs', dirs, 'expected', expected) }
  // icon geometry: same port directions on the 3x3 mini-board
  const ie = iconEdges(p.mask)
  const idirs: string[] = []
  for (const pl of ie) {
    const [x0, y0, x1, y1] = pl
    if (x0 === 1.5 && y0 === 1.5) idirs.push(y1 < y0 ? 'N' : y1 > y0 ? 'S' : x1 > x0 ? 'E' : 'W')
    else if (x1 === 1.5 && y1 === 1.5) idirs.push(y0 < y1 ? 'N' : y0 > y1 ? 'S' : x0 > x1 ? 'E' : 'W')
  }
  idirs.sort()
  if (idirs.join('') !== expected.join('')) { bad++; console.log('BAD ICON', p.id, idirs, 'expected', expected) }
}
console.log(bad === 0 ? 'mapping: 15/15 pieces + icons match their masks (N/E/S/W directions correct)' : `${bad} SWAPPED`)
// station pieces: single-port, graph snap at centre
for (const id of ['st-n', 'st-e', 'st-s', 'st-w']) {
  const p = EDITOR_PIECES.find((x) => x.id === id)!
  const g = buildGraph(30000 + p.mask * 2 + 1, customRaw({ name: 'U:probe', edges: iconEdges(p.mask), stations: [[1, 1]], w: 3, h: 3 }))
  const st = g.stations[0]
  console.log(id, 'mask', p.mask, 'station vertex px/py', st.px / 24, st.py / 24, '(expect 1.5,1.5)')
}

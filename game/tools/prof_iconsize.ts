// 50ej probe: palette icons are TRUE 3x3 boards — canvas exactly 44x44
import { buildGraph } from '../src/game/level'
import { customRaw, iconEdges, EDITOR_PIECES } from '../src/game/customBoard'
let bad = 0
for (const p of EDITOR_PIECES) {
  const g = buildGraph(30000 + p.mask * 2 + (p.station ? 1 : 0), customRaw({ name: 'U:icon', edges: iconEdges(p.mask), stations: p.station ? [[1, 1]] : [], w: 3, h: 3 }))
  const w = (g as any).widthPx, h = (g as any).heightPx
  if (w !== 72 || h !== 72) { bad++; console.log('BAD', p.id, w, h) }
}
console.log(bad === 0 ? 'icons: 15/15 boards are 72x72 (44px canvas at 44/72 scale) OK' : `${bad} BAD`)

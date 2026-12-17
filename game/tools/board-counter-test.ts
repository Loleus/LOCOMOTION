import assert from 'node:assert/strict'
import { buildLevel, LEVEL_COUNT } from '../src/game/level'
import { boardCounterPosition } from '../src/game/render/frame'
import { c64HudPosition } from '../src/game/render/c64Hud'
let conflicts=0
for (let i=0;i<LEVEL_COUNT;i++) {
  const l=buildLevel(i), {x,y}=boardCounterPosition(l)
  const sourceCell = c64HudPosition(l)
  assert.ok(sourceCell, `${l.name} declares the source HUD cell`)
  assert.deepEqual({ x, y }, sourceCell, `${l.name} HD counter uses the same cell as authentic C64`)
  assert.ok(x>=0 && y>=0 && x+24<=l.widthPx && y+24<=l.heightPx)
  for(const e of l.edges) if(Math.max(e.a.px,e.b.px)+3>=x&&Math.min(e.a.px,e.b.px)-3<=x+22&&Math.max(e.a.py,e.b.py)+3>=y&&Math.min(e.a.py,e.b.py)-3<=y+22) conflicts++
}
assert.equal(conflicts, 0, 'campaign counter must avoid tracks')
console.log(`Counter aligned and bounded on ${LEVEL_COUNT} levels; ${conflicts} conservative edge overlaps`)

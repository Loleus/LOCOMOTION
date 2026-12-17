import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { buildLevel, LEVEL_COUNT } from '../src/game/level'
import { boardCounterPosition } from '../src/game/render/frame'
import { c64HudPosition, drawC64Hud, drawC64HudAtPosition } from '../src/game/render/c64Hud'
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

// HD and authentic C64 must use the same source-proportioned 24x24 raster:
// orders occupy rows 1–10, collisions 12–16, and time 18–22, with no border.
const native = createCanvas(24, 24), nativeCtx = native.getContext('2d')
drawC64HudAtPosition(nativeCtx as unknown as CanvasRenderingContext2D, 0, 0, 88, 88, 888)
const hd = createCanvas(24, 24), hdCtx = hd.getContext('2d')
drawC64Hud(hdCtx as unknown as CanvasRenderingContext2D, { tiles: [[0]] }, 88, 88, 888)
const nativePixels = nativeCtx.getImageData(0, 0, 24, 24).data
assert.deepEqual(Array.from(hdCtx.getImageData(0, 0, 24, 24).data), Array.from(nativePixels),
  'HD counter must rasterize exactly like the source C64 tile')
const boundsFor = (rgb: string) => {
  const match = rgb.slice(1).match(/.{2}/g)!.map(channel => Number.parseInt(channel, 16))
  let minY = 24, maxY = -1
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    const i = (y * 24 + x) * 4
    if (nativePixels[i] === match[0] && nativePixels[i + 1] === match[1] && nativePixels[i + 2] === match[2]) {
      minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
  }
  return { minY, maxY }
}
assert.deepEqual(boundsFor('#ffffff'), { minY: 1, maxY: 10 }, 'large delivery digits fit the full 10px source row')
assert.deepEqual(boundsFor('#75ddff'), { minY: 12, maxY: 16 }, 'collision digits use the original 5px row')
assert.deepEqual(boundsFor('#e2e256'), { minY: 18, maxY: 22 }, 'time digits use the original 5px row')
for (let x = 0; x < 24; x++) {
  assert.deepEqual(Array.from(nativePixels.slice(x * 4, x * 4 + 4)), [0, 0, 0, 255], 'top edge is plain tile background, not a frame')
  const bottom = ((23 * 24 + x) * 4)
  assert.deepEqual(Array.from(nativePixels.slice(bottom, bottom + 4)), [0, 0, 0, 255], 'bottom edge is plain tile background, not a frame')
}
console.log(`Counter aligned on ${LEVEL_COUNT} levels; HD matches the C64 tile exactly with no border`)

import { createCanvas, Image, loadImage } from '@napi-rs/canvas'
import { resolve } from 'node:path'
import { Engine } from '../src/game/engine/Engine'
import { renderFrame } from '../src/game/render/frame'
import { preloadC64Art } from '../src/game/render/c64Art'

class TestImage extends Image {
  set src(value: string) { super.src = resolve(process.cwd(), 'public', value.split('?')[0]) }
  get src() { return '' }
}
;(globalThis as any).Image = TestImage
;(globalThis as any).window = { devicePixelRatio: 1 }
;(globalThis as any).document = { createElement: (tag: string) => tag === 'canvas' ? createCanvas(1, 1) : {} }

const SCALE = 5
const CROP = resolve(process.cwd(), '../tools/visuals/user-train-crop-review.png')
await preloadC64Art()
const events = { onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {} }
const engine = new Engine(1, 0, events, () => 0.5, { ghost: true })
engine.setPhase('running')
engine.params.destInfo = true

// Reproduce the source B->A one-pixel northbound pose at the station anchor:
// current route t is one pixel north, while alpha=0 selects the previous
// committed render position. This is an explicit pose setup, not a campaign
// scheduler replay or claim that the user screenshot came from this moment.
const station = engine.level.stations.find(candidate => candidate.letter === 'B')!
const edge = station.vertex.edges[0]
if (!edge) throw new Error('A1 station B has no outgoing edge')
const next = edge.a === station.vertex ? edge.b : edge.a
if (Math.round(station.px) !== 60 || Math.round(station.py) !== 108 || next.px !== 60 || next.py !== 84) {
  throw new Error('A1 B->A crop pose anchors changed')
}
if (!engine.spawnRobot()) throw new Error('could not allocate B->A test train')
const robot = engine.robots[0]
Object.assign(robot, {
  edge, from: station.vertex, to: next,
  t: 1 / 24, rpX: 60, rpY: 108, bendN: 0,
  dest: 0, destLetter: 'A', c64PaletteIndex: 12,
  c64BodyVisible: true, holdT: 0, angle: -Math.PI / 2,
})

const frame: any = createCanvas(320, 200)
frame.dataset = {}
frame.style = {}
renderFrame(frame, engine, 0, { scale: 1, graphicsMode: 'c64' })
const zoom = createCanvas(320 * SCALE, 200 * SCALE)
const zoomCtx = zoom.getContext('2d')
zoomCtx.imageSmoothingEnabled = false
zoomCtx.drawImage(frame, 0, 0, zoom.width, zoom.height)

const cropImage = await loadImage(CROP)
const cropCanvas = createCanvas(cropImage.width, cropImage.height)
const cropCtx = cropCanvas.getContext('2d')
cropCtx.drawImage(cropImage, 0, 0)
const observed = cropCtx.getImageData(0, 0, cropImage.width, cropImage.height).data

// The crop match places its origin 6 enlarged pixels inside the sprite's left
// edge and 2 enlarged pixels above its top. Route point -> sprite offsets are
// (-8,-13) native pixels in drawC64Train.
const spriteLeft = Math.round(station.px) - 8
const spriteTop = Math.round(station.py) - 13
const cropX = spriteLeft * SCALE + 6
const cropY = spriteTop * SCALE - 2
const actual = zoomCtx.getImageData(cropX, cropY, cropImage.width, cropImage.height).data

let exact = 0
let near = 0
let errorSum = 0
const regions = {
  left: { pixels: 0, exact: 0 },
  right: { pixels: 0, exact: 0 },
}
for (let y = 0; y < cropImage.height; y++) for (let x = 0; x < cropImage.width; x++) {
  const offset = (y * cropImage.width + x) * 4
  const error = Math.abs(actual[offset] - observed[offset])
    + Math.abs(actual[offset + 1] - observed[offset + 1])
    + Math.abs(actual[offset + 2] - observed[offset + 2])
  errorSum += error
  const matches = error <= 3
  if (matches) exact++
  if (error <= 30) near++
  const region = x < 74 ? regions.left : regions.right
  region.pixels++
  if (matches) region.exact++
}
const total = cropImage.width * cropImage.height
const ratio = exact / total
console.log(`full C64 render vs user crop: ${exact}/${total} exact RGB pixels (${(ratio * 100).toFixed(2)}%); <=30 error ${near}/${total}; mean Manhattan RGB error ${(errorSum / total).toFixed(2)}`)
console.log(`crop origin in 5x full frame: (${cropX},${cropY}); left-74px region match ${(regions.left.exact / regions.left.pixels * 100).toFixed(2)}%; right-35px region match ${(regions.right.exact / regions.right.pixels * 100).toFixed(2)}%`)
console.log('Scope: production renderer + static A1 board at a manually selected B->A pose; this is a crop comparison, not natural-campaign replay or a fix.')
if (ratio < 0.90) throw new Error(`full-frame crop match dropped below 90%: ${(ratio * 100).toFixed(2)}%`)

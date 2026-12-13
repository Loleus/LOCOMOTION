import { createCanvas, loadImage } from '@napi-rs/canvas'
import { resolve } from 'node:path'
import { C64_PALETTE_RGB, C64_TRAIN_FRAMES, drawC64Train } from '../src/game/render/c64Train'

const cropPath = resolve(process.cwd(), '../tools/visuals/user-train-crop-review.png')
const cropImage = await loadImage(cropPath)
const cropCanvas = createCanvas(cropImage.width, cropImage.height)
const cropCtx = cropCanvas.getContext('2d')
cropCtx.drawImage(cropImage, 0, 0)
const observed = cropCtx.getImageData(0, 0, cropImage.width, cropImage.height).data

const SCALE = 5
const OFFSET_X = -6
const OFFSET_Y = 2
const FRAME = 0x20
const TRAIN_COLOR_INDEX = 12 // source ring position 12 resolves to VIC palette index 2
const COLOR_RGB = C64_PALETTE_RGB[2]

function render(letter: string, frame: number, body: boolean, destination: boolean) {
  const native = createCanvas(24, 21)
  drawC64Train(native.getContext('2d') as unknown as CanvasRenderingContext2D,
    { id: 13, destLetter: letter, c64PaletteIndex: TRAIN_COLOR_INDEX } as never,
    8, 13, 0, 1, destination, body, frame)
  const zoom = createCanvas(24 * SCALE, 21 * SCALE)
  const zoomCtx = zoom.getContext('2d')
  zoomCtx.imageSmoothingEnabled = false
  zoomCtx.drawImage(native, 0, 0, zoom.width, zoom.height)
  return zoom.getContext('2d').getImageData(0, 0, zoom.width, zoom.height).data
}

function compare(data: Uint8ClampedArray, xMin = 0, tolerance = 3) {
  let hit = 0, visible = 0
  for (let y = 0; y < 21 * SCALE; y++) for (let x = xMin; x < 24 * SCALE; x++) {
    const source = (y * 24 * SCALE + x) * 4
    if (data[source + 3] === 0) continue
    const targetX = OFFSET_X + x, targetY = OFFSET_Y + y
    if (targetX < 0 || targetY < 0 || targetX >= cropImage.width || targetY >= cropImage.height) continue
    visible++
    const target = (targetY * cropImage.width + targetX) * 4
    const rgbError = Math.abs(data[source] - observed[target])
      + Math.abs(data[source + 1] - observed[target + 1])
      + Math.abs(data[source + 2] - observed[target + 2])
    if (rgbError <= tolerance) hit++
  }
  return { hit, visible, ratio: visible ? hit / visible : 0 }
}

const full = compare(render('A', FRAME, true, true))
const glyphScores = 'ABCDEFGHIJKL'.split('').map(letter => ({
  letter,
  ...compare(render(letter, FRAME, false, true), 16 * SCALE),
}))
const frameCandidates = Object.keys(C64_TRAIN_FRAMES).flatMap(hex => {
  const frame = Number.parseInt(hex, 16)
  return 'ABCDEFGHIJKL'.split('').map(letter => ({
    frame,
    letter,
    ...compare(render(letter, frame, true, true)),
  }))
}).sort((a, b) => b.ratio - a.ratio)
const bestFrameCandidate = frameCandidates[0]
const nextFrameCandidate = frameCandidates[1]
const glyphA = glyphScores.find(score => score.letter === 'A')!
const alternatives = glyphScores.filter(score => score.letter !== 'A')
  .sort((a, b) => b.ratio - a.ratio)
const bestAlternative = alternatives[0]

console.log(`crop=${cropImage.width}x${cropImage.height}; source frame=$${FRAME.toString(16)}, destination=A, body color=${COLOR_RGB}, sprite origin=(${OFFSET_X},${OFFSET_Y}), scale=${SCALE}x`)
console.log(`full source-opaque RGB matches: ${full.hit}/${full.visible} (${(full.ratio * 100).toFixed(2)}%) at Manhattan error <= 3`)
console.log(`glyph-only RGB matches at Manhattan error <= 3: A ${glyphA.hit}/${glyphA.visible} (${(glyphA.ratio * 100).toFixed(2)}%); best alternative ${bestAlternative.letter} ${bestAlternative.hit}/${bestAlternative.visible} (${(bestAlternative.ratio * 100).toFixed(2)}%)`)
console.log(`best all-frame/all-letter full-sprite candidate: $${bestFrameCandidate.frame.toString(16)} letter ${bestFrameCandidate.letter}, ${(bestFrameCandidate.ratio * 100).toFixed(2)}%; runner-up $${nextFrameCandidate.frame.toString(16)} letter ${nextFrameCandidate.letter}, ${(nextFrameCandidate.ratio * 100).toFixed(2)}%`)
if (full.ratio < 0.95 || glyphA.ratio < 0.85 || glyphA.ratio <= bestAlternative.ratio ||
    bestFrameCandidate.frame !== FRAME || bestFrameCandidate.letter !== 'A') {
  throw new Error('user crop no longer composition-matches source frame $20 with destination A')
}
console.log('Visible conclusion: the crop-local top stripe and right-side glyph fit one source-authored $20 sprite, not independent overlays.')

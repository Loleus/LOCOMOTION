// measure the REAL frame pattern: rAF at 60Hz with the actual loop math
const TICK = 20 // ms
let acc = 0
let last = 0
let now = 0
const pos: number[] = []
const t = 0.6 // speed
let x = 0 // robot position in px: t px per tick? simulate: pos advances speed*CELL per tick
let prevX = 0
let curX = 0
const frameTimes: number[] = []
for (let f = 0; f < 180; f++) {
  now += 16.667
  let dt = (now - last) / 1000
  last = now
  if (dt > 0.25) dt = 0.25
  acc += dt
  while (acc >= TICK / 1000) {
    acc -= TICK / 1000
    prevX = curX
    curX += t * 24 * (TICK / 1000) // px per tick
  }
  const alpha = acc / (TICK / 1000)
  const renderX = prevX + (curX - prevX) * alpha
  pos.push(renderX)
}
let jitters = 0
for (let i = 1; i < pos.length; i++) {
  const d = pos[i] - pos[i - 1]
  jitters += d < t * 24 / 60 * 0.5 ? 1 : 0 // frame advanced less than half the mean step
}
console.log('frames with <50% motion:', jitters, '/180 | first 12 deltas:', pos.slice(1, 13).map((p, i) => (p - pos[i]).toFixed(2)).join(','))

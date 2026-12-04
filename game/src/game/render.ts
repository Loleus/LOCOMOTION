import { CELL, type LevelGraph } from './level'
import type { Engine, Robot } from './engine'

export interface ViewTheme {
  bg: string
  gridLine: string
  bed: string
  rail: string
  tie: string
  stationBody: string
  stationRoof: string
  stationText: string
}

const THEME: ViewTheme = {
  bg: '#14121f',
  gridLine: '#1f1c30',
  bed: '#221e30',
  rail: '#cfd6e4',
  tie: '#39344a',
  stationBody: '#2c2740',
  stationRoof: '#c85a3c',
  stationText: '#ffe9b8',
}

let staticLayer: HTMLCanvasElement | null = null
let staticLevelIdx = -1
let staticDirty = true

export function invalidateStatic() {
  staticDirty = true
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Draw the static board (rails, ties, stations, grid) into an offscreen layer. */
function buildStatic(level: LevelGraph, scale: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(level.widthPx * scale)
  cv.height = Math.ceil(level.heightPx * scale)
  const ctx = cv.getContext('2d')!
  ctx.scale(scale, scale)

  // background
  ctx.fillStyle = THEME.bg
  ctx.fillRect(0, 0, level.widthPx, level.heightPx)

  // subtle grid
  ctx.strokeStyle = THEME.gridLine
  ctx.lineWidth = 1
  for (let x = 0; x <= level.W; x++) {
    ctx.beginPath()
    ctx.moveTo(x * CELL, 0)
    ctx.lineTo(x * CELL, level.heightPx)
    ctx.stroke()
  }
  for (let y = 0; y <= level.H; y++) {
    ctx.beginPath()
    ctx.moveTo(0, y * CELL)
    ctx.lineTo(level.widthPx, y * CELL)
    ctx.stroke()
  }

  // factory floor patches (decor, deterministic)
  let seed = level.idx * 7919 + 13
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  for (let i = 0; i < 26; i++) {
    const px = rnd() * level.widthPx
    const py = rnd() * level.heightPx
    const rr = 8 + rnd() * 26
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.10)'
    ctx.beginPath()
    ctx.ellipse(px, py, rr, rr * 0.6, rnd() * 3, 0, Math.PI * 2)
    ctx.fill()
  }

  // rails: proper track look — dark ballast bed, sleepers, two crisp rails
  for (const e of level.edges) {
    const x1 = e.a.px
    const y1 = e.a.py
    const x2 = e.b.px
    const y2 = e.b.py
    const dx = x2 - x1
    const dy = y2 - y1
    const len = Math.hypot(dx, dy)
    const ux = dx / len
    const uy = dy / len
    // ballast bed
    ctx.strokeStyle = THEME.bed
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    // sleepers
    ctx.strokeStyle = THEME.tie
    ctx.lineWidth = 2.6
    const tieCount = Math.max(2, Math.round(len / 9))
    for (let i = 0; i < tieCount; i++) {
      const t = (i + 0.5) / tieCount
      const mx = x1 + dx * t
      const my = y1 + dy * t
      ctx.beginPath()
      ctx.moveTo(mx - uy * 4.2, my + ux * 4.2)
      ctx.lineTo(mx + uy * 4.2, my - ux * 4.2)
      ctx.stroke()
    }
    // two crisp rails
    ctx.strokeStyle = THEME.rail
    ctx.lineWidth = 1.5
    for (const side of [-1.7, 1.7]) {
      ctx.beginPath()
      ctx.moveTo(x1 - uy * side, y1 + ux * side)
      ctx.lineTo(x2 - uy * side, y2 + ux * side)
      ctx.stroke()
    }
  }

  // stations: compact depot, aligned to the tile — body 20x20 centered on the
  // station vertex (= tile center), accent roof bar on top, letter inside
  for (const st of level.stations) {
    // platform apron hugging the tile
    ctx.fillStyle = 'rgba(20,17,31,0.85)'
    roundRect(ctx, st.px - 12, st.py - 12, 24, 24, 5)
    ctx.fill()
    // depot body
    ctx.fillStyle = THEME.stationBody
    roundRect(ctx, st.px - 10, st.py - 10, 20, 20, 4)
    ctx.fill()
    ctx.strokeStyle = '#544b6b'
    ctx.lineWidth = 1.4
    ctx.stroke()
    // roof bar (accent) — sits flush on the body's top edge
    ctx.fillStyle = THEME.stationRoof
    roundRect(ctx, st.px - 8, st.py - 13.5, 16, 4, 2)
    ctx.fill()
    // letter plate
    ctx.fillStyle = '#0d0b14'
    roundRect(ctx, st.px - 8, st.py - 6, 16, 14, 3)
    ctx.fill()
    ctx.fillStyle = THEME.stationText
    ctx.font = 'bold 11px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(st.letter, st.px, st.py + 1.5)
  }

  return cv
}

/** Draw one derelict robot. */
function drawRobot(ctx: CanvasRenderingContext2D, r: Robot, x: number, y: number, ux: number, uy: number, alpha: number) {
  const ang = Math.atan2(uy, ux)
  const wobble = Math.sin(r.wobble) * 0.09

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ang + wobble * 0.3)

  const hue = (r.dest * 47) % 360
  const bodyHue = 210

  // derelict robots: gentle glow pulse, no positional shake
  if (r.jitter > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(r.wobble * 4)
    ctx.strokeStyle = `rgba(255,138,101,${(0.18 + 0.3 * pulse).toFixed(3)})`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, 12 + pulse * 2, 0, Math.PI * 2)
    ctx.stroke()
  }

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(0, 5, 9, 4, 0, 0, Math.PI * 2)
  ctx.fill()

  // backing plate — keeps the robot readable on any background
  ctx.fillStyle = 'rgba(8,6,14,0.55)'
  roundRect(ctx, -11, -9, 22, 19, 4)
  ctx.fill()

  // blocked robots pulse — impossible to miss at a junction
  if (r.state === 'blocked') {
    const pulse = 10 + Math.sin(r.wobble * 3) * 2
    ctx.strokeStyle = 'rgba(255,77,77,0.8)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(0, 0, pulse, 0, Math.PI * 2)
    ctx.stroke()
  }

  // treads/wheels
  ctx.fillStyle = '#191624'
  for (const wy of [-5, 5]) {
    ctx.beginPath()
    ctx.arc(-3, wy, 2.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#3d3652'
    ctx.lineWidth = 1
    ctx.stroke()
    // spinning spoke
    ctx.beginPath()
    ctx.moveTo(-3, wy)
    const a0 = r.wobble * 2
    ctx.lineTo(-3 + Math.cos(a0) * 2, wy + Math.sin(a0) * 2)
    ctx.stroke()
  }

  // body — rusty box
  const grad = ctx.createLinearGradient(-8, -6, 8, 6)
  grad.addColorStop(0, `hsl(${bodyHue},18%,${26 + (r.jitter > 0 ? 8 : 0)}%)`)
  grad.addColorStop(1, `hsl(${bodyHue},22%,17%)`)
  ctx.fillStyle = grad
  roundRect(ctx, -8, -6, 16, 12, 2.5)
  ctx.fill()
  ctx.strokeStyle = '#544b6b'
  ctx.lineWidth = 1
  ctx.stroke()

  // rust patches
  ctx.fillStyle = 'rgba(160,82,45,0.5)'
  ctx.fillRect(-6, 2, 3, 2)
  ctx.fillRect(3, -4, 2, 3)

  // headlight eye
  ctx.fillStyle = r.state === 'blocked' ? '#ff4d4d' : `hsl(${hue},90%,62%)`
  ctx.beginPath()
  ctx.arc(5, -1.5, 2.2, 0, Math.PI * 2)
  ctx.fill()

  // antenna with destination color bulb
  ctx.strokeStyle = '#8d84ad'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(-4, -6)
  ctx.lineTo(-6 - Math.sin(wobble * 2), -11)
  ctx.stroke()
  ctx.fillStyle = `hsl(${hue},90%,60%)`
  ctx.beginPath()
  ctx.arc(-6 - Math.sin(wobble * 2), -11, 1.6, 0, Math.PI * 2)
  ctx.fill()

  // destination plate
  ctx.rotate(-ang) // keep plate upright
  ctx.fillStyle = 'rgba(8,6,14,0.94)'
  roundRect(ctx, -6.5, -18.5, 13, 11.5, 2.5)
  ctx.fill()
  ctx.strokeStyle = `hsl(${hue},85%,62%)`
  ctx.lineWidth = 1.2
  ctx.stroke()
  ctx.fillStyle = `hsl(${hue},95%,78%)`
  ctx.font = 'bold 9px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.globalAlpha = alpha
  ctx.fillText(r.destLetter ?? '?', 0, -12.7)
  ctx.globalAlpha = 1

  // bonus package
  if (r.bonus) {
    ctx.fillStyle = '#ffd34d'
    ctx.fillRect(-3, -3, 6, 6)
    ctx.strokeStyle = '#8a6a1c'
    ctx.beginPath()
    ctx.moveTo(-3, 0)
    ctx.lineTo(3, 0)
    ctx.stroke()
  }

  // exhaust smoke puffs
  ctx.restore()
}

export interface RenderOpts {
  scale: number
  cursor?: { x: number; y: number } | null
  hoverJunction?: number // junction idx or -1
  levelPreviewLabel?: string
  /** TRAINER: pulse-ring each robot's destination station in the robot's hue */
  showTargets?: boolean
}

export function renderFrame(
  canvas: HTMLCanvasElement,
  engine: Engine,
  alpha: number,
  opts: RenderOpts,
) {
  const level = engine.level
  const scale = opts.scale
  const ctx = canvas.getContext('2d')!
  const dpr = Math.min(window.devicePixelRatio || 1, 3)

  const w = Math.ceil(level.widthPx * scale)
  const h = Math.ceil(level.heightPx * scale)
  if (canvas.width !== Math.ceil(w * dpr) || canvas.height !== Math.ceil(h * dpr)) {
    canvas.width = Math.ceil(w * dpr)
    canvas.height = Math.ceil(h * dpr)
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    staticDirty = true
  }
  if (staticLevelIdx !== level.idx || staticDirty || !staticLayer) {
    staticLayer = buildStatic(level, scale * dpr)
    staticLevelIdx = level.idx
    staticDirty = false
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(staticLayer, 0, 0)

  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)

  // incoming-train announcement: the station blinks (C64 slot countdown)
  for (const p of engine.pendingEntries) {
    const st = level.stations[p.station]
    if (!st) continue
    const ph = engine.time * 9
    if (Math.sin(ph) < -0.25) continue
    const rr = 13 + Math.sin(ph) * 1.6
    ctx.strokeStyle = 'rgba(255,211,77,0.92)'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.arc(st.px, st.py, rr, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,211,77,0.92)'
    ctx.font = 'bold 9px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('IN', st.px, st.py - rr - 5)
  }

  // TRAINER: highlight each robot's destination station
  if (opts.showTargets) {
    for (const r of engine.robots) {
      if (r.dead) continue
      const st = level.stations[r.dest]
      if (!st) continue
      const hue = (r.dest * 47) % 360
      const pulse = 11 + Math.sin(engine.time * 4 + r.id * 1.3) * 2
      ctx.strokeStyle = `hsla(${hue},92%,66%,0.9)`
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.arc(st.px, st.py, pulse, 0, Math.PI * 2)
      ctx.stroke()
      // colored ray toward the station tinted with the same hue family
      ctx.fillStyle = `hsla(${hue},92%,70%,0.9)`
      ctx.font = 'bold 10px monospace'
      ctx.textAlign = 'center'
      ctx.fillText(r.destLetter ?? '?', st.px, st.py - pulse - 5)
    }
  }

  // junction switch markers: show WHICH branches are connected
  for (const j of level.junctions) {
    const flash = engine.junctionFlash.get(j.idx)
    const v = j.vertex
    const pairing = j.pairings[j.state]
    const active = new Set(pairing)
    for (let i = 0; i < v.edges.length; i++) {
      const e = v.edges[i]
      const o = e.a === v ? e.b : e.a
      const dx = o.px - v.px
      const dy = o.py - v.py
      const len = Math.hypot(dx, dy) || 1
      const ux = dx / len
      const uy = dy / len
      const on = active.has(i)
      const L = on ? 13 : 8
      // closed branch: dark bed under the muted red stub so it reads as "cut off"
      if (!on) {
        ctx.strokeStyle = 'rgba(10,8,16,0.65)'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(v.px + ux * 2, v.py + uy * 2)
        ctx.lineTo(v.px + ux * L, v.py + uy * L)
        ctx.stroke()
      }
      ctx.strokeStyle = on ? (flash ? '#ffd34d' : '#7ee787') : 'rgba(255,99,99,0.45)'
      ctx.lineWidth = on ? 3.4 : 2
      ctx.setLineDash(on ? [] : [3, 3])
      ctx.beginPath()
      ctx.moveTo(v.px + ux * 2.5, v.py + uy * 2.5)
      ctx.lineTo(v.px + ux * L, v.py + uy * L)
      ctx.stroke()
      ctx.setLineDash([])
      if (on) {
        ctx.fillStyle = flash ? '#ffd34d' : '#7ee787'
        ctx.beginPath()
        ctx.arc(v.px + ux * L, v.py + uy * L, 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // pivot
    ctx.fillStyle = flash ? '#ffd34d' : '#e6e6fa'
    ctx.strokeStyle = 'rgba(10,8,16,0.85)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(v.px, v.py, 3.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }

  // robots (interpolated positions)
  for (const r of engine.robots) {
    if (r.dead) continue
    // interpolate from previous tick position
    const p = r.renderPrev ?? engine.robotPixel(r)
    const cur = engine.robotPixel(r)
    const x = p.x + (cur.x - p.x) * alpha
    const y = p.y + (cur.y - p.y) * alpha
    const dx = cur.x - p.x
    const dy = cur.y - p.y
    const len = Math.hypot(dx, dy) || 1
    drawRobot(ctx, r, x, y, dx / len, dy / len, alpha)
  }

  // sparks
  for (const s of engine.sparks) {
    const a = Math.max(0, s.life / s.maxLife)
    ctx.fillStyle = `hsla(${s.hue},95%,${55 + 20 * a}%,${a})`
    ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size)
  }

  // floating texts
  ctx.font = 'bold 11px monospace'
  ctx.textAlign = 'center'
  for (const f of engine.floats) {
    ctx.fillStyle = f.color
    ctx.globalAlpha = Math.min(1, f.life)
    ctx.fillText(f.text, f.x, f.y - (1.2 - f.life) * 18)
    ctx.globalAlpha = 1
  }

  // cursor / hover
  if (opts.hoverJunction !== undefined && opts.hoverJunction >= 0) {
    const j = level.junctions[opts.hoverJunction]
    if (j) {
      ctx.strokeStyle = 'rgba(255,211,77,0.9)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(j.vertex.px, j.vertex.py, 10, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  if (opts.cursor) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(opts.cursor.x - 8, opts.cursor.y)
    ctx.lineTo(opts.cursor.x + 8, opts.cursor.y)
    ctx.moveTo(opts.cursor.x, opts.cursor.y - 8)
    ctx.lineTo(opts.cursor.x, opts.cursor.y + 8)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(opts.cursor.x, opts.cursor.y, 5, 0, Math.PI * 2)
    ctx.stroke()
  }
}

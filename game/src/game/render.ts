import { CELL, type LevelGraph } from './level'
import type { Engine, Robot } from './engine'
import sheet1 from '../assets/tiles_1.png'
import sheet2 from '../assets/tiles_2.png'
import sheet3 from '../assets/tiles_3.png'
import sheet4 from '../assets/tiles_4.png'
import sheet5 from '../assets/tiles_5.png'
import sheet6 from '../assets/tiles_6.png'

/**
 * Authentic tile art, extracted from the original C64 graphics pipeline
 * (tools/extract_tiles.py): one 24px-per-tile sheet per game pair
 * (1=A/B .. 6=K/L); tile t lives at ((t%10)*24, (t//10)*24). Images load
 * async — until then the renderer falls back to the neutral vector look.
 */
const SHEET_URLS = [sheet1, sheet2, sheet3, sheet4, sheet5, sheet6]
const sheets: (HTMLImageElement | null)[] = SHEET_URLS.map(() => null)
let sheetsRequested = false

function ensureSheets() {
  if (sheetsRequested || typeof document === 'undefined') return
  sheetsRequested = true
  SHEET_URLS.forEach((url, i) => {
    const img = new Image()
    img.onload = () => {
      sheets[i] = img
      invalidateStatic()
    }
    img.src = url
  })
}

function sheetFor(level: LevelGraph): HTMLImageElement | null {
  return sheets[level.sheetN - 1] ?? null
}

/** Blit the board's original 10x8 tile grid from the game-pair sheet. */
function drawTiles(ctx: CanvasRenderingContext2D, level: LevelGraph, sheet: HTMLImageElement) {
  ctx.imageSmoothingEnabled = false
  for (let r = 0; r < level.H; r++) {
    const row = level.tiles[r]
    for (let c = 0; c < level.W; c++) {
      const t = row[c]
      ctx.drawImage(sheet, (t % 10) * 24, ((t / 10) | 0) * 24, 24, 24, c * CELL, r * CELL, CELL, CELL)
    }
  }
}

export interface ViewTheme {
  bg: string
  gridLine: string
  rail: string
  railGlow: string
  tie: string
  stationBody: string
  stationRoof: string
  stationText: string
}

const THEME: ViewTheme = {
  bg: '#14121f',
  gridLine: '#1f1c30',
  rail: '#b9c4d6',
  railGlow: '#5a6f9e',
  tie: '#3a3448',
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

  // authentic C64 tiles (per game pair) when the sheet has loaded
  const sheet = sheetFor(level)
  if (sheet) {
    drawTiles(ctx, level, sheet)
    // compact destination letter tags over the depot tiles
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const st of level.stations) {
      ctx.fillStyle = 'rgba(13,11,20,0.82)'
      roundRect(ctx, st.px - 9, st.py + 2, 18, 10, 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,233,184,0.55)'
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.fillStyle = '#ffe9b8'
      ctx.font = 'bold 9px monospace'
      ctx.fillText(st.letter, st.px, st.py + 7.5)
    }
    return cv
  }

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

  // rails: draw each edge as a double line with ties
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
    // glow underlay
    ctx.strokeStyle = THEME.railGlow
    ctx.lineWidth = 5.5
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    // rails (two parallel)
    for (const side of [-1.6, 1.6]) {
      ctx.strokeStyle = THEME.rail
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(x1 - uy * side, y1 + ux * side)
      ctx.lineTo(x2 - uy * side, y2 + ux * side)
      ctx.stroke()
    }
    // ties
    const tieCount = Math.max(1, Math.round(len / 8))
    ctx.strokeStyle = THEME.tie
    ctx.lineWidth = 2.4
    for (let i = 0; i < tieCount; i++) {
      const t = (i + 0.5) / tieCount
      const mx = x1 + dx * t
      const my = y1 + dy * t
      ctx.beginPath()
      ctx.moveTo(mx - uy * 4.4, my + ux * 4.4)
      ctx.lineTo(mx + uy * 4.4, my - ux * 4.4)
      ctx.stroke()
    }
  }

  // stations: industrial depot blocks
  for (const st of level.stations) {
    const w = 46
    const h = 30
    const x = st.px - w / 2
    const y = st.py - h / 2
    ctx.fillStyle = THEME.stationBody
    roundRect(ctx, x, y, w, h, 4)
    ctx.fill()
    ctx.strokeStyle = '#4a4260'
    ctx.lineWidth = 1.5
    ctx.stroke()
    // roof stripes
    ctx.fillStyle = THEME.stationRoof
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(x + 4 + i * 14, y - 5, 10, 6)
    }
    // letter plate
    ctx.fillStyle = '#0d0b14'
    roundRect(ctx, st.px - 12, st.py - 9, 24, 18, 3)
    ctx.fill()
    ctx.fillStyle = THEME.stationText
    ctx.font = 'bold 13px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(st.letter, st.px, st.py + 1)
  }

  return cv
}

/** Draw one derelict robot. */
function drawRobot(ctx: CanvasRenderingContext2D, r: Robot, x: number, y: number, ux: number, uy: number, alpha: number) {
  const ang = Math.atan2(uy, ux)
  const wobble = Math.sin(r.wobble) * 0.09
  const glitch = r.jitter > 0 ? (Math.random() - 0.5) * 3 : 0

  ctx.save()
  ctx.translate(x + glitch, y + glitch)
  ctx.rotate(ang + wobble * 0.3)

  const hue = (r.dest * 47) % 360
  const bodyHue = 210

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(0, 5, 9, 4, 0, 0, Math.PI * 2)
  ctx.fill()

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
  ctx.fillStyle = 'rgba(10,8,16,0.85)'
  roundRect(ctx, -5, -16, 10, 9, 2)
  ctx.fill()
  ctx.strokeStyle = `hsl(${hue},80%,55%)`
  ctx.lineWidth = 0.8
  ctx.stroke()
  ctx.fillStyle = `hsl(${hue},95%,75%)`
  ctx.font = 'bold 7px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.globalAlpha = alpha
  ctx.fillText(r.destLetter ?? '?', 0, -11.5)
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
  ensureSheets()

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

  // junction switch markers
  for (const j of level.junctions) {
    const flash = engine.junctionFlash.get(j.idx)
    const v = j.vertex
    const pairing = j.pairings[j.state]
    ctx.save()
    ctx.translate(v.px, v.py)
    // switch arm: point toward active exit edges
    const e1 = v.edges[pairing[0]]
    const e2 = v.edges[pairing[1]]
    const o1 = e1.a === v ? e1.b : e1.a
    const o2 = e2.a === v ? e2.b : e2.a
    const a1 = Math.atan2(o1.py - v.py, o1.px - v.px)
    const a2 = Math.atan2(o2.py - v.py, o2.px - v.px)
    const am = (a1 + a2) / 2 + (Math.abs(a1 - a2) > Math.PI ? Math.PI : 0)
    ctx.rotate(am)
    ctx.fillStyle = flash ? '#ffd34d' : '#c8b8ff'
    ctx.beginPath()
    ctx.moveTo(7, 0)
    ctx.lineTo(-3, 4.5)
    ctx.lineTo(-3, -4.5)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
    // small base dot
    ctx.fillStyle = '#7a6fa0'
    ctx.beginPath()
    ctx.arc(v.px, v.py, 2.2, 0, Math.PI * 2)
    ctx.fill()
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

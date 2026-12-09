/** ROBOT SPRITE (split from render.ts verbatim): the whole static body baked
 *  once per (hue, blocked, bonus, letter[, treadPhase]) + the per-frame draw. */
import type { Robot } from '../engine'
import { stationHue } from './palette'
import { fileReady, ASSETS, ROBOT_FRAMES } from './assets'
import { roundRect } from './util'

// ---- ROBOT SPRITE CACHE: the whole STATIC body (shadow, plate, tracks,
// wheels, hull, dome, sticker, parcel) baked ONCE per (hue, blocked, bonus)
// — a robot frame is then ONE drawImage + the 12 live tread marks, instead
// of ~45 vector ops per robot per frame (~16k raster ops/s on 6 robots).
// The letter/dome colours are part of the key, so nothing changes visually.
// The solid backing is 22 px long before scaling. On a normal 24 px edge,
// same-edge collisions trigger at 12 px between centres. 0.55 makes the
// visible body about 12.1 px long, so contact occurs at a slight overlap.
export const ROBOT_DRAW_SCALE = 0.55
export const ROBOT_BODY_LENGTH = 22
export const ROBOT_BODY_WIDTH = 19
const ROBOT_SS = 4 // supersample: baked crisp, drawn scaled down
const ROBOT_BX = -13.5 // local-space sprite box (shadow included)
const ROBOT_BY = -10
const ROBOT_BW = 25.5
const ROBOT_BH = 19.5
const robotSprites = new Map<string, HTMLCanvasElement>()

export function robotSprite(hue: number, blocked: boolean, bonus: boolean, destLetter: string, treadPhase = 0): HTMLCanvasElement {
  const key = `${hue}|${blocked ? 1 : 0}|${bonus ? 1 : 0}|${destLetter}|${treadPhase}`
  let cv = robotSprites.get(key)
  if (cv) return cv
  cv = document.createElement('canvas')
  cv.width = Math.ceil(ROBOT_BW * ROBOT_SS)
  cv.height = Math.ceil(ROBOT_BH * ROBOT_SS)
  const g = cv.getContext('2d')!
  g.scale(ROBOT_SS, ROBOT_SS)
  g.translate(-ROBOT_BX, -ROBOT_BY)
  const dome = blocked ? '#ff5d4d' : `hsl(${hue},90%,62%)`

  // shadow — cast to the SOUTH-EAST, consistent with the NW sun
  g.fillStyle = 'rgba(8,2,1,0.45)'
  g.beginPath()
  g.ellipse(3.5, 4, 9.5, 4.5, 0, 0, Math.PI * 2)
  g.fill()
  // backing plate — keeps the robot readable on any background
  g.fillStyle = 'rgba(8,6,14,0.55)'
  roundRect(g, -11, -9, 22, 19, 4)
  g.fill()
  // TRACKS: two caterpillar runs along the flanks + road wheels
  for (const ty of [-6.2, 6.2]) {
    g.fillStyle = '#1a0f09'
    roundRect(g, -9.5, ty - 2.6, 19, 5.2, 2.2)
    g.fill()
    for (let k = 0; k < 5; k++) {
      const wx = -7 + k * 3.5
      g.fillStyle = '#332014'
      g.beginPath()
      g.arc(wx, ty, 1.7, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = 'rgba(255,178,130,0.30)' // NW-lit wheel rim
      g.lineWidth = 0.7
      g.stroke()
    }
  }
  // hull between the tracks — low profile, dust-caked, NW-lit
  const grad = g.createLinearGradient(-9, -8, 9, 8)
  grad.addColorStop(0, 'hsl(210,30%,36%)') // sunlit face
  grad.addColorStop(0.55, 'hsl(210,20%,22%)')
  grad.addColorStop(1, 'hsl(210,26%,12%)') // shadowed face
  g.fillStyle = grad
  roundRect(g, -8.5, -4.2, 17, 8.4, 2.5)
  g.fill()
  // sun rim along the NW edge
  g.strokeStyle = 'rgba(255,196,140,0.8)'
  g.lineWidth = 1.1
  g.beginPath()
  g.moveTo(-8.5, -2.2)
  g.lineTo(-8.5, -4.2)
  g.moveTo(-7, -4.2)
  g.lineTo(4, -4.2)
  g.stroke()
  // SE shadowed edge
  g.strokeStyle = 'rgba(20,6,3,0.85)'
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(8.5, 0.5)
  g.lineTo(8.5, 2.4)
  g.moveTo(6.5, 4.2)
  g.lineTo(-5, 4.2)
  g.stroke()
  // sensor dome (no antenna mast) — small, on the front deck
  g.fillStyle = dome
  g.beginPath()
  g.arc(5, -0.4, 2.1, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = 'rgba(255,214,160,0.85)' // NW glint on the dome
  g.beginPath()
  g.arc(4.3, -1.1, 0.8, 0, Math.PI * 2)
  g.fill()
  // bonus package — a small PARCEL: yellow crate, dark outline, cross ribbon
  if (bonus) {
    g.fillStyle = '#ffd34d'
    g.fillRect(-3.5, -3.5, 7, 7)
    g.strokeStyle = '#8a6a1c'
    g.lineWidth = 1
    g.strokeRect(-3.5, -3.5, 7, 7)
    g.fillStyle = '#8a6a1c'
    g.fillRect(-0.7, -3.5, 1.4, 7) // vertical ribbon
    g.fillRect(-3.5, -0.7, 7, 1.4) // horizontal ribbon
    g.fillStyle = 'rgba(255,255,255,0.75)' // NW glint
    g.fillRect(-2.6, -2.6, 1.2, 1.2)
  }
  // rolling tread marks — BAKED at the given phase (the spritesheet exporter
  // renders 8 phases; in-game the frame index tweens through them)
  {
    const off = (treadPhase * 3.5) % 3.5
    g.fillStyle = 'rgba(255,178,130,0.35)'
    for (const ty of [-6.2, 6.2]) {
      for (let k = 0; k < 6; k++) {
        const tx = -9.5 + ((k * 3.5 + off) % 18)
        g.fillRect(tx, ty - 0.6, 1.4, 1.2)
      }
    }
  }
  robotSprites.set(key, cv)
  return cv
}

/** Draw one derelict robot — sprite blit + the live rolling tread marks. */
export function drawRobot(ctx: CanvasRenderingContext2D, r: Robot, x: number, y: number, ux: number, uy: number, alpha: number, time: number) {
  // Tangent comes from the visible rail curve; subtle oscillation never
  // changes which way the front faces. Keep the stored heading while parked.
  const moving = r.state === 'run' && (r.holdT ?? 0) <= 0
  const ang = (moving && Math.hypot(ux, uy) > 0.5 ? Math.atan2(uy, ux) : (r.angle ?? Math.atan2(uy, ux)))
    + (moving ? Math.sin(r.wobble) * 0.025 : 0)
  ctx.save()
  // While protected, both the body and its live letter/dome blink at
  // translucent opacities; save/restore prevents leaking alpha to the HUD.
  if (r.spawnGrace > 0) ctx.globalAlpha *= Math.floor(time * 2) % 2 === 0 ? 0.3 : 0.65
  ctx.translate(x, y)
  ctx.rotate(ang)
  ctx.scale(ROBOT_DRAW_SCALE, ROBOT_DRAW_SCALE)

  const bodyHue = 210

  // STATIC BODY + CATERPILLAR ANIMATION = ONE SPRITESHEET FILE
  // (gfx/robots/robot-frames.png: 8 rolling frames of ONE letterless robot,
  // rendered by tools/export_assets.ts from the same bake code). The tread
  // animation is a SPRITE-FRAME TWEEN (frame index from wobble) — the letter
  // hue dome and the bonus parcel are drawn LIVE on top (static shapes), so
  // ONE sheet serves all 12 letters.
  const hue = stationHue(r.dest)
  const sheet = fileReady(ASSETS.robotFrames) ? ASSETS.robotFrames : null
  if (sheet) {
    const fw = sheet.naturalWidth / ROBOT_FRAMES
    const fh = sheet.naturalHeight
    const frame = Math.floor(r.wobble * 6.4) % ROBOT_FRAMES
    ctx.drawImage(sheet, frame * fw, 0, fw, fh, ROBOT_BX, ROBOT_BY, ROBOT_BW, ROBOT_BH)
    // dome (destination hue / blocked red) — static shape over the sheet
    ctx.fillStyle = r.state === 'blocked' ? '#ff5d4d' : `hsl(${hue},90%,62%)`
    ctx.beginPath()
    ctx.arc(5, -0.4, 2.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,214,160,0.85)'
    ctx.beginPath()
    ctx.arc(4.3, -1.1, 0.8, 0, Math.PI * 2)
    ctx.fill()
    if (r.bonus) {
      ctx.fillStyle = '#ffd34d'
      ctx.fillRect(-3.5, -3.5, 7, 7)
      ctx.strokeStyle = '#8a6a1c'
      ctx.lineWidth = 1
      ctx.strokeRect(-3.5, -3.5, 7, 7)
      ctx.fillStyle = '#8a6a1c'
      ctx.fillRect(-0.7, -3.5, 1.4, 7)
      ctx.fillRect(-3.5, -0.7, 7, 1.4)
    }
  } else {
    // fallback until the sheet file arrives (runtime bake, same art)
    const sprite = robotSprite(hue, r.state === 'blocked', r.bonus, r.destLetter ?? '?')
    ctx.drawImage(sprite, ROBOT_BX, ROBOT_BY, ROBOT_BW, ROBOT_BH)
  }

  // destination letter — small corner sticker, UPRIGHT (screen-aligned, as
  // before): drawn live on top of the sprite, un-rotated; robots are NOT
  // the signalling layer — the STATION carries the state
  ctx.rotate(-ang)
  ctx.fillStyle = 'rgba(10,6,3,0.94)'
  roundRect(ctx, -9.2, -7.6, 9.4, 8.6, 2)
  ctx.fill()
  ctx.strokeStyle = r.paintBorder
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = r.paintLetter
  ctx.font = 'bold 9px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(r.destLetter ?? '?', -4.5, -3.3)
  ctx.rotate(ang)

  // exhaust smoke puffs
  ctx.restore()
}

// ---- PHYSICAL ASSET FILES (the tiles/robots are REAL PNG files on disk,
// rendered once by tools/export_assets.ts from THE SAME bake code — overlaid
// on the background tiles like the original's tileset; the runtime bake is

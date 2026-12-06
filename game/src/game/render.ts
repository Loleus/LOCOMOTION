import { CELL, type Edge, type Junction, type LevelGraph, type Vertex } from './level'
import type { Engine, Robot } from './engine'

/** station identity hue: GOLDEN-ANGLE spacing (137.5 deg) — consecutive
 *  stations (A, B, C...) always land in clearly different colour bands
 *  (the old 47 deg step put C=94 and D=141, both greens). One source of
 *  truth for the robot's destination letter AND the station chip. */
export const stationHue = (idx: number) => Math.round((idx * 137.508) % 360)

// per-frame chip paints are CACHED (the hues are a fixed set) — the old code
// built hsl()/rgb() strings for every station on every frame
const chipIdleCache = new Map<number, string>()
const chipLetterCache = new Map<number, string>()
const chipIdle = (hue: number) => {
  let v = chipIdleCache.get(hue)
  if (!v) {
    v = `hsl(${hue}, 65%, 24%)`
    chipIdleCache.set(hue, v)
  }
  return v
}
const chipLetter = (hue: number) => {
  let v = chipLetterCache.get(hue)
  if (!v) {
    v = `hsl(${hue}, 95%, 80%)`
    chipLetterCache.set(hue, v)
  }
  return v
}
// per-level STATIC station entrance axes (px, py + unit vector AWAY from the
// entrance): the parked-robot pull needs them for every robot every frame —
// the old code re-hypot'd every station's static geometry per robot per frame
const stationAxesCache = new Map<number, { x: number; y: number; ux: number; uy: number }[]>()
function stationAxes(level: LevelGraph) {
  let ax = stationAxesCache.get(level.idx)
  if (!ax) {
    ax = level.stations
      .filter((st) => st.vertex.edges.length === 1)
      .map((st) => {
        const e0 = st.vertex.edges[0]
        const o = e0.a === st.vertex ? e0.b : e0.a
        const ex = o.px - st.px
        const ey = o.py - st.py
        const l = Math.hypot(ex, ey) || 1
        return { x: st.px, y: st.py, ux: ex / l, uy: ey / l }
      })
    stationAxesCache.set(level.idx, ax)
  }
  return ax
}

// committed robots per vertex for THIS frame: ONE pass over the (short)
// robot list replaces the old per-junction scan over robots (O(j x r) ->
// O(r + j)); array-order "first match" semantics preserved via !has()
const committedAt = new Map<Vertex, Robot>()

const CHIP_GREEN = Array.from({ length: 11 }, (_, q) => {
  const g = q / 10
  return `rgb(${Math.round(38 + 50 * g)}, ${Math.round(160 + 60 * g)}, ${Math.round(66 + 44 * g)})`
})

export interface ViewTheme {
  rail: string
}

// MARS: transport routes of delivery rovers on the red planet.
// Single light source — the sun — fixed at NORTH-WEST; every highlight and
// shadow in every texture is consistent with it.
const THEME: ViewTheme = {
  rail: '#d2d7dc', // light metallic steel — bright rails over the rust soil
}

/** sun direction (NW) — all shading derives from this */
const SUN = { x: -0.66, y: -0.75 }

// ---- PER-GAME GROUND SETS (C64 shipped a different tile sheet per game) ----
// Anchors sampled from the user's Mars reference photo: mid rust h10 s50 v52,
// chocolate h23 s54, pale ochre h22 s40, dusty mauve h16 s32 v73, bright dune
// h25 s33 v73. Game A keeps the shipped look; B..L shift hue/saturation
// inside that measured family and each game carries its own roof accent.
interface GroundPalette {
  bg: string
}
const GAME_SETS: Record<string, { h: number; s: number; acc: string }> = {
  A: { h: 12, s: 44, acc: '#e0703c' }, // shipped Mars rust (photo mid-rust)
  B: { h: 22, s: 42, acc: '#8fd0b8' }, // chocolate umber, jade roof
  C: { h: 28, s: 38, acc: '#e8b23c' }, // pale ochre sand, gold roof
  D: { h: 352, s: 24, acc: '#d96f92' }, // dusty mauve-rose, rose roof
  E: { h: 18, s: 50, acc: '#f0852e' }, // hot amber, flame roof
  F: { h: 6, s: 16, acc: '#9fb4c8' }, // iron gray-rose, steel roof
  G: { h: 2, s: 42, acc: '#e05a4a' }, // crimson brown, red roof
  H: { h: 36, s: 30, acc: '#b8c96a' }, // khaki regolith, olive roof
  I: { h: 14, s: 26, acc: '#e0a2c2' }, // dusty pink, pink roof
  J: { h: 11, s: 44, acc: '#c9876a' }, // sienna, copper roof
  K: { h: 334, s: 22, acc: '#a88ae0' }, // maroon mauve, violet roof
  L: { h: 30, s: 44, acc: '#ffd34d' }, // golden dune sea, yellow roof
}
const hsl = (h: number, s: number, l: number, a = 1) =>
  a >= 1 ? `hsl(${h} ${s}% ${l}%)` : `hsl(${h} ${s}% ${l}% / ${a})`

/** Ground palette of the board's GAME (first letter of the board name);
 *  custom U: boards fall back to game A. Rails and the black bed stay
 *  identical everywhere — the SET differs in soil, rocks, craters and the
 *  station accent, exactly how the C64 sheets differed. */
const gpCache = new Map<number, GroundPalette>()
export function groundPalette(level: LevelGraph): GroundPalette {
  const hit = gpCache.get(level.idx)
  if (hit) return hit
  const built = _groundPalette(level)
  gpCache.set(level.idx, built)
  return built
}

function _groundPalette(level: LevelGraph): GroundPalette {
  const g = GAME_SETS[level.name?.[0] ?? 'A'] ?? GAME_SETS.A
  const { h, s } = g
  return {
    bg: hsl(h, s, 8),
  }
}

/** deterministic PRNG (mulberry32) for the procedural terrain tiles */
function marsRng(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * GROUND TILE ATLAS — the revolve model: every 24x24 cell of the board is
 * a DETAILED regolith tile CUT at 160px from the photo (per-tile JPEG
 * file, no atlas) and drawn at ~its natural on-screen size - the texture
 * reads exactly as large as in the photo. 8 tiles per game set, feathered
 * edges so they tile seamlessly within a board
 * deterministically per cell, so the field never reads as one repeated
 * tile. Everything on a tile is texture the photos actually show: dense
 * sharp grain, micro-cracks with a lit companion edge, a few irregular
 * pebbles, a slightly darker rim so tiles read as tiles.
 */
const groundTiles = new Map<string, HTMLImageElement>()

/** The GENERATED seamless ground tile for the board's game: ONE 320x320
 *  JPEG per game set (game/public/gfx/ground-<L>.jpg, committed to the
 *  repo; tools/generate_ground.py: photo crop, tinted, seamless via the
 *  offset trick). The tile REPEATS across the whole board — the asset
 *  model is "one seamless tile per section, nothing else". Loads async;
 *  the static layer rebuilds when it arrives. Non A..L letters fall back
 *  to A. */
// PRE-SCALED GROUND: the 320x320 photo tile is resampled by drawImage ON
// EVERY FRAME at a different scale — a costly resampler pass over 4.9MB of
// decoded pixels per cell per frame (12 cells x 60fps). Bake each set ONCE
// per cell device size into a small canvas; the frame then blits 1:1.
const groundScaled = new Map<string, HTMLCanvasElement>()

function scaledGround(img: HTMLImageElement, key: string, cellDev: number): HTMLCanvasElement {
  const ck = `${key}@${cellDev}`
  let cv = groundScaled.get(ck)
  if (cv) return cv
  cv = document.createElement('canvas')
  cv.width = cellDev
  cv.height = cellDev
  const g = cv.getContext('2d')!
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, cellDev, cellDev)
  groundScaled.set(ck, cv)
  return cv
}

function groundSheet(level: LevelGraph): HTMLImageElement | null {
  const letter = level.name?.[0] ?? 'A'
  const key = GAME_SETS[letter] ? letter : 'A'
  let img = groundTiles.get(key)
  if (!img) {
    img = new Image()
    img.onload = () => {
      invalidateStatic()
      // previews (menu boards) draw once + on resize: rekick them all
      window.dispatchEvent(new Event('resize'))
    }
    img.src = gfxUrl(`gfx/ground-${key}.jpg`)
    groundTiles.set(key, img)
  }
  return img.complete && img.naturalWidth > 0 ? img : null
}

let staticLayer: HTMLCanvasElement | null = null
let staticLevelIdx = -1
let staticScale = -1
let staticDirty = true // used by preloadTileFiles onload (runtime) — declaration order is safe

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
export function buildStatic(level: LevelGraph, scale: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(level.widthPx * scale)
  cv.height = Math.ceil(level.heightPx * scale)
  const ctx = cv.getContext('2d')!
  ctx.scale(scale, scale)

  // martian terrain: the GENERATED GROUND TILES (revolve asset model —
  // the sheets are built by tools/generate_ground.py and live in the repo),
  // 8 per-set tiles picked deterministically per cell (shuffle bag, no
  // left/top repeat), drawn at natural texture scale
  const GS = groundSheet(level)
  if (!GS) {
    ctx.fillStyle = groundPalette(level).bg
    ctx.fillRect(0, 0, level.widthPx, level.heightPx)
  } else {
    // ONE PHOTO TILE, MIRROR-REPEATED: the file is the untouched photo
    // crop (zero edge processing — no smeared bands, no erased grain);
    // each cell draws it normally or flipped by cell parity, so adjacent
    // cells are mirror images and every edge continues PIXEL-FOR-PIXEL
    // into its neighbour. The tile is PRE-SCALED once to the cell's device
    // size — the frame does a 1:1 blit, never a per-frame resample of the
    // 320px photo (that resample was a big recurring per-frame cost).
    const cellDev = Math.max(1, Math.round(CELL * scale)) // scale here = boardScale * dpr
    const GSs = scaledGround(GS, level.name?.[0] ?? 'A', cellDev)
    for (let ty = 0; ty < level.H; ty++) {
      for (let tx = 0; tx < level.W; tx++) {
        const fx = tx % 2 === 1
        const fy = ty % 2 === 1
        if (!fx && !fy) {
          ctx.drawImage(GSs, tx * CELL, ty * CELL, CELL, CELL)
        } else {
          ctx.save()
          ctx.translate(tx * CELL + (fx ? CELL : 0), ty * CELL + (fy ? CELL : 0))
          ctx.scale(fx ? -1 : 1, fy ? -1 : 1)
          ctx.drawImage(GSs, 0, 0, CELL, CELL)
          ctx.restore()
        }
      }
    }
  }
  const P = groundPalette(level)

  // rails: generated track tiles — speckled basalt bed + sleepers + rails — dark ballast bed, sleepers, two crisp rails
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
  }

  // ---- KAFLE: one canonical tile per object, vertex-centred ----
  // Every tile is SELF-CONTAINED: its rails always meet the tile edges at
  // the FIXED offsets (centre ±1.7), so any two adjacent tiles connect BY
  // CONSTRUCTION — no per-edge maths, no normals, no trims. This is the
  // C64 charset model (and the REVOLVE generator model: connections run
  // centre -> edge midpoints).
  //   H / V       straight (sleepers at 4/12/20 = uniform 8px world rhythm)
  //   NE/SE/SW/NW corner (inner rails meet at ONE point, outer rail =
  //               quarter-arc centred at the inner point — real railway corner)
  //   CROSS       two straights overlaid ('#')
  //   *_s         station variants (rails stop 10px from centre; depot covers)
  //   junctions   dynamic Y-atlas layer (owns the tile interior)
  if (fileReady(ASSETS.tileset)) TILESET = ASSETS.tileset
  else if (!TILESET) TILESET = bakeTileset()
  // EAGER ROBOT SPRITES: bake every (letter hue, blocked, bonus) variant
  // NOW — at level build — so the first frame a new robot materialises never
  // bakes a canvas or uploads a fresh GPU texture (the observed spawn-day
  // hitch); 8 stations x2x2 = 32 tiny canvases, cached for the whole session
  for (let si = 0; si < level.stations.length; si++) {
    const hue = stationHue(si)
    const letter = level.stations[si].letter
    for (const blocked of [false, true]) {
      for (const bonus of [false, true]) robotSprite(hue, blocked, bonus, letter)
    }
  }
  for (const v of level.vertices) {
    // TILES ONLY AT TILE CENTRES: editor polyline STUBS end on tile
    // BOUNDARIES — those graph vertices are real (trains traverse them,
    // exactly as before) but must NOT draw tiles: a 24px tile centred on
    // a boundary overlays the neighbouring tile phase-shifted by half a
    // pitch = the merged double-ladder bars. An unmatched port's stub is
    // already VISIBLE as its own tile's rails (a 24px tile spans the full
    // cell, rails reaching every open port's edge).
    if (v.kx % 2 === 0 || v.ky % 2 === 0) continue
    const arms = v.edges.map((e) => nrmKey((e.a === v ? e.b : e.a).px - v.px, (e.a === v ? e.b : e.a).py - v.py))
    let id = -1
    if (v.deg >= 4) id = 6
    else if (v.deg === 2) {
      id = ({ EW: 0, NS: 1, EN: 2, ES: 3, SW: 4, NW: 5 } as Record<string, number>)[[...arms].sort().join('')] ?? -1
    } else if (v.deg === 1) {
      // dead end: a straight tile along its single arm (rails butt at centre)
      id = arms[0] === 'N' || arms[0] === 'S' ? 1 : 0
    }
    if (id < 0) continue // junctions = dynamic Y layer
    if (v.stationIdx >= 0) id = id === 6 ? 6 : id + 7 // station variants 7..12
    // INTEGER-SNAPPED dest rect (device px): every tile samples the 240px
    // strip into an exact integer rectangle — adjacent tiles share exact
    // seams and ties land at the SAME phase in every tile (fractional dests
    // made the sampler shift the rhythm per tile). Same for the Y layer.
    const sd = scale // device px per world unit (this canvas is scale*dpr)
    const x0 = Math.round((v.px - 12) * sd) / sd
    const y0 = Math.round((v.py - 12) * sd) / sd
    const x1 = Math.round((v.px + 12) * sd) / sd
    const y1 = Math.round((v.py + 12) * sd) / sd
    ctx.drawImage(TILESET, id * 24 * TILE_K, 0, 24 * TILE_K, 24 * TILE_K, x0, y0, x1 - x0, y1 - y0)
  }

    // NO DEPOT BLOCK: the brown 16x16 building was the "brown blocks" the
    // user ordered removed from stations — the station is the rails + ties
    // + the NAMEPLATE CHIP only (the chip carries the letter and state)

  return cv
}

// ---- ROBOT SPRITE CACHE: the whole STATIC body (shadow, plate, tracks,
// wheels, hull, dome, sticker, parcel) baked ONCE per (hue, blocked, bonus)
// — a robot frame is then ONE drawImage + the 12 live tread marks, instead
// of ~45 vector ops per robot per frame (~16k raster ops/s on 6 robots).
// The letter/dome colours are part of the key, so nothing changes visually.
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
function drawRobot(ctx: CanvasRenderingContext2D, r: Robot, x: number, y: number, ux: number, uy: number, alpha: number, time: number) {
  const ang = r.angle ?? Math.atan2(uy, ux)
  // NO rocking tilt: the robot drives steady (the old sinusoid tilt made
  // the whole game feel like it ran on an oscillator). r.wobble survives
  // only as the rolling tread-marks phase.
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ang)
  ctx.scale(0.75, 0.75) // compact rover: no longer fills the tile like a fat donut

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
// only the fallback until/unless the files load) ----
export interface AssetImages {
  tileset?: HTMLImageElement
  yatlas?: HTMLImageElement
  robotFrames?: HTMLImageElement // SPRITESHEET: 8 caterpillar frames of ONE letterless robot
}
export const ROBOT_FRAMES = 8
const ASSETS: AssetImages = {}
let assetDone = false
/** preload the physical asset files; onPct(0..1) drives the loading bar;
 *  resolves when every file is in (or after a 4 s fallback timeout) */
/** gfx URL with a content-version query — bump GFXV whenever the exported
 *  textures change. A NEW URL cannot be served stale by ANY cache layer
 *  (SW cache-first, browser HTTP cache): the browser had never seen it. */
export const GFXV = '50gu'
export const gfxUrl = (p: string) => `${p}?v=${GFXV}`

/** CONTENT CHECK on a loaded strip: sample the straight-EW tile's centre
 *  lane. The CURRENT bake has FIVE ties at the 4.8 pitch (~110 dark rows);
 *  the pre-50gg bake had THREE at 8px (~66). A file whose geometry predates
 *  the current code is REJECTED (engine bakes dynamically instead) — the
 *  drawn board is correct no matter what bytes any cache layer served. */
export function stripMatchesCode(img: HTMLCanvasElement | HTMLImageElement, tiles: number): boolean {
  const cv = document.createElement('canvas')
  cv.width = 240
  cv.height = 240
  const g = cv.getContext('2d')
  if (!g) return true
  // crop TILE 0 only (the straight-EW) — never the whole strip squeezed.
  // EW ties are VERTICAL bars at x = 24/72/120/168/216 spanning y 86..154:
  // count dark COLUMNS across that band — 5 ties = ~110 columns (current),
  // the pre-50gg 3-tie bake = ~66.
  g.drawImage(img as HTMLCanvasElement, 0, 0, 240, 240, 0, 0, 240, 240)
  let dark = 0
  try {
    const d = g.getImageData(0, 88, 240, 64).data
    for (let x = 0; x < 240; x++) {
      let colDark = 0
      for (let y = 0; y < 64; y++) {
        const i = (y * 240 + x) * 4
        if (d[i + 3] > 100 && d[i] < 95 && d[i + 1] < 85) colDark++
      }
      if (colDark > 10) dark++
    }
  } catch {
    return true // tainted canvas etc. — trust the file
  }
  return dark > 90
}

/** Y-atlas check: tile 0's arm centre lane — current bake = 2 ties (~44
 *  dark rows), the pre-50gi bake = a SOLID bed channel (~90+). */
export function yatlasMatchesCode(img: HTMLCanvasElement | HTMLImageElement): boolean {
  const cv = document.createElement('canvas')
  cv.width = 240
  cv.height = 240
  const g = cv.getContext('2d')
  if (!g) return true
  g.drawImage(img as HTMLCanvasElement, 0, 0, 240, 240)
  let dark = 0
  try {
    // N arm: sample the tie band y 30..110 (ties at y=48 and y=96 world
    // 4.8/9.6), count dark COLUMNS in x 96..144 — 2 ties = ~44 cols; the
    // old solid bed fills the whole lane (~200+)
    const d = g.getImageData(96, 30, 48, 80).data
    for (let x = 0; x < 48; x++) {
      let colDark = 0
      for (let y = 0; y < 80; y++) {
        const i = (y * 48 + x) * 4
        if (d[i + 3] > 100 && d[i] < 100 && d[i + 1] < 90) colDark++
      }
      if (colDark > 8) dark++
    }
  } catch {
    return true
  }
  return dark > 20 && dark < 90 // two ties pass; solid old bed rejected
}

export function preloadTileFiles(onPct?: (pct: number) => void): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  const list: string[] = [gfxUrl('gfx/tiles/tileset.png'), gfxUrl('gfx/tiles/yatlas.png'), gfxUrl('gfx/robots/robot-frames.png')]
  let loaded = 0
  return new Promise<void>((resolve) => {
    const fin = () => {
      loaded++
      onPct?.(Math.min(1, loaded / list.length))
      if (loaded >= list.length) {
        assetDone = true
        staticDirty = true
        resolve()
      }
    }
    const mk = (src: string, key: 'tileset' | 'yatlas' | 'robotFrames'): HTMLImageElement => {
      const im = new Image()
      im.src = src
      // files finish loading AFTER the first (fallback-baked) static layer:
      // dirty it so the next frame re-bakes from the REAL tile files
      im.onload = () => {
        // CONTENT VERIFICATION: a stale-geometry file (any old cache layer)
        // is rejected — the engine then renders its own dynamic bake
        const ok = key === 'tileset' ? stripMatchesCode(im, 13) : key === 'yatlas' ? yatlasMatchesCode(im) : true
        if (!ok) {
          (ASSETS as unknown as Record<string, HTMLImageElement | undefined>)[key] = undefined
        } else {
          (ASSETS as unknown as Record<string, HTMLImageElement | undefined>)[key] = im
        }
        fin()
      }
      im.onerror = fin
      ;(ASSETS as unknown as Record<string, HTMLImageElement | undefined>)[key] = im
      return im
    }
    if (!ASSETS.tileset) mk(list[0], 'tileset')
    else fin()
    if (!ASSETS.yatlas) mk(list[1], 'yatlas')
    else fin()
    if (!ASSETS.robotFrames) mk(list[2], 'robotFrames')
    else fin()
    setTimeout(() => {
      assetDone = true
      resolve()
    }, 4000)
  })
}
export const assetsDone = () => assetDone
const fileReady = (im?: HTMLImageElement | null): im is HTMLImageElement => !!im && im.complete && im.naturalWidth > 0

export interface RenderOpts {
  scale: number
  cursor?: { x: number; y: number } | null
  hoverJunction?: number // junction idx or -1
  levelPreviewLabel?: string
  /** TRAINER: pulse-ring each robot's destination station in the robot's hue */
  showTargets?: boolean
}

// ---- CANONICAL TILESET (C64 charset model) ----
// All tiles are 24x24 board px, baked at TILE_K resolution. Connections at
// FIXED offsets (centre ±1.7 on each tile edge) => adjacent tiles always
// connect. Sleepers at 4/12/20 => uniform 8px rhythm forever (24 % 8 == 0).
export const TILE_K = 10 // vector tiles baked at 240px: always downsampled to the screen
let TILESET: CanvasImageSource | null = null

function drawStraightTile(ctx: CanvasRenderingContext2D, vertical: boolean, station: boolean, railsOnly = false) {
  // SLEEPERS under the rails — switch-tie geometry (half 3.4, width 2.2,
  // same colour) at 12±5.2 and 12±9.8 PLUS one on the tile centre (12):
  // every track gets ties, INCLUDING the station rails (the user reminded
  // three times; the depot blocks were what had to go, not the ties)
  ctx.strokeStyle = '#241407'
  ctx.lineWidth = 2.2
  ctx.lineCap = 'butt'
  // EVEN 4.8px pitch: gaps identical WITHIN the tile (4.8) and ACROSS the
  // seam ((24-21.6)+2.4 = 4.8) — the old 2.2/6.8/12/17.2/21.8 had 4.6/5.2/
  // 5.2/4.6 gaps + a 4.4 seam gap = every tile boundary read as a jog
  // railsOnly: skip the ties (the CROSS tile overlays two straights — two
  // tie sets at 90° read as a solid dark blob; one set + both rail sets)
  if (!railsOnly) for (const c of [2.4, 7.2, 12, 16.8, 21.6]) {
    ctx.beginPath()
    if (vertical) { ctx.moveTo(12 - 3.4, c); ctx.lineTo(12 + 3.4, c) } else { ctx.moveTo(c, 12 - 3.4); ctx.lineTo(c, 12 + 3.4) }
    ctx.stroke()
  }
  ctx.strokeStyle = THEME.rail
  ctx.lineWidth = 1.1
  for (const s of [-1.7, 1.7]) {
    ctx.beginPath()
    if (vertical) { ctx.moveTo(12 + s, 0); ctx.lineTo(12 + s, 24) } else { ctx.moveTo(0, 12 + s); ctx.lineTo(24, 12 + s) }
    ctx.stroke()
  }
}

function drawCornerTile(ctx: CanvasRenderingContext2D, d1: Pt, d2: Pt, station: boolean) {
  const c = { x: 12, y: 12 }
  const perpToward = (u: Pt, toward: Pt) => {
    const p = { x: -u.y, y: u.x }
    return p.x * toward.x + p.y * toward.y > 0 ? p : { x: -p.x, y: -p.y }
  }
  const p1 = perpToward(d1, d2)
  const p2 = perpToward(d2, d1)
  const IP = { x: c.x + (p1.x + p2.x) * 1.7, y: c.y + (p1.y + p2.y) * 1.7 }
  // SLEEPERS: both arms anchored FROM THEIR EDGE at the straights' seam
  // rhythm (2.4 / 7.2 into the tile = pitch 4.8 across BOTH seams) + ONE
  // radial tie in the bend between them. (A single path-parameterised run
  // cannot match both seams: the corner cuts ~0.7px off the 24px path.)
  // Station corners included (ties live under every track).
  ctx.strokeStyle = '#241407'
  ctx.lineWidth = 2.2
  ctx.lineCap = 'butt'
  for (const d of [d1, d2]) {
    for (const dist of [9.6, 4.8]) {
      const tx = c.x + d.x * dist
      const ty = c.y + d.y * dist
      ctx.beginPath()
      ctx.moveTo(tx - d.y * 3.4, ty + d.x * 3.4)
      ctx.lineTo(tx + d.y * 3.4, ty - d.x * 3.4)
      ctx.stroke()
    }
  }
  // ONE radial tie in the bend: sleepers on a curve run ALONG THE RADIUS
  // from the arc centre IP — bisector direction between the two arms,
  // spanning the track band (inner miter point .. just past the outer
  // rail arc). Nothing pokes out; the bend reads as tied track.
  {
    const sx = p1.x + p2.x
    const sy = p1.y + p2.y
    const l = Math.hypot(sx, sy) || 1
    const u = { x: -sx / l, y: -sy / l }
    ctx.beginPath()
    ctx.moveTo(IP.x + u.x * 1.0, IP.y + u.y * 1.0)
    ctx.lineTo(IP.x + u.x * 3.2, IP.y + u.y * 3.2)
    ctx.stroke()
  }
  ctx.strokeStyle = THEME.rail
  ctx.lineWidth = 1.1
  // inner rail of each arm: edge midpoint -> inner corner point (or the
  // depot trim for stations)
  for (const [d, p] of [
    [d1, p1],
    [d2, p2],
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(c.x + d.x * 12 + p.x * 1.7, c.y + d.y * 12 + p.y * 1.7)
    ctx.lineTo(IP.x, IP.y)
    ctx.stroke()
  }
  // outer rails: straight to the tangent points, quarter-arc between them
  for (const p of [p1, p2]) {
    ctx.beginPath()
    ctx.moveTo(c.x + (p === p1 ? d1 : d2).x * 12 - p.x * 1.7, c.y + (p === p1 ? d1 : d2).y * 12 - p.y * 1.7)
    ctx.lineTo(IP.x - p.x * 3.4, IP.y - p.y * 3.4)
    ctx.stroke()
  }
  const T1 = { x: IP.x - p1.x * 3.4, y: IP.y - p1.y * 3.4 }
  const T2 = { x: IP.x - p2.x * 3.4, y: IP.y - p2.y * 3.4 }
  const a1 = Math.atan2(T1.y - IP.y, T1.x - IP.x)
  const a2 = Math.atan2(T2.y - IP.y, T2.x - IP.x)
  let diff = a2 - a1
  while (diff > Math.PI) diff -= 2 * Math.PI
  while (diff < -Math.PI) diff += 2 * Math.PI
  ctx.beginPath()
  ctx.arc(IP.x, IP.y, 3.4, a1, a2, diff < 0)
  ctx.stroke()
}

/** STATION palette icon: the in-game station tile (FULL straight track) with
 *  the chip plate on the FAR face — AWAY from the entry edge, exactly like the
 *  in-game nameplate (mounted opposite the entrance). The EMPTY side of the
 *  plate faces the entry rails, so the entry direction still reads clearly. */
export function bakeStationIcon(entry: 'N' | 'E' | 'S' | 'W'): HTMLCanvasElement {
  const d: Pt = entry === 'N' ? DIRS.N : entry === 'E' ? DIRS.E : entry === 'S' ? DIRS.S : DIRS.W
  const cv = document.createElement('canvas')
  cv.width = 24 * TILE_K
  cv.height = 24 * TILE_K
  const ctx = cv.getContext('2d')!
  ctx.setTransform(TILE_K, 0, 0, TILE_K, 0, 0)
  drawStraightTile(ctx, entry === 'N' || entry === 'S', true)
  // FAR-face rule from the game renderer (8.4px opposite the entrance),
  // pulled to 7.4 so the plate stays inside the icon tile
  const cx = 12 - d.x * 7.4
  const cy = 12 - d.y * 7.4
  ctx.fillStyle = chipIdle(210)
  roundRect(ctx, cx - 3.8, cy - 3.8, 7.6, 7.6, 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(10,6,3,0.75)'
  ctx.lineWidth = 1
  ctx.stroke()
  return cv
}

export function bakeTileset(): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = 13 * 24 * TILE_K
  cv.height = 24 * TILE_K
  const ctx = cv.getContext('2d')!
  const at = (i: number, fn: () => void) => {
    ctx.save()
    ctx.setTransform(TILE_K, 0, 0, TILE_K, i * 24 * TILE_K, 0)
    fn()
    ctx.restore()
  }
  at(0, () => drawStraightTile(ctx, false, false))
  at(1, () => drawStraightTile(ctx, true, false))
  const corners: [Pt, Pt][] = [
    [DIRS.N, DIRS.E],
    [DIRS.E, DIRS.S],
    [DIRS.S, DIRS.W],
    [DIRS.W, DIRS.N],
  ]
  corners.forEach(([d1, d2], k) => at(2 + k, () => drawCornerTile(ctx, d1, d2, false)))
  at(6, () => {
    // BOTH tie ladders: E-W vertical ties + N-S horizontal ties — the C64
    // '#' look. (The 50gj railsOnly experiment fought the boundary-vert
    // bug, fixed properly in 50gt; the perpendicular set is what the
    // vertical track needs — without it the N-S rails run bare.)
    drawStraightTile(ctx, false, false)
    drawStraightTile(ctx, true, false)
  })
  at(7, () => drawStraightTile(ctx, false, true))
  at(8, () => drawStraightTile(ctx, true, true))
  corners.forEach(([d1, d2], k) => at(9 + k, () => drawCornerTile(ctx, d1, d2, true)))
  return cv
}

// ---- Y-TILE ATLAS (REVOLVE generator model) ----
// 12 canonical 24x24 tiles: 4 arm classes (which 3 of N/E/S/W are present)
// x 3 closed arms. Connections run centre -> edge midpoints, the joint is
// mitered at the centre with INTERIOR normals (inner rail meets inner rail).
// PURE C64: rails only — the closed arm is a gap; bed comes from per-edge.
type Pt = { x: number; y: number }
const DIRS: Record<string, Pt> = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } }
const nrmKey = (x: number, y: number): string => {
  const l = Math.hypot(x, y) || 1
  const ux = x / l
  const uy = y / l
  if (uy < -0.5) return 'N'
  if (ux > 0.5) return 'E'
  if (uy > 0.5) return 'S'
  return 'W'
}
const Y_CLASSES = ['ENW', 'ENS', 'NSW', 'ESW'] // 3-of-4 arm sets (sorted)
const Y_CLASS: Record<string, number> = {}
Y_CLASSES.forEach((c, i) => (Y_CLASS[c] = i))
const Y_INDEX: Record<string, number> = {}
for (let ci = 0; ci < 4; ci++) for (let k = 0; k < 3; k++) Y_INDEX[Y_CLASSES[ci] + k] = ci * 3 + k

/** merged-Y rails between the two OPEN arms, centred at (cx,cy).
 *  oA/oB: OUTWARD unit directions of the open arms (toward the tile edges) —
 *  ONE convention for both arms (the old mixed into/out convention mirrored
 *  arm B, so the split pointed at the closed/empty side). PURE C64: rails
 *  only — the closed arm is simply a gap; the ballast comes from the
 *  per-edge layer. The joint is mitered at the centre with INTERIOR normals,
 *  the same IP math as the corner tiles (offset ±1.7), so all tiles connect
 *  by construction. */
function drawYMerged(ctx: CanvasRenderingContext2D, cx: number, cy: number, oA: Pt, oB: Pt, oC?: Pt) {
  let nA = { x: -oA.y, y: oA.x } // perpendicular of A...
  if (nA.x * oB.x + nA.y * oB.y < 0) nA = { x: -nA.x, y: -nA.y } // ...pointing TOWARD arm B
  let nB = { x: -oB.y, y: oB.x }
  if (nB.x * oA.x + nB.y * oA.y < 0) nB = { x: -nB.x, y: -nB.y } // ...pointing TOWARD arm A
  const straight = oA.x * oB.x + oA.y * oB.y < -0.5 // opposite arms: straight through
  const bn = straight ? nA : nB // across the centre the side flips for a straight pair

  // BED UNDER THE RAILS (switch tiles only): a dark soil channel that
  // FOLLOWS the track centreline — the d34d97f shape (centre stroke under
  // the rails), NOT a full-tile slab (never wanted). Warm dark brown,
  // clearly darker than the texture but never black; the grain reads through.
  // ALL THREE arms get the channel: the two open ones under the rails AND
  // the CLOSED branch (rails only gap there) — the dark channel is what
  // tells the player the route continues that way once the switch is
  // thrown; bare texture read as "no way through".
  // OPAQUE warm brown (never black): a translucent channel would stack
  // darker where the arm strokes overlap at the joint. Each arm is stroked
  // separately with a BUTT cap so the bed ends FLUSH at the tile edge —
  // round caps bulged half-discs of soil onto the neighbouring tiles (the
  // blobs). A filled disc at the centre rounds the joint. Width 6.4px:
  // the soil rim shows LESS past the rails than the tie ends do (ties
  // reach ±3.4), per the user.
  ctx.strokeStyle = '#4a331d'
  ctx.fillStyle = '#4a331d'
  ctx.lineWidth = 4.8
  ctx.lineCap = 'butt'
  for (const o of [oA, oB, oC] as const) {
    if (!o) continue
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + o.x * 12, cy + o.y * 12)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(cx, cy, 2.4, 0, Math.PI * 2)
  ctx.fill()

  // ROTATOR HUB (the revolve turntable cue): a round plate centred on the
  // switch's centre point — flat disc, two-tone NW-lit rim, four lug bolts
  // on the diagonals, centre axle. Perfectly symmetric (no offset shadow
  // blob); reads as "this element rotates" like revolve's rotator tiles.
  ctx.fillStyle = '#4e3318'
  ctx.beginPath()
  ctx.arc(cx, cy, 4.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#6d4b26'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.arc(cx, cy, 4.1, Math.PI * 0.75, Math.PI * 1.85) // lit NW rim
  ctx.stroke()
  ctx.strokeStyle = '#2a180b'
  ctx.beginPath()
  ctx.arc(cx, cy, 4.1, Math.PI * 1.85, Math.PI * 2.75) // shaded SE rim
  ctx.stroke()
  for (const k of [0, 1, 2, 3]) {
    const a = Math.PI / 4 + (k * Math.PI) / 2
    const lx = cx + Math.cos(a) * 2.7
    const ly = cy + Math.sin(a) * 2.7
    ctx.fillStyle = '#241407'
    ctx.beginPath()
    ctx.arc(lx, ly, 0.8, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,214,170,0.45)' // bolt glint, NW
    ctx.beginPath()
    ctx.arc(lx - 0.25, ly - 0.25, 0.3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#1c1108'
  ctx.beginPath()
  ctx.arc(cx, cy, 0.95, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,222,180,0.6)'
  ctx.beginPath()
  ctx.arc(cx - 0.3, cy - 0.3, 0.32, 0, Math.PI * 2)
  ctx.fill()

  // C64 SLEEPERS: sparse brown ties under the open track — the switch
  // tile's distinguishing feature (plain straight/corner tiles stay bare).
  // Two ties per open arm, rails drawn ON TOP of them; the closed arm keeps
  // its pure rail gap. Drawn under the rails, so they never read as bars.
  // Mid warm brown: clearly visible ON the dark bed (a near-black tie would
  // vanish into it).
  // Ties DARKER than the bed (#664422); length back to the long-standing
  // half 3.4 — the +2px-per-side experiment read as massively longer on
  // screen (~4x display scale) and was reverted.
  ctx.strokeStyle = '#241407'
  ctx.lineWidth = 2.2
  ctx.lineCap = 'butt'
  const tie = (d: Pt, dist: number) => {
    const tx = cx + d.x * dist
    const ty = cy + d.y * dist
    const half = 3.4
    ctx.beginPath()
    ctx.moveTo(tx - d.y * half, ty + d.x * half)
    ctx.lineTo(tx + d.y * half, ty - d.x * half)
    ctx.stroke()
  }
  tie(oA, 5.2)
  tie(oA, 9.8)
  tie(oB, 5.2)
  tie(oB, 9.8)

  // switch rails: THE SAME light metallic steel as every other rail —
  // always referenced from THEME so plain and switch rails can never drift
  // into two different colours again
  ctx.strokeStyle = THEME.rail
  ctx.lineWidth = 1.1
  if (straight) {
    for (const side of [-1.7, 1.7]) {
      const ax = cx + oA.x * 12 + nA.x * side
      const ay = cy + oA.y * 12 + nA.y * side
      const bx = cx + oB.x * 12 + bn.x * side
      const by = cy + oB.y * 12 + bn.y * side
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.lineTo(cx + nA.x * side, cy + nA.y * side)
      ctx.lineTo(bx, by)
      ctx.stroke()
    }
  } else {
    // TURNING SWITCH = REAL ARC, exactly the corner-tile geometry: the
    // inner rails meet at the inner point IP, the outer rails run to the
    // tangent points, and a quarter-arc (radius 3.4, centred at IP) closes
    // the curve — the same bend as every plain corner tile on the board.
    const IP = { x: cx + (nA.x + nB.x) * 1.7, y: cy + (nA.y + nB.y) * 1.7 }
    for (const [o, n] of [[oA, nA], [oB, nB]] as const) {
      // inner rail: edge midpoint -> inner point
      ctx.beginPath()
      ctx.moveTo(cx + o.x * 12 + n.x * 1.7, cy + o.y * 12 + n.y * 1.7)
      ctx.lineTo(IP.x, IP.y)
      ctx.stroke()
      // outer rail: edge midpoint -> tangent point
      ctx.beginPath()
      ctx.moveTo(cx + o.x * 12 - n.x * 1.7, cy + o.y * 12 - n.y * 1.7)
      ctx.lineTo(IP.x - n.x * 3.4, IP.y - n.y * 3.4)
      ctx.stroke()
    }
    const T1 = { x: IP.x - nA.x * 3.4, y: IP.y - nA.y * 3.4 }
    const T2 = { x: IP.x - nB.x * 3.4, y: IP.y - nB.y * 3.4 }
    const a1 = Math.atan2(T1.y - IP.y, T1.x - IP.x)
    const a2 = Math.atan2(T2.y - IP.y, T2.x - IP.x)
    let diff = a2 - a1
    while (diff > Math.PI) diff -= 2 * Math.PI
    while (diff < -Math.PI) diff += 2 * Math.PI
    ctx.beginPath()
    ctx.arc(IP.x, IP.y, 3.4, a1, a2, diff < 0)
    ctx.stroke()
  }
}

let Y_ATLAS: CanvasImageSource | null = null
// per-junction cached geometry (arm keys + Y class) — computed once
const JGEO = new Map<Junction, { arms: string[]; cls: number | undefined; distinct: boolean }>()
// reusable fallback-entry pool (fallbacks should never fire on real boards;
// four slots are ample and the objects are never reallocated)
const FALLBACK_POOL: { j: Junction; pair: [number, number] }[] = Array.from({ length: 4 }, () => ({ j: null as unknown as Junction, pair: [0, 0] as [number, number] }))
let fallbackN = 0
function pushFallback(j: Junction, p0: number, p1: number) {
  const e = FALLBACK_POOL[fallbackN] ?? FALLBACK_POOL[FALLBACK_POOL.length - 1]
  e.j = j
  e.pair[0] = p0
  e.pair[1] = p1
  if (fallbackN < FALLBACK_POOL.length) fallbackN++
}

export function buildYAtlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = 12 * 24 * TILE_K
  cv.height = 24 * TILE_K
  const ctx = cv.getContext('2d')!
  for (let ci = 0; ci < 4; ci++) {
    const arms = Y_CLASSES[ci].split('') // the 3 present dirs
    const centre = { x: 12, y: 12 }
    for (let k = 0; k < 3; k++) {
      const closed = arms[k]
      const open = arms.filter((d) => d !== closed)
      ctx.save()
      ctx.setTransform(TILE_K, 0, 0, TILE_K, (ci * 3 + k) * 24 * TILE_K, 0)
      drawYMerged(ctx, centre.x, centre.y, DIRS[open[0]], DIRS[open[1]], DIRS[closed])
      ctx.restore()
    }
  }
  return cv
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
  // dpr<=2: with 224px photo tiles and 240px vector tiles every raster
  // operation is a downscale on any realistic device (24 x scale x dpr)
  // dpr<=2: with 224px photo tiles and 240px vector tiles every raster
  // operation is a downscale on any realistic device (24 x scale x dpr).
  // PIXEL BUDGET: the BACKING STORE (board px x scale x dpr, squared) is
  // capped at ~1.45MP — the old formula measured the board in board px and
  // NEVER fired, leaving a 4MP canvas that was cleared and blitted in full
  // every frame (the no-pixel-perfect rule: the eye cannot use the extra
  // pixels, the CPU/GPU pays for all of them)
  let dpr = Math.min(window.devicePixelRatio || 1, 2)

  const w = Math.ceil(level.widthPx * scale)
  const h = Math.ceil(level.heightPx * scale)
  {
    const budget = 1.45e6
    const need = w * scale * dpr * (h * scale * dpr)
    if (need > budget) dpr = Math.max(0.75, Math.sqrt(budget / (w * scale * h * scale)))
  }
  if (canvas.width !== Math.ceil(w * dpr) || canvas.height !== Math.ceil(h * dpr)) {
    canvas.width = Math.ceil(w * dpr)
    canvas.height = Math.ceil(h * dpr)
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    staticDirty = true
  }
  // the cache key MUST include the scale: the menu preview and the game
  // render the same level at DIFFERENT scales and used to steal each
  // other's static layer (the menu came back zoomed to the game's scale)
  if (staticLevelIdx !== level.idx || staticScale !== scale || staticDirty || !staticLayer) {
    staticLayer = buildStatic(level, scale * dpr)
    staticLevelIdx = level.idx
    staticScale = scale
    staticDirty = false
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // NO clearRect: the static layer is an opaque full-size image and covers
  // every canvas pixel — the clear was a redundant full-buffer write
  ctx.drawImage(staticLayer, 0, 0)

  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0)

  // STATION NAMEPLATE CHIP: small plate on the FAR face of the depot —
  // beyond the robot's footprint, so it is ALWAYS visible (a parked robot
  // can no longer hide the station's letter). Carries the letter (small,
  // upright) and the station's state:
  //   blink RED    — a robot is about to materialise here (pending entry)
  //   pulse GREEN  — a robot COMPLETED a delivery here moments ago
  //   set accent   — idle
  // text state for the chip letters: hoisted OUT of the loop (the values are
  // identical for every station — setting canvas font per station per frame
  // re-validated the state for nothing)
  ctx.font = 'bold 6.5px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const axes = stationAxes(level)
  for (const st of level.stations) {
    if (st.vertex.edges.length !== 1) continue
    const e0 = st.vertex.edges[0]
    const o = e0.a === st.vertex ? e0.b : e0.a
    const ex = o.px - st.px
    const ey = o.py - st.py
    const l = Math.hypot(ex, ey) || 1
    // chip centre: UNIFORM for every station — 8.4px from the tile centre
    // away from the entrance, mounted on the depot's far face. The parked
    // robot is pulled 4px toward the entrance (see the robot loop), so its
    // far reach ends at 4.25px in BOTH axes; the chip (half 3.8) starts at
    // 4.6px — never covered, identical geometry vertical vs horizontal.
    const off = 8.4
    const kx = st.px + (ex / l) * off * -1
    const ky = st.py + (ey / l) * off * -1
    // plain loops — .some() allocated two closures per station per frame
    let pending = false
    for (let i = 0; i < engine.pendingEntries.length; i++) {
      if (engine.pendingEntries[i].station === st.idx) {
        pending = true
        break
      }
    }
    let arrived = false
    for (let i = 0; i < engine.recentArrivals.length; i++) {
      if (engine.recentArrivals[i].station === st.idx) {
        arrived = true
        break
      }
    }
    // EVERY station gets its OWN chip colour — a DEEP tone of the same hue
    // family as its letters (hue = idx*47): stations visibly differ from
    // each other (no more one accent for all), and the pale letter (80% L,
    // the exact colour of the matching robot's destination letter) sits on
    // a dark 24% background of its own hue = strong contrast.
    const hue = stationHue(st.idx)
    let fill: string
    if (pending) {
      const ph = Math.sin(engine.time * 9)
      fill = ph > 0 ? 'rgb(255, 72, 48)' : 'rgb(150, 26, 18)' // hard blink
    } else if (arrived) {
      // the pulse quantised to 11 cached shades — no rgb() string per frame
      const g = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(engine.time * 7))
      let q = Math.round(g * 10)
      if (q < 0) q = 0
      else if (q > 10) q = 10
      fill = CHIP_GREEN[q]
    } else {
      fill = chipIdle(hue)
    }
    ctx.fillStyle = fill
    roundRect(ctx, kx - 3.8, ky - 3.8, 7.6, 7.6, 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(10,6,3,0.75)'
    ctx.lineWidth = 1
    ctx.stroke()
    // the letter ON the chip — always upright, always visible; its colour
    // matches the destination letter of every robot heading here (same
    // hue family as the chip, pale on deep = strong contrast)
    ctx.fillStyle = chipLetter(hue)
    if (pending) ctx.globalAlpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(engine.time * 9))
    ctx.fillText(st.letter, kx, ky + 0.3)
    if (pending) ctx.globalAlpha = 1
  }

  // junctions = CANONICAL TILES from the Y-ATLAS (the REVOLVE generator
  // model: one tile per (orientation, open-pair), connections run from the
  // tile CENTRE to the edge midpoints, joint mitered at the centre with
  // INTERIOR normals). The tile interior owns the junction; static rails
  // stop at the boundary. A committed robot renders its frozen pair.
  fallbackN = 0
  committedAt.clear()
  for (const q of engine.robots) {
    if (!q.dead && q.committed && !committedAt.has(q.to)) committedAt.set(q.to, q)
  }
  // junctions: the arm geometry NEVER changes per junction, so the arm keys
  // and the Y class are computed once and cached (the old code mapped/sorted/
  // joined arrays and built a Set PER JUNCTION PER FRAME — GC fodder). The
  // active pair rides in two plain indices; fallback entries reuse pooled
  // objects.
  for (const j of level.junctions) {
    const v = j.vertex
    const pairing = j.pairings[j.state]
    let a0 = pairing[0]
    let a1 = pairing[1]
    const trav = committedAt.get(j.vertex) ?? null
    const fex = trav?.forcedExit
    if (trav && fex) {
      const inIdx = v.edges.indexOf(trav.edge)
      const outIdx = v.edges.indexOf(fex)
      if (inIdx >= 0 && outIdx >= 0) {
        a0 = inIdx
        a1 = outIdx
      }
    }
    let geo = JGEO.get(j)
    if (geo === undefined) {
      const arms = v.edges.map((e) => {
        const o = e.a === v ? e.b : e.a
        return nrmKey(o.px - v.px, o.py - v.py)
      })
      const cls0: number | undefined = Y_CLASS[[...arms].sort().join('')]
      const distinct = arms.length === 3 && arms[0] !== arms[1] && arms[0] !== arms[2] && arms[1] !== arms[2]
      geo = { arms, cls: cls0, distinct }
      JGEO.set(j, geo)
    }
    const cls = geo!.cls
    if (cls === undefined || !geo!.distinct) {
      pushFallback(j, a0, a1)
      continue
    }
    // closed arm = the present arm NOT in the active pair (plain scan)
    let closedArm: string | undefined
    for (let i = 0; i < 3; i++) {
      if (i !== a0 && i !== a1) {
        closedArm = geo.arms[i]
        break
      }
    }
    if (closedArm === undefined) {
      pushFallback(j, a0, a1)
      continue
    }
    // Y_INDEX is keyed by the closed arm's POSITION within the class string
    // (tiles were baked with closed = arms[k]); a letter key here used to
    // yield undefined -> drawImage(NaN) -> the tile silently never drew.
    const clsArr = Y_CLASSES[cls]
    const closedIdx = clsArr.indexOf(closedArm)
    const idx = closedIdx < 0 ? undefined : Y_INDEX[clsArr + closedIdx]
    if (idx === undefined) {
      pushFallback(j, a0, a1)
      continue
    }
    if (fileReady(ASSETS.yatlas)) Y_ATLAS = ASSETS.yatlas
    else if (!Y_ATLAS) Y_ATLAS = buildYAtlas()
    const sdY = scale * dpr
    const jx0 = Math.round((v.px - 12) * sdY) / sdY
    const jy0 = Math.round((v.py - 12) * sdY) / sdY
    const jx1 = Math.round((v.px + 12) * sdY) / sdY
    const jy1 = Math.round((v.py + 12) * sdY) / sdY
    ctx.drawImage(Y_ATLAS, idx * 24 * TILE_K, 0, 24 * TILE_K, 24 * TILE_K, jx0, jy0, jx1 - jx0, jy1 - jy0)
  }
  // non-canonical junctions (should be none on the 108 boards): inline Y
  for (let fi = 0; fi < fallbackN; fi++) {
    const { j, pair } = FALLBACK_POOL[fi]
    const v = j.vertex
    const ea = v.edges[pair[0]]
    const eb = v.edges[pair[1]]
    if (!ea || !eb) continue
    const fa = ea.a === v ? ea.b : ea.a
    const fb = eb.a === v ? eb.b : eb.a
    const outU = (q: typeof fa): Pt => {
      const dx = q.px - v.px
      const dy = q.py - v.py
      const l = Math.hypot(dx, dy) || 1
      return { x: dx / l, y: dy / l }
    }
    const fc = v.edges.find((_, i) => i !== pair[0] && i !== pair[1])
    drawYMerged(ctx, v.px, v.py, outU(fa), outU(fb), fc ? outU(fc.a === v ? fc.b : fc.a) : undefined)
  }

  // robots (interpolated positions)
  for (const r of engine.robots) {
    if (r.dead) continue
    // interpolate from previous tick position — ALONG THE TRACK, ZERO
    // ALLOCATIONS: scalars from the engine (rpX/rpY, up to 2 bend
    // vertices); the old straight lerp cut the corner chord and teleported
    // the sprite across the switch hub on long frames (GC hitches)
    const ax = r.rpX
    const ay = r.rpY
    const bx = r.from.px + (r.to.px - r.from.px) * r.t
    const by = r.from.py + (r.to.py - r.from.py) * r.t
    let x: number
    let y: number
    let hdx: number
    let hdy: number // heading of the segment the sprite is on
    if (r.bendN === 0) {
      x = ax + (bx - ax) * alpha
      y = ay + (by - ay) * alpha
      hdx = bx - ax
      hdy = by - ay
    } else {
      // segments: a->b1, b1->(b2|cur); walk by arc length with scalars
      const c1x = r.b1x
      const c1y = r.b1y
      const l1 = Math.hypot(c1x - ax, c1y - ay)
      const e2x = r.bendN === 2 ? r.b2x : bx
      const e2y = r.bendN === 2 ? r.b2y : by
      const l2 = Math.hypot(e2x - c1x, e2y - c1y)
      let l3 = 0
      if (r.bendN === 2) l3 = Math.hypot(bx - r.b2x, by - r.b2y)
      let d = alpha * (l1 + l2 + l3)
      let pxs = ax
      let pys = ay
      let qxs = c1x
      let qys = c1y
      let seg = l1
      if (d > seg) {
        d -= seg
        pxs = c1x
        pys = c1y
        qxs = e2x
        qys = e2y
        seg = l2
        if (d > seg) {
          d -= seg
          pxs = e2x
          pys = e2y
          qxs = bx
          qys = by
          seg = l3
        }
      }
      const f = seg > 0 ? Math.min(1, d / seg) : 1
      x = pxs + (qxs - pxs) * f
      y = pys + (qys - pys) * f
      hdx = qxs - pxs
      hdy = qys - pys
    }
    const len = Math.hypot(hdx, hdy) || 1
    const dx = hdx
    const dy = hdy
    // parked AT a station: the sprite holds 4px toward the ENTRANCE (short
    // of the platform, uniform for every orientation). The pull is a
    // CONTINUOUS ramp over the first 4px of travel — sprite position =
    // travel + pull = exactly 4px while parked AND while departing, so the
    // departure starts from the parked spot with no 4px snap-back (the old
    // binary pull vanished on the first moving frame and the rover visibly
    // reversed before moving off).
    for (const q of axes) {
      const d = (x - q.x) * q.ux + (y - q.y) * q.uy // signed distance along the entrance axis
      // PERPENDICULAR GATE: the projection alone also matches robots on ANY
      // other track that merely passes over the station axis window (e.g. a
      // parallel row) — each of them got yanked 4px sideways every time they
      // crossed that window (the constant stutter, render-space only: no sim
      // detector could see it). Only robots actually ON the entrance axis
      // (perp < 2px) may be pulled.
      const perp = Math.abs((x - q.x) * -q.uy + (y - q.y) * q.ux)
      if (d > -2 && d < 4.2 && perp < 2) {
        const pull = 4 * Math.max(0, 1 - Math.max(d, 0) / 4)
        x += q.ux * pull
        y += q.uy * pull
        break
      }
    }
    drawRobot(ctx, r, x, y, dx / len, dy / len, alpha, engine.time)
  }

  // sparks — NO per-frame strings: base fillStyle baked at spawn, the
  // fade goes through globalAlpha (template hsla() per spark per frame
  // was GC fodder)
  for (const s of engine.sparks) {
    const a = Math.max(0, s.life / s.maxLife)
    ctx.fillStyle = s.style
    ctx.globalAlpha = a
    ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size)
    ctx.globalAlpha = 1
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

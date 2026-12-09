/** COLOUR PALETTE + station identity hues (split from render.ts verbatim). */
import type { LevelGraph } from '../level'

export const stationHue = (idx: number) => Math.round((idx * 137.508) % 360)

// per-frame chip paints are CACHED (the hues are a fixed set) — the old code
// built hsl()/rgb() strings for every station on every frame
export const chipIdleCache = new Map<number, string>()
export const chipLetterCache = new Map<number, string>()
export const chipIdle = (hue: number) => {
  let v = chipIdleCache.get(hue)
  if (!v) {
    v = `hsl(${hue}, 65%, 24%)`
    chipIdleCache.set(hue, v)
  }
  return v
}
export const CHIP_GREEN = Array.from({ length: 11 }, (_, q) => {
  const g = q / 10
  return `rgb(${Math.round(38 + 50 * g)}, ${Math.round(160 + 60 * g)}, ${Math.round(66 + 44 * g)})`
})

export const chipLetter = (hue: number) => {
  let v = chipLetterCache.get(hue)
  if (!v) {
    v = `hsl(${hue}, 95%, 80%)`
    chipLetterCache.set(hue, v)
  }
  return v
}
// per-level STATIC station entrance axes (px, py + unit vector AWAY from the
// entrance): the parked-robot pull needs them for every robot every frame —

export interface ViewTheme {
  rail: string
}

export const SLEEPER_COLOR = '#86515a' // lighter burgundy-brown wooden sleepers

// MARS: transport routes of delivery rovers on the red planet.
// Single light source — the sun — fixed at NORTH-WEST; every highlight and
// shadow in every texture is consistent with it.
export const THEME: ViewTheme = {
  rail: '#414348', // dark steel, clearly contrasted against the E track bed
}

/** sun direction (NW) — all shading derives from this */
const SUN = { x: -0.66, y: -0.75 }

// ---- PER-GAME GROUND SETS (C64 shipped a different tile sheet per game) ----
// Anchors sampled from the user's Mars reference photo: mid rust h10 s50 v52,
// chocolate h23 s54, pale ochre h22 s40, dusty mauve h16 s32 v73, bright dune
// h25 s33 v73. Game A keeps the shipped look; B..L shift hue/saturation

export interface GroundPalette {
  bg: string
}
export const GAME_SETS: Record<string, { h: number; s: number; acc: string }> = {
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


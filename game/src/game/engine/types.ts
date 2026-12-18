/** Engine DATA TYPES + per-level parameters — split out of engine.ts so the
 *  simulation class stays under the 500-code-line listing limit (pure moves:
 *  every interface and function here is copied verbatim from the original). */
import { levelMeta, type Edge, type Vertex } from '../level'
import type { C64ScoreResult } from './c64Score'
import type { C64WarningMemory } from './c64Warnings'

export const TICK_RATE = 60 // fixed logic step (Hz) — matches original C64 frame cadence
export const TICK_MS = 1000 / TICK_RATE

export type Phase = 'ready' | 'running' | 'paused' | 'resolving' | 'levelclear' | 'gameover'

export interface Robot {
  id: number
  edge: Edge
  from: Vertex
  to: Vertex
  t: number // progress along edge 0..1
  speed: number // cells (vertex-to-vertex units) per second
  dest: number // station idx destination
  destLetter: string
  c64PaletteIndex?: number // $6B93 spawn-color sequence for authentic C64 sprites
  /** VIC register coordinates last written by the source IRQ (C64 raster units). */
  c64SpriteX?: number
  c64SpriteY?: number
  /** Last source `$70` bitmap and VIC position projected by the sprite-builder IRQ. */
  c64SpriteFrame?: number
  /** `$750E` source RAM writes become VIC-visible in the following PAL IRQ. */
  c64SpritePendingX?: number
  c64SpritePendingY?: number
  c64SpritePendingFrame?: number
  c64SpritePendingBodyVisible?: boolean
  c64SpritePendingAtFrame?: number
  /** $6AE5 starts at blank frame $34; $7283 positions it on the next PAL IRQ. */
  c64SpritePositioned?: boolean
  c64SpritePositionedAtFrame?: number
  /** Source $750E selects body data; the next sprite-builder IRQ exposes it. */
  c64BodyVisible?: boolean
  c64BodyVisibleAtTick?: number
  /** Source `$6AE5` writes the goal glyph at birth; `$754D` clears it later when `$3E=0`. */
  c64DestinationGlyphTicks?: number
  home: number // station idx where spawned
  state: 'run' | 'blocked' | 'reversing'
  waitT: number
  hasDeparted?: boolean // has actually moved since appearing at the station
  dead: boolean
  wobble: number // animation phase
  angle?: number // displayed heading (radians) — lerped for smooth turns
  backingUp?: boolean // HD presentation: keep facing opposite travel until the destination is reached
  backingUpArrivalAngle?: number // facing captured at a wrong station, for the stale arrival interpolation frame
  committed?: boolean // already inside the switch tile: its state was read at the boundary
  forcedExit?: Edge // exit branch chosen at the commit boundary — mid-tile toggles cannot reroute
  previousVertex?: Vertex // previous edge, for the outgoing half of a curved tile
  // baked paint strings (the identity hue never changes per robot): the
  // renderer must not build hsl() strings every frame
  paintDome: string
  paintBorder: string
  paintLetter: string
  routeMap?: Map<Vertex, number> // BFS distances from this robot's destination station (cached)
  holdT?: number // simulated seconds standing at the station before departing
  justSpawned: boolean
  // render state, ALL SCALARS (the old per-tick objects/arrays fed the GC
  // and hitched the frame rate): previous tick position + up to 2 crossed
  // vertices, so the renderer can walk the track polyline without
  // allocating anything
  rpX: number
  rpY: number
  bendN: number
  b1x: number
  b1y: number
  b2x: number
  b2y: number
}


export interface C64CrashSprite {
  x: number
  y: number
  previousX: number
  previousY: number
  frame: number
  direction: number
  ticksRemaining: number
  paletteIndex: number
}

export interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  hue: number
  size: number
  style: string // precomputed fillStyle — the renderer must not build strings per frame
}

export interface FloatText {
  x: number
  y: number
  text: string
  life: number
  color: string
}


export interface LevelParams {
  orders: number // deliveries required
  time: number // countdown cycles
  traffic: number // spawn interval base (seconds)
  maxRobots: number
  speed: number // robot speed cells/s
  /** C64 UNFALL-ZAEHLER (w3): tolerated collisions; each crash -1, at 0 the game ends */
  crashes: number
  tick: number // C64 divider / 100; original PAL logic tick is divider / 50 seconds
  destInfo: boolean // editor ZIEL-ANZEIGE / C64 level flag $3E; custom boards default to true
}

export function paramsForLevel(levelIdx1: number): LevelParams {
  // per-level parameters from the level data (12 games x 9 levels)
  const meta = levelMeta(levelIdx1)
  return { orders: meta.orders, time: meta.time, traffic: meta.traffic, maxRobots: meta.maxRobots, speed: meta.speed, crashes: (meta as { crashes?: number }).crashes ?? 6, tick: (meta as { tick?: number }).tick ?? 0, destInfo: meta.destInfo ?? true }
}


/** A station blink announces an incoming train before it materialises,
 *  waits on the station, then departs. Durations use simulation seconds. */
export interface PendingEntry {
  station: number
  remaining: number
  total: number
}

export interface EngineOptions {
  /** Presentation mode; HD-only robot movement/animation fixes stay out of C64 mode. */
  graphicsMode?: 'hd' | 'c64'
  /** Warning phase/last station persist between in-session source levels. */
  trafficWarningMemory?: C64WarningMemory
  /** Independent entropy for the source-derived station scheduler. */
  trafficRandom?: () => number
  /** Test/oracle only: explicit values from the two original VIC reads. */
  trafficRaster?: { low: number; control: number }
  /** Test/oracle control: true preserves raw source opening counters; default caps idle startup delay. */
  trafficBootstrapRaw?: boolean
  /** Original byte-coordinate collision window for C64 campaign boards. */
  c64CollisionGeometry?: boolean
  /** Test/oracle only: supply subsequent original $71F1 outputs. */
  trafficRandomByte?: () => number
  /** Number of original $6AE5 materializations already made in this C64 session. */
  sourceSpawnCount?: number
  /** Called after each source materialization, to carry the $6B93 ring across levels. */
  onSourceSpawn?: (count: number) => void
  /** TRAINER: freeze the countdown timer */
  infiniteTime?: boolean
  /** Whether robot collisions cause crashes (defaults to true). */
  collisionsEnabled?: boolean
  /** Practice outside the campaign frontier: no campaign scoring. */
  scoring?: boolean
  /** PROF ONLY: no queueing, no junction blocking, no crashes — the
    * pure-timing ceiling used by the campaign feasibility sweep. */
  ghost?: boolean
}

export interface EngineEvents {
  onResultPending?(result: 'levelclear' | 'gameover'): void
  onDeliver(points: number, extra: boolean): void
  onCrash(penalty: number): void
  onLevelClear(summary: C64ScoreResult): void
  onGameOver(score: number): void
  onTick(): void
}

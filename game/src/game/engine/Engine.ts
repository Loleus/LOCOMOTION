/** Engine — the fixed 60Hz simulation (verbatim class; types and the pure
 *  collision/routing helpers live in sibling modules of this directory). */
import { buildLevel, CELL, levelMeta, type Edge, type LevelGraph, type Vertex } from '../level'
import { stationHue } from '../render'
import { c64TrainFrameForCurve, c64TrainFrameForHeading } from '../render/c64Train'
import { music } from '../audio'
import { contactPass, approachPass, curveContactPass, adjacentRearEndPass, c64CollisionPass } from './collisions'
import { takesCurveAt, robotCurvePosition } from '../render/robotPath'
import { bfsDistances, chooseCrossingExit, junctionAtTile } from './routing'
import { c64SmoothTravelDistance } from './c64CurvePace'
import { calculateC64Score } from './c64Score'
import { C64Traffic } from './c64Traffic'
import { sourceBootstrapCounters } from './c64TrafficBootstrap'
import { C64Random } from './c64Random'
import { sourceRandomSnapshotByte } from './c64RandomSnapshot'
import { sourceTrafficMemoryByte } from './c64RandomMemory'
import { createC64CrashSprite, setC64CrashDirections, tickC64CrashSprite, type C64CrashPair } from './c64CrashAnimation'
import { accelerateOpening } from './c64Opening'
import { TICK_RATE, TICK_MS, paramsForLevel, type Phase, type Robot, type Spark, type FloatText, type C64CrashSprite, type LevelParams, type PendingEntry, type EngineOptions, type EngineEvents } from './types'

/** Give the last gameplay effects a brief moment before showing the result. */
const RESULT_DELAY = 1.2
// Station warning and hold are measured in simulation seconds.
/** $6AB3 sets 100; $6BA0 immediately decrements to 99 on that tick.
 * On subsequent PAL frames $6BAF materialises when the value reaches 1,
 * before the next logic tick: 98 divider periods plus one video frame. */
export function c64WarningSeconds(tick: number): number {
  const divider = tick > 0 ? Math.round(tick * 100) : 2
  return (98 * divider + 1) / 50
}
/** A1 reference; other levels use their own divider. */
export const STATION_WARNING_SECONDS = c64WarningSeconds(0.02)
/** $FD consumes 80 original logic ticks before the first movement tick.
 * The web engine remains continuous; this scales the pause by the level's
 * PAL logic divider without copying C64 sprite coordinates or animation. */
export const C64_STATION_HOLD_TICKS = 80
export function c64StationHoldSeconds(tick: number): number {
  const divider = tick > 0 ? Math.round(tick * 100) : 2
  return C64_STATION_HOLD_TICKS * divider / 50
}
/** A1 reference (divider 2); use c64StationHoldSeconds for other levels. */
export const STATION_HOLD_SECONDS = c64StationHoldSeconds(0.02)

/** Original C64 track cell is 24 pixels; unrelated to the web canvas CELL.
 * Coordinates must be converted through tile units, not display pixels. */
export const C64_TILE_PIXELS = 24
/** Approximate the C64 straight-track pace: 1 pixel per PAL logic tick.
 * Movement paths at junctions are not yet emulated. */
export function c64StraightSpeed(tick: number): number {
  const divider = tick > 0 ? Math.round(tick * 100) : 2
  return 50 / divider / C64_TILE_PIXELS
}

/** Original turbo bypasses the level logic divider (one logic tick per PAL frame).
 * Scaling the smooth simulation by that divider approximates its pace; it does
 * not reproduce the original independent video-frame/IRQ timing.
 *
 * The divider is $6C17, an integer from the table $6C11; `tick` is that
 * value divided by 100.  A divider of 0 is not in the campaign (the levels
 * use 2..5), but if one ever appeared the level would already run one tick
 * per frame, so the multiplier must be 1 -- not 2. */
export function c64TurboMultiplier(tick: number): number {
  const divider = Math.round(tick * 100)
  return divider >= 1 ? divider : 1
}

export class Engine {
  level: LevelGraph
  levelIdx1: number // 1-based
  private readonly sourceStationTiles: number[]
  params: LevelParams
  phase: Phase = 'ready'
  /** Effective simulation speed; the interface activates turbo while held. */
  speedMultiplier: number = 1
  private pendingResult: 'levelclear' | 'gameover' | null = null
  /** Final delivery awaits the next original-order logic boundary. */
  private completionPending = false
  private resolveTimer = 0
  private pausedFrom: Phase = 'ready'
  robots: Robot[] = []
  /** Source $70CF/$7053 sprite animation; consumed only by the C64 renderer. */
  c64CrashSprites: C64CrashSprite[] = []
  private pendingC64CrashPairs: C64CrashPair[] = []
  sparks: Spark[] = []
  floats: FloatText[] = []
  score = 0
  /** C64 clock accumulator ($56), reset to 49 whenever a unit is consumed. */
  private clockCounter = 49
  private clockTickElapsed = 0
  private videoFrameElapsed = 0
  /** Deliveries between logic ticks release their traffic slot only after
   * the next $6AB3 attempt (which precedes C64 movement/delivery). */
  private trafficDeferredDeliveries = 0
  /** Counted deliveries not yet visible to the source-order scheduler. */
  private trafficDeferredCountedDeliveries = 0
  private trafficDrawingBeforeMotion = false
  /** Avoid polling the audio facade on every fixed-step when train occupancy is unchanged. */
  private lastTrainSoundCount = -1
  /** Cached decimal HUD digits produced before motion on each PAL frame. */
  private trafficDisplayedOrders = 0
  private trafficDisplayedCrashes = 0
  /** Source-derived campaign scheduler; editor boards retain their own. */
  readonly traffic: C64Traffic | null
  /** Tool/debug opt-out for manual scheduler tests. */
  sourceTrafficEnabled = true
  /** $21–$23: decimal turbo units awarded on clock underflow, modulo 1000. */
  turboCount = 0
  delivered = 0
  crashes = 0
  /** C64 UNFALL-ZAEHLER: tolerated collisions LEFT this level (HUD KOLIZJE) */
  crashesLeft = 6
  /** C64 reserves each crashing robot slot for 32 logic ticks. The HD
   * sparks remain a presentation effect; only the lifecycle is modelled. */
  private crashingSlots: { ticksLeft: number }[] = []
  /** what ended the run: 'time' (countdown) or 'crashes' (UNFALL-ZAEHLER hit 0) */
  overCause: 'time' | 'crashes' = 'time'
  timeLeft: number
  /** global spawn clock — the C64 had ONE spawner ($6AB3), not one per station */
  spawnTimer = 0
  /** round-robin station pointer ($6C22, advanced by $71E0) */
  spawnStation = 0
  /** stations announcing an incoming train (blinking) */
  pendingEntries: PendingEntry[] = []
  /** stations where a robot COMPLETED a delivery moments ago — the station
   *  chip pulses green while a trail entry is fresh (2.4 s) */
  recentArrivals: { station: number; t: number }[] = []
  nextId = 1
  acc = 0
  time = 0 // total simulated seconds
  junctionFlash = new Map<number, number>()
  /** recent pass-throughs per vertex — junction pass-through conflicts (b) */
  // packed (id, timeMs) as ONE number — crossing records allocate nothing
  private vertexPass = new Map<Vertex, number>()
  private stationCooldown: number[] = []
  private trafficNextRandom: (() => number) | null = null
  private pendingCollisionRandomDraws = 0
  /** $6AE5 materializations in this C64 session; $6B93-$6B9F do not reset per level. */
  private sourceSpawnCount: number
  private readonly onSourceSpawn?: (count: number) => void
  private sourceLogicTickCount = 0
  /** PAL IRQ frames since this Engine began, used for the $6AE5->$7283 handoff. */
  private sourceVideoFrameCount = 0
  /** Source births occur after the movement path on their PAL frame. */
  private sourceBodyVisibleAtTick = 1
  /** Shorten empty scheduler-only startup waits; source-oracle runs opt out. */
  private readonly trafficCompressIdle: boolean
  /** Use the original byte-coordinate collision window on campaign boards. */
  private readonly c64CollisionGeometry: boolean
  private events: EngineEvents
  private rnd: () => number
  infiniteTime: boolean
  collisionsEnabled: boolean
  private ghost: boolean
  private readonly hdPresentation: boolean
  /** false = practice: score stays 0 and campaign progress is unchanged. */
  scoring = true
  /** SFX master switch (App mirrors the EFEKTY setting here): the ENGINE owns
   *  all game sounds so they can never double with UI-layer handlers.
   *  DEFAULT OFF — nothing may ever turn sound on by itself (App mirrors the
   *  saved setting before any gameplay). */
  sfxEnabled = false

  constructor(levelIdx1: number, startScore: number, events: EngineEvents, rnd: () => number = Math.random, opts: EngineOptions = {}) {
    this.levelIdx1 = levelIdx1
    this.sourceSpawnCount = Math.max(0, Math.floor(opts.sourceSpawnCount ?? 0))
    this.onSourceSpawn = opts.onSourceSpawn
    this.level = buildLevel(levelIdx1 - 1)
    // C64 DATA is mapped into an 8×13 grid; HD station coordinates are in
    // board-cell units. This preserves the original station lookup tables.
    this.sourceStationTiles = this.level.stations.map(st => Math.floor(st.py / CELL) * 13 + Math.floor(st.px / CELL))
    // boards are cached/shared across levels — reset junction states for a fresh run
    for (const j of this.level.junctions) j.state = 0
    this.params = paramsForLevel(levelIdx1)
    this.crashesLeft = this.params.crashes
    this.trafficDisplayedOrders = this.params.orders
    this.trafficDisplayedCrashes = this.params.crashes
    this.score = startScore
    this.timeLeft = this.params.time
    this.events = events
    this.rnd = rnd
    this.trafficCompressIdle = opts.trafficBootstrapRaw !== true
    this.c64CollisionGeometry = opts.c64CollisionGeometry === true && /^[A-L][1-3]$/.test(this.level.name)
    const interval = levelMeta(levelIdx1).spawnInterval
    // Entropy selects an original startup tuple. The playable game skips only
    // scheduler attempts that cannot spawn or consume RNG, so the first warning
    // is not delayed by a long empty-board counter; source-oracle tests can opt
    // into the unmodified source counters.
    const entropy = opts.trafficRandom ?? Math.random
    const randomByte = () => Math.min(255, Math.max(0, Math.floor(entropy() * 256)))
    const stationCount = this.level.stations.length
    if (interval !== undefined && stationCount > 0) {
      const divider = this.params.tick > 0 ? Math.round(this.params.tick * 100) : 2
      // The original reads $D012 and $D011 separately while the display is
      // blank. We cannot know VIC phase in a browser: sample a PAL line as a
      // bounded entropy surrogate, not a claim about hardware distribution or
      // boundary-crossing reads. Tests can supply the two actual read bytes.
      const line = opts.trafficRaster ? 0 : Math.min(311, Math.max(0, Math.floor(entropy() * 312)))
      const seed = opts.trafficRaster ? opts.trafficRaster.low & 255 : line & 255
      // $8591 zeroes $D011 (and $8626) before every $6800 call, and nothing
      // writes $D011 before the $6809 read, so the original control byte
      // ($5B) is always 0 — the ninth raster bit never reaches $71F1.
      const control = opts.trafficRaster ? opts.trafficRaster.control & 255 : 0
      const originalCounters = sourceBootstrapCounters(stationCount, seed, control)
      const opening = opts.trafficBootstrapRaw === true
        ? { counters: originalCounters, destination: 0 }
        : accelerateOpening(originalCounters, interval, divider)
      // $6A76 has consumed one draw per station. Read the scheduler's known
      // mutable fields live; other bytes remain an approximate snapshot or
      // browser entropy, not a complete model of C64 memory.
      const rng = new C64Random((0x6800 + seed + stationCount) & 0xffff,
        (seed + stationCount) & 255, (control + stationCount) & 255,
        address => this.readC64RandomMemory(address, divider, randomByte))
      this.trafficNextRandom = opts.trafficRandomByte ?? (() => rng.next())
      this.traffic = new C64Traffic(interval, stationCount, this.params.maxRobots,
        this.trafficNextRandom, opening.counters, opts.trafficWarningMemory)
      this.traffic.spawner.destination = opening.destination
    } else this.traffic = null
    this.infiniteTime = !!opts.infiniteTime
    this.collisionsEnabled = opts.collisionsEnabled !== false
    this.ghost = !!opts.ghost
    this.hdPresentation = opts.graphicsMode !== 'c64'
    this.scoring = opts.scoring !== false
    this.stationCooldown = this.level.stations.map((_, i) => 1.5 + i * 0.7)
    // board starts EMPTY (C64 $6C24=0); first announcement after ~2 s
    this.spawnTimer = 2
  }

  private readC64RandomMemory(address: number, divider: number, fallback: () => number): number {
    if (!this.traffic) return sourceRandomSnapshotByte(address, fallback)
    return sourceTrafficMemoryByte(address, this.traffic, divider, () => sourceRandomSnapshotByte(address, fallback), {
      remainingOrders: this.params.orders - this.delivered + (this.trafficDrawingBeforeMotion ? this.trafficDeferredCountedDeliveries : 0),
      crashesLeft: this.crashesLeft,
      timeLeft: this.timeLeft,
      // $70CF draws before subtracting the two colliding slots from $6C25.
      // HD collisions can happen between PAL boundaries, so restore all
      // pending pairs until each queued draw has actually been consumed.
      activeTrains: this.liveCount() + this.pendingCollisionRandomDraws * 2
        + (this.trafficDrawingBeforeMotion ? this.trafficDeferredDeliveries : 0),
      displayedOrders: this.trafficDisplayedOrders,
      displayedCrashes: this.trafficDisplayedCrashes,
      stationTiles: this.sourceStationTiles,
      spawnCount: this.sourceSpawnCount,
    })
  }

  /** Session-wide source materialization count, used to continue the original color ring. */
  get sourceMaterializationCount(): number {
    return this.sourceSpawnCount
  }

  setTrainers(infiniteTime: boolean, collisionsEnabled: boolean) {
    if (this.collisionsEnabled !== collisionsEnabled) this.vertexPass.clear()
    this.infiniteTime = infiniteTime
    this.collisionsEnabled = collisionsEnabled
  }

  restart() {
    this.pendingResult = null
    this.pausedFrom = 'running'
    this.phase = 'running'
    this.syncTrainSound()
  }

  setPhase(p: Phase) {
    if (p === this.phase) return
    if (p === 'paused') {
      this.pausedFrom = this.phase
    } else if (this.phase === 'paused' && p === 'running') {
      p = this.pausedFrom === 'resolving' ? 'resolving' : 'running'
    }
    this.phase = p
    this.syncTrainSound()
  }

  private syncTrainSound() {
    const activeReservationCount = this.phase !== 'running' ? 0
      : this.traffic && this.sourceTrafficEnabled
        // $6C24 reserves a slot when the station warning starts flashing; it
        // remains occupied through movement and the source crash cleanup.
        ? this.traffic.spawner.reserved
        : this.liveCount()
    if (activeReservationCount === this.lastTrainSoundCount) return
    this.lastTrainSoundCount = activeReservationCount
    music.setTrainCount(activeReservationCount)
  }

  /** Toggle only the switch in the selected tile. */
  toggleAt(px: number, py: number): boolean {
    const best = junctionAtTile(this.level, px, py)
    if (best < 0) return false
    this.toggleJunction(best)
    return true
  }

  toggleJunction(idx: number) {
    const j = this.level.junctions[idx]
    if (!j) return
    // Toggle between the two C64 switch settings.
    j.state = (j.state + 1) % j.pairings.length
    this.junctionFlash.set(idx, 0.35)
    this.sfx(() => music.toggleJunction())
    // unblock robots waiting here
    for (const r of this.robots) {
      if (r.state === 'blocked' && r.to === j.vertex) {
        // re-evaluate next frame
        r.state = 'run'
        r.waitT = 0
      }
    }
  }

  /** announce an incoming train: pick the next usable station (RR) and let it blink */
  private queueStationEntry() {
    const n = this.level.stations.length
    if (n === 0) return
    for (let attempt = 0; attempt < n; attempt++) {
      this.spawnStation = (this.spawnStation + 1) % n
      const st = this.level.stations[this.spawnStation]
      if (st.vertex.deg > 0) {
        // Brief warning before materialisation, in simulation seconds.
        const total = c64WarningSeconds(this.params.tick)
        this.pendingEntries.push({ station: this.spawnStation, remaining: total, total })
        return
      }
    }
  }

  spawnRobot() {
    // direct spawn (kept for tools/debug): round-robin, immediate
    const n = this.level.stations.length
    if (n === 0) return false
    for (let attempt = 0; attempt < n; attempt++) {
      this.spawnStation = (this.spawnStation + 1) % n
      if (this.spawnRobotAt(this.spawnStation)) return true
    }
    return false
  }

  private spawnRobotAt(homeIdx: number, c64Destination?: number): boolean {
    // $6AE5 reads the current global destination at materialization, which
    // may equal the departure station. Debug/custom spawn keeps its old rule.
    let dest = c64Destination ?? homeIdx
    if (c64Destination === undefined) {
      let guard = 0
      while (dest === homeIdx && guard++ < 20) dest = Math.floor(this.rnd() * this.level.stations.length)
      if (dest === homeIdx) return false
    }
    if (!this.level.stations[dest] || !this.level.stations[homeIdx]) return false
    const st = this.level.stations[homeIdx]
    const v = st.vertex
    if (v.deg === 0) return false
    // prefer an edge that leads into the network (avoid dead-end spurs when possible)
    const netEdges = v.edges.filter((e) => {
      const o = e.a === v ? e.b : e.a
      return o.deg >= 2
    })
    const pool = netEdges.length > 0 ? netEdges : v.edges
    const edge = pool[Math.floor(this.rnd() * pool.length)]
    const from = v
    const to = edge.a === v ? edge.b : edge.a
    const speed = c64StraightSpeed(this.params.tick)
    const hold = c64StationHoldSeconds(this.params.tick)
    this.robots.push({
      id: this.nextId++,
      edge,
      from,
      to,
      t: 0.02,
      // The original advances a pixel per logic tick on a straight.
      // All robots on this board have the same speed.
      speed,
      dest,
      destLetter: this.level.stations[dest].letter,
      c64PaletteIndex: this.sourceSpawnCount,
      ...(c64Destination !== undefined
        ? {
            c64SpriteX: Math.round(v.px),
            c64SpriteY: Math.round(v.py),
            c64SpriteFrame: 0x34,
            c64SpritePositioned: false,
            c64SpritePositionedAtFrame: this.sourceVideoFrameCount + 2,
            c64BodyVisible: false,
            c64BodyVisibleAtTick: this.sourceBodyVisibleAtTick,
            c64DestinationGlyphTicks: 0,
          }
        : {}),
      home: homeIdx,
      state: 'run',
      waitT: 0,
      // C64 recording: the locomotive pauses briefly before departing.
      holdT: hold,
      hasDeparted: false,
      dead: false,
      wobble: this.rnd() * Math.PI * 2,
      // Face along the chosen track from the very first rendered frame.
      // During the station hold rpX/rpY equal the interpolated position, so
      // the renderer's heading vector is zero; without this initial angle the
      // sprite would fall back to atan2(0, 0) and appear aligned to X.
      angle: Math.atan2(to.py - from.py, to.px - from.px),
      justSpawned: true,
      rpX: v.px,
      rpY: v.py,
      bendN: 0,
      b1x: 0,
      b1y: 0,
      b2x: 0,
      b2y: 0,
      paintDome: `hsl(${stationHue(dest)},90%,62%)`,
      paintBorder: `hsl(${stationHue(dest)},85%,62%)`,
      paintLetter: `hsl(${stationHue(dest)},95%,80%)`,
    })
    if (c64Destination !== undefined) {
      // $6AE5 rotates $6B93-$6B9F at every source materialization; that ring
      // is not reset when the next campaign level is initialized.
      this.sourceSpawnCount++
      this.onSourceSpawn?.(this.sourceSpawnCount)
    }
    this.sfx(() => music.spawn())
    return true
  }

  step(dt: number) {
    // Keep HD motion continuous, but never apply a C64 clock/cleanup tick
    // using events that happen *after* its time boundary inside a 60 Hz step.
    // A long debug/test step may cross several boundaries. Paused/result
    // phases do not advance the gameplay clock.
    let left = dt
    let firstSlice = true
    if (left <= 0 || this.phase !== 'running') {
      this.stepSlice(left, firstSlice)
      this.syncTrainSound()
      this.events.onTick()
      return
    }
    while (left > 1e-10) {
      if (this.phase !== 'running') {
        this.stepSlice(left, firstSlice)
        break
      }
      const hz = 50 / (this.params.tick > 0 ? Math.round(this.params.tick * 100) : 2)
      const untilTick = (1 - this.clockTickElapsed) / hz
      const untilFrame = this.traffic && this.sourceTrafficEnabled ? (1 - this.videoFrameElapsed) / 50 : Infinity
      const slice = Math.min(left, untilTick, untilFrame)
      this.stepSlice(slice, firstSlice)
      left -= slice
      firstSlice = false
    }
    this.syncTrainSound()
    this.events.onTick()
  }

  private stepSlice(dt: number, firstSlice: boolean) {
    this.time += dt
    // flashes & particles decay (size guard: the Map iterator + destructuring
    // allocate — skip the whole block on the common empty-map tick)
    if (this.junctionFlash.size > 0) {
      for (const [k, v] of this.junctionFlash) {
        const nv = v - dt
        if (nv <= 0) this.junctionFlash.delete(k)
        else this.junctionFlash.set(k, nv)
      }
    }
    {
      // in-place compaction — filter() allocated two arrays EVERY tick
      let w = 0
      for (let i = 0; i < this.sparks.length; i++) {
        const sp = this.sparks[i]
        sp.x += sp.vx * dt
        sp.y += sp.vy * dt
        sp.vy += 220 * dt
        sp.life -= dt
        if (sp.life > 0) this.sparks[w++] = sp
      }
      this.sparks.length = w
      w = 0
      for (let i = 0; i < this.floats.length; i++) {
        const f = this.floats[i]
        f.life -= dt
        if (f.life > 0) this.floats[w++] = f
      }
      this.floats.length = w
      w = 0
      for (let i = 0; i < this.recentArrivals.length; i++) {
        const a = this.recentArrivals[i]
        if (this.time - a.t < 2.4) this.recentArrivals[w++] = a
      }
      this.recentArrivals.length = w
    }

    if (this.phase === 'resolving') {
      this.resolveTimer -= dt
      if (this.resolveTimer <= 0) this.finishPendingResult()
      return
    }

    if (this.phase !== 'running') {
      return
    }

    // Original station counters can leave an empty board waiting for many
    // seconds, both at startup and between trains. In the playable port, skip
    // only scheduler attempts that cannot warn, spawn or draw RNG while there
    // are no trains/reservations/warnings. This bounds empty-board waits without
    // changing active traffic or warning cadence. Raw oracle runs opt out.
    if (this.trafficCompressIdle && this.traffic && this.sourceTrafficEnabled &&
        this.liveCount() === 0 && this.crashingSlots.length === 0 &&
        this.trafficDeferredDeliveries === 0 && this.pendingCollisionRandomDraws === 0 &&
        this.traffic.spawner.reserved === 0 && this.traffic.spawner.warnings.every(w => w === 0)) {
      const p = this.traffic.spawner
      const divider = this.params.tick > 0 ? Math.round(this.params.tick * 100) : 2
      const idle = accelerateOpening(p.counters, p.interval, divider)
      if (idle.skipped) {
        for (let i = 0; i < p.counters.length; i++) p.counters[i] = idle.counters[i]
        p.destination = (p.destination + idle.destination) % p.counters.length
      }
    }

    // Accumulate PAL logic ticks here; apply the clock after movement,
    // deliveries and collisions, as $7002 does in the original IRQ. The HD
    // engine remains continuous; the outer step splits at PAL logic boundaries.
    // Spawn scheduling and event/IRQ phases remain approximations.
    const ticksPerSecond = 50 / (this.params.tick > 0 ? Math.round(this.params.tick * 100) : 2)
    this.clockTickElapsed += dt * ticksPerSecond
    const clockTicks = Math.floor(this.clockTickElapsed + 1e-9)
    this.clockTickElapsed -= clockTicks
    // In the original IRQ, $6BAF materializes after $750E has already run.
    // The first future movement tick selects a body frame in source RAM; the
    // sprite builder projects those bytes to VIC in the following PAL IRQ.
    this.sourceBodyVisibleAtTick = this.sourceLogicTickCount + clockTicks + 1
    let videoFrames = 0
    if (this.traffic && this.sourceTrafficEnabled) {
      this.videoFrameElapsed += dt * 50
      videoFrames = Math.floor(this.videoFrameElapsed + 1e-9)
      this.videoFrameElapsed -= videoFrames
    }

    // The editor/manual fallback predates C64 traffic and allows only one
    // warning. Campaign boards use the source-derived scheduler below.
    if (!this.traffic || !this.sourceTrafficEnabled) {
      // Editor/manual fallback, not the campaign C64 scheduler.
      // allocation-free entry pipeline: single pass decrements, spawns
      // ready entries and compacts the arrays in place (filter() allocated
      // several arrays every tick; robots were re-counted with filter too)
      let w = 0
      for (let i = 0; i < this.pendingEntries.length; i++) {
        const pe = this.pendingEntries[i]
        pe.remaining -= dt
        if (pe.remaining <= 0) {
          if (this.liveCount() + this.crashingSlots.length < this.params.maxRobots) {
            const spawned = this.spawnRobotAt(pe.station)
            // A1 has a quieter opening: allow the first B-to-A trip to
            // finish, followed by a short pause before the next warning.
            // This is a timed opening, not a delivery gate: a blocked or
            // crashed train must never permanently stop the spawner.
            if (spawned && this.levelIdx1 === 1 && this.nextId === 2) {
              this.spawnTimer = 24 + this.rnd() * 2
            } else {
              this.spawnTimer = 6 + this.params.traffic * 2 + this.rnd() * 7
            }
          }
        } else {
          this.pendingEntries[w++] = pe
        }
      }
      this.pendingEntries.length = w
    }
    if (this.phase !== 'running') {
      return
    }
    if (!this.traffic || !this.sourceTrafficEnabled) {
      this.spawnTimer -= dt
      if (this.spawnTimer <= 0) {
        const used = this.liveCount() + this.crashingSlots.length + this.pendingEntries.length
        if (used < this.params.maxRobots && this.pendingEntries.length === 0) this.queueStationEntry()
      }
    }

    // $6AB3 runs before the movement/delivery/collision routines on a
    // logic tick, so a slot freed by this slice cannot be reused until the
    // next attempt. Materialization only converts one reservation to active.
    const trafficReservedBeforeMotion = this.traffic && this.sourceTrafficEnabled
      ? this.liveCount() + this.crashingSlots.length + this.trafficDeferredDeliveries
        + this.traffic.spawner.warnings.reduce((n, count) => n + (count ? 1 : 0), 0)
      : 0

    // robots — REUSED scratch list (length reset, capacity persists): the
    // per-tick filter() array was GC fodder
    const live = this.liveList
    live.length = 0
    for (const r of this.robots) if (!r.dead) live.push(r)
    for (const r of live) {
      if (!this.hdPresentation) r.wobble += dt * 9
      // Interpolation spans the entire outer 60 Hz step, not just the last
      // PAL slice. Accumulate any bends across slices so turns remain smooth.
      if (firstSlice) {
        r.rpX = r.from.px + (r.to.px - r.from.px) * r.t
        r.rpY = r.from.py + (r.to.py - r.from.py) * r.t
        r.bendN = 0
      }

      // Hold for exactly 80 original logic periods, but preserve any part of
      // this continuous HD slice after the hold ends. Dropping it made the
      // departure depend on 50/60 Hz subdivision and materialization phase.
      let moveDt = dt
      if ((r.holdT ?? 0) > 0) {
        const held = Math.min(r.holdT!, dt)
        r.holdT = Math.max(0, r.holdT! - held)
        if (!this.hdPresentation) r.wobble += held * 3
        moveDt -= held
        if (moveDt <= 1e-10) continue
      }

      if (r.state === 'blocked') {
        r.waitT += moveDt
        continue
      }

      // Smooth turning: chase the segment heading (max ~8.6 rad/s). During
      // the retreat from a wrong station, face opposite the travel tangent so
      // the robot keeps backing up through every following segment/curve.
      {
        const travelDir = Math.atan2(r.to.py - r.from.py, r.to.px - r.from.px)
        const dir = travelDir + (r.backingUp ? Math.PI : 0)
        if (r.angle === undefined) r.angle = dir
        else {
          let d = dir - r.angle
          while (d > Math.PI) d -= 2 * Math.PI
          while (d < -Math.PI) d += 2 * Math.PI
          const maxTurn = 8.6 * moveDt
          r.angle += Math.max(-maxTurn, Math.min(maxTurn, d))
        }
      }

      const stepLen = c64SmoothTravelDistance(this.level, r, moveDt) // graph units; HD arc stays smooth
      // HD treads advance only while the robot actually moves; preserve the
      // existing C64 animation clock and freeze HD frames during every stop.
      if (this.hdPresentation && stepLen > 0) r.wobble += moveDt * 9

      // $75B6/$75CA: the original selects a route when the train reaches the
      // tile boundary. A null route leaves it at that boundary and retries;
      // once selected, the path pointer is retained until the next tile.
      if (r.to.junctionIdx >= 0 && !r.committed && !this.ghost) {
        const blen = Math.hypot(r.to.px - r.from.px, r.to.py - r.from.py) || 1
        const boundaryT = 1 - (CELL / 2) / blen
        if (r.t <= boundaryT && r.t + stepLen >= boundaryT) {
          const jj = this.level.junctions[r.to.junctionIdx]
          const entryIdx = r.to.edges.indexOf(r.edge)
          if (!jj.pairings[jj.state].includes(entryIdx)) {
            // Move only up to the entry boundary; never rewind a robot that
            // was already beyond it. Collisions remain active while stopped.
            if (r.t < boundaryT) { r.t = boundaryT; r.hasDeparted = true }
            r.state = 'blocked'
            continue
          }
          r.committed = true
          const exitIdx = jj.pairings[jj.state][0] === entryIdx ? jj.pairings[jj.state][1] : jj.pairings[jj.state][0]
          r.forcedExit = r.to.edges[exitIdx]
        }
      }

      if (stepLen > 0) r.hasDeparted = true
      r.t += stepLen
      while (r.t >= 1) {
        r.t -= 1
        this.arriveVertex(r)
        if (r.dead || (r.state as string) === 'blocked') break
        // the crossed vertex becomes a polyline bend for the renderer —
        // the sprite interpolates ALONG the track (into the vertex, out on
        // the exit branch), never across the corner chord; scalars only,
        // two crossings per tick cover any frame length
        if (r.bendN === 0) {
          r.b1x = r.from.px
          r.b1y = r.from.py
          r.bendN = 1
        } else if (r.bendN === 1) {
          r.b2x = r.from.px
          r.b2y = r.from.py
          r.bendN = 2
        }
      }
    }

    if (this.traffic && this.sourceTrafficEnabled) {
      // PAL frame comes after smooth motion up to this boundary and before
      // collision/cleanup/clock. No processor or sprite coordinates run here.
      for (let i = 0; i < videoFrames; i++) {
        // $6AE5 enables the slot and writes its blank-frame destination glyph,
        // but VIC X/Y are not projected until $7283 on the next raster IRQ.
        // Keep the newborn completely invisible for its birth frame, then
        // reveal the positioned glyph; body RAM still waits for $750E below.
        this.sourceVideoFrameCount++
        for (const robot of this.robots) {
          if (robot.c64SpritePositioned === false &&
              (robot.c64SpritePositionedAtFrame ?? Infinity) <= this.sourceVideoFrameCount) {
            robot.c64SpritePositioned = true
          }
          // Cycle trace of the original $6DC0 handler: $750E writes $70 and
          // $781D/$781E, then the active sprite bytes and $D000/$D001 are
          // projected by the following IRQ. Keep the previous VIC-visible pose
          // for this frame; commit queued source state at the next PAL frame.
          if ((robot.c64SpritePendingAtFrame ?? Infinity) <= this.sourceVideoFrameCount) {
            if (robot.c64SpritePendingX !== undefined) robot.c64SpriteX = robot.c64SpritePendingX
            if (robot.c64SpritePendingY !== undefined) robot.c64SpriteY = robot.c64SpritePendingY
            if (robot.c64SpritePendingFrame !== undefined) robot.c64SpriteFrame = robot.c64SpritePendingFrame
            if (robot.c64SpritePendingBodyVisible !== undefined) {
              robot.c64BodyVisible = robot.c64SpritePendingBodyVisible
            }
            robot.c64SpritePendingX = undefined
            robot.c64SpritePendingY = undefined
            robot.c64SpritePendingFrame = undefined
            robot.c64SpritePendingBodyVisible = undefined
            robot.c64SpritePendingAtFrame = undefined
          }
        }
        // $6D96 formats counters before $6BAF/$6AB3 and source movement.
        // Smooth HD may already have delivered in this slice; compensate
        // until the next source logic boundary processes that delivery.
        this.trafficDisplayedOrders = this.params.orders - this.delivered + this.trafficDeferredCountedDeliveries
        this.trafficDisplayedCrashes = this.crashesLeft
        this.traffic.frame((station, destination) => {
          if (this.liveCount() + this.crashingSlots.length < this.params.maxRobots && this.spawnRobotAt(station, destination)) {
            live.push(this.robots[this.robots.length - 1])
          }
        })
      }
      for (let i = 0; i < clockTicks; i++) {
        this.trafficDrawingBeforeMotion = true
        try {
          this.traffic.beginLogic(trafficReservedBeforeMotion)
        } finally {
          this.trafficDrawingBeforeMotion = false
        }
        // $7559 follows $6AB3: subsequent collision RNG draws see the
        // reservation released by each delivery, while the scheduler draw
        // above must still see the pre-delivery count.
        this.traffic.spawner.reserved = Math.max(0, this.traffic.spawner.reserved - this.trafficDeferredDeliveries)
        this.trafficDeferredDeliveries = 0
        this.trafficDeferredCountedDeliveries = 0
      }
    }

    if (!this.ghost && this.collisionsEnabled) {
      if (this.c64CollisionGeometry) {
        c64CollisionPass(live, this.level, (a, b) => this.crash(a, b))
      } else {
        contactPass(live, (a, b) => this.crash(a, b), this.level)
        adjacentRearEndPass(live, this.level, (a, b) => this.crash(a, b))
        approachPass(live, this.apprList, false, (a, b) => this.crash(a, b), this.level)
        curveContactPass(live, this.level, (a, b) => this.crash(a, b))
      }
    }

    // $70CF consumes one $71F1 byte per collision after $6AB3. A smooth
    // collision between boundaries is charged at the next logic boundary.
    if (clockTicks && this.traffic && this.sourceTrafficEnabled) {
      while (this.pendingCollisionRandomDraws > 0) {
        const randomByte = this.trafficNextRandom?.()
        const pair = this.pendingC64CrashPairs.shift()
        if (pair) setC64CrashDirections(pair, randomByte ?? Math.floor(this.rnd() * 256))
        this.pendingCollisionRandomDraws--
      }
    }

    // If the source traffic scheduler is disabled (test/practice setup), keep
    // the visual animation moving with an independent browser entropy draw.
    if (clockTicks && (!this.traffic || !this.sourceTrafficEnabled)) {
      while (this.pendingC64CrashPairs.length) {
        setC64CrashDirections(this.pendingC64CrashPairs.shift()!, Math.floor(this.rnd() * 256))
      }
    }

    // $7053 processes each crashing slot after collision detection and before
    // the clock. A collision starts two 32-tick timers; each freed slot
    // costs one crash unit. The parallel sprite port advances the real $70
    // frame counter and opposite diagonal offsets for the C64 render path.
    for (let tick = 0; tick < clockTicks; tick++) {
      let spriteWrite = 0
      for (let i = 0; i < this.c64CrashSprites.length; i++) {
        const sprite = this.c64CrashSprites[i]
        if (tickC64CrashSprite(sprite)) this.c64CrashSprites[spriteWrite++] = sprite
      }
      this.c64CrashSprites.length = spriteWrite
      let remaining = 0
      for (const slot of this.crashingSlots) {
        if (--slot.ticksLeft > 0) {
          this.crashingSlots[remaining++] = slot
        } else {
          if (this.crashesLeft > 0) this.crashesLeft--
          if (this.crashesLeft === 0 && this.pendingResult !== 'gameover') {
            this.overCause = 'crashes'
            this.beginResult('gameover')
          }
        }
      }
      this.crashingSlots.length = remaining
    }

    // $7002 subtracts occupancy *after* materialisation and movement.
    // Reaching displayed zero is not a timeout: the next clock underflow
    // while already at zero ends the game, as in the decimal 6502 counter.
    if (!this.infiniteTime) {
      const active = this.liveCount()
      for (let i = 0; i < clockTicks; i++) {
        this.clockCounter -= active
        if (this.clockCounter < 0) {
          this.clockCounter = 49
          // $7002 increments the original turbo counter on this same
          // underflow when turbo is active. The held C64 mode maps to that flag;
          // the render loop already advances more simulation ticks per second.
          if (this.speedMultiplier !== 1) this.turboCount = (this.turboCount + 1) % 1000
          if (this.timeLeft > 0) this.timeLeft--
          else {
            this.timeLeft = 0
            this.overCause = 'time'
            this.beginResult('gameover')
            break
          }
        }
      }
    }
    // $7559 signals completion during movement, but the original IRQ still
    // runs collision cleanup and the clock before the main loop sees it.
    // An exhausted crash budget or timeout on that boundary overrides success.
    if (clockTicks && this.completionPending) {
      this.completionPending = false
      if (this.phase === 'running') this.beginResult('levelclear')
    }
    if (this.traffic && this.sourceTrafficEnabled) {
      for (let i = 0; i < clockTicks; i++) {
        this.traffic.endLogic()
        this.sourceLogicTickCount++
        for (const robot of this.robots) {
          if (robot.c64DestinationGlyphTicks !== undefined && robot.c64DestinationGlyphTicks < 81) {
            robot.c64DestinationGlyphTicks++
          }
          if (!robot.dead && robot.c64SpriteX !== undefined && robot.c64SpriteY !== undefined) {
            // The source updates position/frame RAM in $750E, but the cycle
            // trace places active sprite-byte and VIC-register writes in the
            // next IRQ. Queue this source pose instead of rendering it one PAL
            // frame before the original can display it.
            const sourcePosition = robotCurvePosition(this.level, robot)
            robot.c64SpritePendingX = Math.round(sourcePosition.x)
            robot.c64SpritePendingY = Math.round(sourcePosition.y)
            robot.c64SpritePendingFrame = sourcePosition.curved
              ? c64TrainFrameForCurve(sourcePosition.incomingX, sourcePosition.incomingY,
                  sourcePosition.outgoingX, sourcePosition.outgoingY, sourcePosition.progress)
              : c64TrainFrameForHeading(sourcePosition.ux, sourcePosition.uy)
            robot.c64SpritePendingAtFrame = this.sourceVideoFrameCount + 1
          }
          if (robot.c64BodyVisible === false &&
              (robot.c64BodyVisibleAtTick ?? Infinity) <= this.sourceLogicTickCount) {
            robot.c64SpritePendingBodyVisible = true
            // Natural IRQ captures show no sprite for birth/+1, glyph only at
            // +2, and the first body bytes at +3. `$70`/logical visibility
            // becomes ready before the next sprite-builder pass copies those
            // bytes, so body visibility shares the extra birth projection frame.
            robot.c64SpritePendingAtFrame = this.sourceVideoFrameCount + 2
          }
        }
      }
      // Rendering view only: scheduling lives in the traffic model, and
      // several stations may warn concurrently.
      if (videoFrames || clockTicks) {
        let n = 0
        const total = c64WarningSeconds(this.params.tick)
        const tickSeconds = this.params.tick > 0 ? Math.round(this.params.tick * 100) / 50 : 0.04
        for (let i = 0; i < this.traffic.spawner.warnings.length; i++) {
          const count = this.traffic.spawner.warnings[i]
          if (!count) continue
          const entry = this.pendingEntries[n] ?? {station:i, remaining:0, total}
          entry.station = i; entry.remaining = count * tickSeconds; entry.total = total
          this.pendingEntries[n++] = entry
        }
        this.pendingEntries.length = n
      }
    }
    {
      let w = 0
      for (let i = 0; i < this.robots.length; i++) {
        const r = this.robots[i]
        if (!r.dead) this.robots[w++] = r
      }
      this.robots.length = w
    }
  }

  /** Fractional progress through the PAL logic interval for sprite rendering. */
  c64RenderTickFraction(alpha = 0): number {
    const divider = this.params.tick > 0 ? Math.round(this.params.tick * 100) : 2
    const ticksPerSecond = 50 / divider
    const projected = this.clockTickElapsed + Math.max(0, Math.min(1, alpha)) * (TICK_MS / 1000) * ticksPerSecond
    return projected - Math.floor(projected)
  }

  private sfx(fn: () => void) {
    if (this.sfxEnabled) fn()
  }

  private crash(a: Robot, b: Robot) {
    a.dead = true
    b.dead = true
    this.crashes++
    if (this.traffic && this.sourceTrafficEnabled) this.pendingCollisionRandomDraws++
    // Original $70CF marks both slots as crashing; $7053 frees and charges
    // each one after its 32-tick cleanup. The sparks remain HD-only.
    this.crashingSlots.push({ ticksLeft: 32 }, { ticksLeft: 32 })
    const ax = a.from.px + (a.to.px - a.from.px) * a.t
    const ay = a.from.py + (a.to.py - a.from.py) * a.t
    if (this.c64CollisionGeometry) {
      const bx = b.from.px + (b.to.px - b.from.px) * b.t
      const by = b.from.py + (b.to.py - b.from.py) * b.t
      const pair: C64CrashPair = [
        createC64CrashSprite(ax, ay, a.c64PaletteIndex ?? a.id - 1),
        createC64CrashSprite(bx, by, b.c64PaletteIndex ?? b.id - 1),
      ]
      this.c64CrashSprites.push(pair[0], pair[1])
      this.pendingC64CrashPairs.push(pair)
    }
    for (let k = 0; k < 26; k++) {
      const ang = this.rnd() * Math.PI * 2
      const spd = 60 + this.rnd() * 220
      const shue = Math.round(20 + this.rnd() * 40)
      this.sparks.push({
        x: ax,
        y: ay,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        life: 0.5 + this.rnd() * 0.7,
        maxLife: 1.2,
        hue: shue,
        size: 2 + this.rnd() * 3,
        style: `hsl(${shue},95%,60%)`,
      })
    }
    this.sfx(() => music.crash())
    this.events.onCrash(0) // C64 charges the crash budget, not an immediate score penalty

    {
      // in-place compaction — the old filter() allocated an array per crash
      let w = 0
      for (let i = 0; i < this.robots.length; i++) {
        const r = this.robots[i]
        if (!r.dead) this.robots[w++] = r
      }
      this.robots.length = w
    }
  }

  private arriveVertex(r: Robot) {
    const v = r.to
    // junction pass-through conflict: another robot crossed this vertex a
    // moment ago. A newly materialised robot has no collision immunity.
    const pass = this.vertexPass.get(v)
    const passId = pass === undefined ? -1 : Math.floor(pass / 1e7)
    if (!this.ghost && this.collisionsEnabled && !this.c64CollisionGeometry && !takesCurveAt(this.level, r, v) && pass !== undefined && passId !== r.id && this.time - (pass - passId * 1e7) / 1000 < 0.15) {
      let other: Robot | undefined
      for (const q of this.robots) {
        if (q.id === passId && !q.dead) {
          other = q
          break
        }
      }
      if (other && !robotCurvePosition(this.level, other).curved) {
        this.crash(r, other)
        return
      }
    }
    // delivery?
    if (v.stationIdx >= 0) {
      const st = this.level.stations[v.stationIdx]
      if (v.stationIdx === r.dest) {
        // delivered!
        const pts = 8 // $9B14 awards eight points per delivery at result time
        const counted = this.delivered < this.params.orders
        if (counted) this.delivered++
        this.recentArrivals.push({ station: v.stationIdx, t: this.time })
        if (this.traffic && this.sourceTrafficEnabled) {
          this.trafficDeferredDeliveries++
          if (counted) this.trafficDeferredCountedDeliveries++
        }
        r.dead = true
        if (counted) this.floats.push({ x: st.px, y: st.py - 14, text: '+' + pts, life: 1.2, color: '#7dff9a' })
        this.sfx(() => music.deliver(false))
        if (counted) this.events.onDeliver(pts, false)
        if (counted && this.delivered >= this.params.orders) {
          if (this.traffic && this.sourceTrafficEnabled) this.completionPending = true
          else this.beginResult('levelclear')
        }
        return
      }
      if (!this.hdPresentation) {
        // Preserve the original C64 engine path exactly; HD-only reverse
        // presentation and station pause must not alter its timing.
        if (r.justSpawned) r.justSpawned = false
        else {
          this.vertexPass.set(v, r.id * 1e7 + Math.round(this.time * 1000))
          const back = r.from
          r.from = v
          r.to = back
          r.committed = false
          r.forcedExit = undefined
          r.previousVertex = undefined
          return
        }
      } else {
        // Every HD robot backs away from every non-destination station. A
        // newly spawned robot has left home before it can arrive here, so
        // `justSpawned` must not exempt its first wrong station.
        r.justSpawned = false
        this.vertexPass.set(v, r.id * 1e7 + Math.round(this.time * 1000))
        r.backingUpArrivalAngle = r.angle ?? (Math.atan2(v.py - r.from.py, v.px - r.from.px) + (r.backingUp ? Math.PI : 0))
        const back = r.from
        r.from = v
        r.to = back
        r.t = 0
        r.holdT = Math.max(r.holdT ?? 0, 2 / 60)
        r.backingUp = true
        // Stop exactly at the station, then resume backward along the incoming
        // edge. The hold also freezes the HD tread frames until motion resumes.
        r.committed = false
        r.forcedExit = undefined
        r.previousVertex = undefined
        return
      }
    }
    r.justSpawned = false

    // dead end — reverse
    if (v.deg <= 1) {
      this.vertexPass.set(v, r.id * 1e7 + Math.round(this.time * 1000))
      const back = r.from
      r.from = v
      r.to = back
      r.t = 0
      r.committed = false
      r.forcedExit = undefined
      r.previousVertex = undefined
      return
    }

    let exitEdge: Edge | null = null
    const entryEdge = r.edge

    if (v.junctionIdx >= 0 && !this.ghost) {
      const j = this.level.junctions[v.junctionIdx]
      const pairing = j.pairings[j.state]
      const entryIdx = v.edges.indexOf(entryEdge)
      if (r.committed && r.forcedExit) {
        // the exit was frozen when the robot crossed the tile boundary
        exitEdge = r.forcedExit
      } else if (!r.committed && !pairing.includes(entryIdx)) {
        // safety net: closed against us and never committed — halt before
        // the closed road (the boundary read normally handles this earlier)
        // FREEZE IN PLACE: the old rewind placed the robot 22px back on the
        // edge it had just crossed — a 20px teleport. It stands ON the
        // vertex instead (this path is a rare fallback anyway).
        r.state = 'blocked'
        return
      }
      if (!exitEdge) {
        const exitIdx = pairing[0] === entryIdx ? pairing[1] : pairing[0]
        exitEdge = v.edges[exitIdx]
      }
    } else if (v.crossing || (v.junctionIdx >= 0 && this.ghost)) {
      exitEdge = chooseCrossingExit(v, r.from, entryEdge, this.routeMapFor(r))
    } else {
      exitEdge = v.edges.find((e) => e !== entryEdge) ?? null
    }

    if (!exitEdge) {
      // nowhere to go — reverse
      const back = r.from
      r.from = v
      r.to = back
      r.t = 0
      r.committed = false
      r.forcedExit = undefined
      r.previousVertex = undefined
      return
    }

    this.vertexPass.set(v, r.id * 1e7 + Math.round(this.time * 1000))
    r.previousVertex = r.from
    r.from = v
    r.to = exitEdge.a === v ? exitEdge.b : exitEdge.a
    r.edge = exitEdge
    // step() has already subtracted one edge: keep the fractional remainder
    // so a robot does not lose speed each time it crosses a vertex.
    r.committed = false
    r.forcedExit = undefined
  }

  /** Hold the final station pulse and rising score before the end sting/panel. */
  private beginResult(result: 'levelclear' | 'gameover') {
    this.pendingResult = result
    this.resolveTimer = RESULT_DELAY
    this.phase = 'resolving'
    this.events.onResultPending?.(result)
  }

  private finishPendingResult() {
    const result = this.pendingResult
    if (!result) return
    this.pendingResult = null
    this.phase = result
    // $84C9/$9B14 scores at the result screen; failures discard the
    // remaining-time and crash-budget components but keep deliveries/turbo.
    const breakdown = calculateC64Score({
      success: result === 'levelclear', time: Math.floor(this.timeLeft),
      crashes: this.crashesLeft, delivered: this.delivered,
      turbo: this.turboCount, prior: this.score,
    })
    if (this.scoring) this.score = breakdown.cumulative
    if (result === 'levelclear') {
      this.sfx(() => music.win())
      this.events.onLevelClear(breakdown)
      return
    }

    this.sfx(() => music.gameOver())
    this.events.onGameOver(this.score)
  }

  /** BFS distances (cached per robot — the map is built once, then reused
   *  for every crossing this robot meets) */
  private routeMapFor(r: Robot): Map<Vertex, number> {
    if (r.routeMap) return r.routeMap
    const dist = bfsDistances(this.level, r.dest)
    r.routeMap = dist
    return dist
  }

  private liveList: Robot[] = []
  private apprList: Robot[] = []

  /** live robot count without allocating (the HUD polls it every frame) */
  liveCount(): number {
    let n = 0
    for (const r of this.robots) if (!r.dead) n++
    return n
  }

  robotPixel(r: Robot): { x: number; y: number; dx: number; dy: number } {
    const x = r.from.px + (r.to.px - r.from.px) * r.t
    const y = r.from.py + (r.to.py - r.from.py) * r.t
    const dx = r.to.px - r.from.px
    const dy = r.to.py - r.from.py
    return { x, y, dx, dy }
  }
}

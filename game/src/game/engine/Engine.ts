/** Engine — the fixed 60Hz simulation (verbatim class; types and the pure
 *  collision/routing helpers live in sibling modules of this directory). */
import { buildLevel, CELL, type Edge, type LevelGraph, type Vertex } from '../level'
import { stationHue } from '../render'
import { music } from '../audio'
import { contactPass, approachPass, curveContactPass, adjacentRearEndPass } from './collisions'
import { takesCurveAt, robotCurvePosition } from '../render/robotPath'
import { bfsDistances, chooseCrossingExit, nearestJunction } from './routing'
import { c64SmoothTravelDistance } from './c64CurvePace'
import { TICK_RATE, TICK_MS, paramsForLevel, type Phase, type Robot, type Spark, type FloatText, type LevelParams, type PendingEntry, type EngineOptions, type EngineEvents } from './types'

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

export class Engine {
  level: LevelGraph
  levelIdx1: number // 1-based
  params: LevelParams
  phase: Phase = 'ready'
  /** Right click cycles normal, double and quadruple simulation speed. */
  speedMultiplier: 1 | 2 | 4 = 1
  cycleSpeed(): 1 | 2 | 4 {
    this.speedMultiplier = this.speedMultiplier === 1 ? 2 : this.speedMultiplier === 2 ? 4 : 1
    return this.speedMultiplier
  }
  private pendingResult: 'levelclear' | 'gameover' | null = null
  private resolveTimer = 0
  private pausedFrom: Phase = 'ready'
  robots: Robot[] = []
  sparks: Spark[] = []
  floats: FloatText[] = []
  score = 0
  /** C64 clock accumulator ($56), reset to 49 whenever a unit is consumed. */
  private clockCounter = 49
  private clockTickElapsed = 0
  delivered = 0
  crashes = 0
  /** C64 UNFALL-ZAEHLER: tolerated collisions LEFT this level (HUD KOLIZJE) */
  crashesLeft = 6
  /** C64 reserves each crashing robot slot for 32 logic ticks. The HD
   * sparks remain a presentation effect; only the lifecycle is modelled. */
  private crashingSlots: { ticksLeft: number }[] = []
  /** what ended the run: 'time' (countdown) or 'crashes' (UNFALL-ZAEHLER hit 0) */
  overCause: 'time' | 'crashes' = 'time'
  orderPoints = 0
  extraPoints = 0
  crashPenalty = 0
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
  private events: EngineEvents
  private rnd: () => number
  infiniteTime: boolean
  collisionsEnabled: boolean
  private ghost: boolean
  /** false = practice: score stays 0 and campaign progress is unchanged. */
  scoring = true
  /** SFX master switch (App mirrors the EFEKTY setting here): the ENGINE owns
   *  all game sounds so they can never double with UI-layer handlers.
   *  DEFAULT OFF — nothing may ever turn sound on by itself (App mirrors the
   *  saved setting before any gameplay). */
  sfxEnabled = false

  constructor(levelIdx1: number, startScore: number, events: EngineEvents, rnd: () => number = Math.random, opts: EngineOptions = {}) {
    this.levelIdx1 = levelIdx1
    this.level = buildLevel(levelIdx1 - 1)
    // boards are cached/shared across levels — reset junction states for a fresh run
    for (const j of this.level.junctions) j.state = 0
    this.params = paramsForLevel(levelIdx1)
    this.crashesLeft = this.params.crashes
    this.score = startScore
    this.timeLeft = this.params.time
    this.events = events
    this.rnd = rnd
    this.infiniteTime = !!opts.infiniteTime
    this.collisionsEnabled = opts.collisionsEnabled !== false
    this.ghost = !!opts.ghost
    this.scoring = opts.scoring !== false
    this.stationCooldown = this.level.stations.map((_, i) => 1.5 + i * 0.7)
    // board starts EMPTY (C64 $6C24=0); first announcement after ~2 s
    this.spawnTimer = 2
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
  }

  setPhase(p: Phase) {
    if (p === this.phase) return
    if (p === 'paused') {
      this.pausedFrom = this.phase
    } else if (this.phase === 'paused' && p === 'running') {
      p = this.pausedFrom === 'resolving' ? 'resolving' : 'running'
    }
    this.phase = p
  }

  /** toggle the junction nearest to pixel position; returns true if toggled */
  toggleAt(px: number, py: number, radius = CELL * 1.2): boolean {
    const best = nearestJunction(this.level, px, py, radius)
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

  private spawnRobotAt(homeIdx: number): boolean {
    // destination: any other station
    let dest = homeIdx
    let guard = 0
    while (dest === homeIdx && guard++ < 20) dest = Math.floor(this.rnd() * this.level.stations.length)
    if (dest === homeIdx) return false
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
    const bonus = this.rnd() < 0.14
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
      home: homeIdx,
      state: 'run',
      waitT: 0,
      // C64 recording: the locomotive pauses briefly before departing.
      holdT: hold,
      hasDeparted: false,
      bonus,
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
    this.sfx(() => music.spawn())
    return true
  }

  step(dt: number) {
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
      this.events.onTick()
      return
    }

    if (this.phase !== 'running') {
      this.events.onTick()
      return
    }

    // Accumulate PAL logic ticks here; apply the clock after movement,
    // deliveries and collisions, as $7002 does in the original IRQ. The HD
    // engine remains a continuous 60 Hz simulation, so phases are approximate.
    const ticksPerSecond = 50 / (this.params.tick > 0 ? Math.round(this.params.tick * 100) : 2)
    this.clockTickElapsed += dt * ticksPerSecond
    const clockTicks = Math.floor(this.clockTickElapsed + 1e-9)
    this.clockTickElapsed -= clockTicks

    // spawning — C64 pipeline: ONE global clock ($6AB3), round-robin station,
    // the station BLINKS for a few seconds (slot countdown $6C7E/$6C6A), then
    // the train appears ON the station, waits, and departs. Max one train
    // in the entry pipeline at a time — the board fills up gradually.
    {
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
      this.events.onTick()
      return
    }
    this.spawnTimer -= dt
    if (this.spawnTimer <= 0) {
      const used = this.liveCount() + this.crashingSlots.length + this.pendingEntries.length
      if (used < this.params.maxRobots && this.pendingEntries.length === 0) {
        this.queueStationEntry()
      }
    }

    // robots — REUSED scratch list (length reset, capacity persists): the
    // per-tick filter() array was GC fodder
    const live = this.liveList
    live.length = 0
    for (const r of this.robots) if (!r.dead) live.push(r)
    for (const r of live) {
      r.wobble += dt * 9

      if ((r.holdT ?? 0) > 0) {
        // standing at the station before departing
        r.holdT = (r.holdT ?? 0) - dt
        r.rpX = r.from.px + (r.to.px - r.from.px) * r.t
        r.rpY = r.from.py + (r.to.py - r.from.py) * r.t
        r.wobble += dt * 3
        continue
      }

      if (r.state === 'blocked') {
        r.rpX = r.from.px + (r.to.px - r.from.px) * r.t
        r.rpY = r.from.py + (r.to.py - r.from.py) * r.t
        r.waitT += dt
        continue
      }

      r.rpX = r.from.px + (r.to.px - r.from.px) * r.t
      r.rpY = r.from.py + (r.to.py - r.from.py) * r.t
      r.bendN = 0

      // smooth turning: chase the current segment heading (max ~8.6 rad/s)
      {
        const dir = Math.atan2(r.to.py - r.from.py, r.to.px - r.from.px)
        if (r.angle === undefined) r.angle = dir
        else {
          let d = dir - r.angle
          while (d > Math.PI) d -= 2 * Math.PI
          while (d < -Math.PI) d += 2 * Math.PI
          const maxTurn = 8.6 * dt
          r.angle += Math.max(-maxTurn, Math.min(maxTurn, d))
        }
      }

      const stepLen = c64SmoothTravelDistance(this.level, r, dt) // graph units; HD arc stays smooth

      // ORIGINAL BEHAVIOR: the switch is read when the robot reaches the
      // switch tile. Closed against us -> the robot halts right BEFORE the
      // closed road, nose just outside the switch tile (like the trains in
      // the original that queue up against the signal). On a standard grid
      // edge the robot cannot fully fit between the tiles, so it stops at
      // the previous tile's centre — never inside the closed tile. Open at
      // the tile boundary -> committed: the exit branch is chosen THEN and
      // frozen (mid-tile toggles cannot reroute or snap the robot back).
      if (r.to.junctionIdx >= 0 && !r.committed && !this.ghost) {
        const blen = Math.hypot(r.to.px - r.from.px, r.to.py - r.from.py) || 1
        const blockDist = Math.min(CELL / 2 + 10, blen - 2) // nose at/just past the tile boundary, never on the previous vertex
        const blockT = Math.max(0, 1 - blockDist / blen)
        const commitT = 1 - (CELL / 2) / blen // the tile boundary itself
        if (r.t < commitT) {
          const jj = this.level.junctions[r.to.junctionIdx]
          const entryIdx = r.to.edges.indexOf(r.edge)
          if (!jj.pairings[jj.state].includes(entryIdx)) {
            // Do not park a follower at the same early stop line: it must
            // continue towards a robot already blocked ahead and can collide.
            const blockedAhead = live.some(q => q !== r && !q.dead && q.state === 'blocked' && q.edge === r.edge && q.from === r.from && q.t > r.t)
            if (!blockedAhead && r.t + stepLen >= blockT) {
              // FREEZE IN PLACE: the old code rewound r.t to blockT, which
              // TELEPORTED the robot backward (~5px) whenever the player
              // closed the switch while the robot was already in the
              // approach zone (0.083..0.5) — a visible jump at the same
              // junction every time. The robot stops exactly where it is.
              if (r.t < blockT) r.t = blockT
              r.state = 'blocked'
              continue
            }
          } else if (r.t + stepLen >= commitT) {
            r.committed = true
            const exitIdx = jj.pairings[jj.state][0] === entryIdx ? jj.pairings[jj.state][1] : jj.pairings[jj.state][0]
            r.forcedExit = r.to.edges[exitIdx]
          }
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

    if (!this.ghost && this.collisionsEnabled) {
      contactPass(live, (a, b) => this.crash(a, b), this.level)
      adjacentRearEndPass(live, this.level, (a, b) => this.crash(a, b))
      approachPass(live, this.apprList, false, (a, b) => this.crash(a, b), this.level)
      curveContactPass(live, this.level, (a, b) => this.crash(a, b))
    }

    // $7053 processes each crashing slot after collision detection and before
    // the clock. A collision starts two 32-tick timers; each freed slot
    // costs one crash unit. Sparks do not determine the gameplay timing.
    for (let tick = 0; tick < clockTicks; tick++) {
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
    {
      let w = 0
      for (let i = 0; i < this.robots.length; i++) {
        const r = this.robots[i]
        if (!r.dead) this.robots[w++] = r
      }
      this.robots.length = w
    }
    this.events.onTick()
  }

  private sfx(fn: () => void) {
    if (this.sfxEnabled) fn()
  }

  private crash(a: Robot, b: Robot) {
    a.dead = true
    b.dead = true
    this.crashes++
    // Original $70CF marks both slots as crashing; $7053 frees and charges
    // each one after its 32-tick cleanup. The sparks remain HD-only.
    this.crashingSlots.push({ ticksLeft: 32 }, { ticksLeft: 32 })
    const ax = a.from.px + (a.to.px - a.from.px) * a.t
    const ay = a.from.py + (a.to.py - a.from.py) * a.t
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
    this.crashPenalty += 50 // real stat in EVERY mode (shown on the summary)
    this.sfx(() => music.crash())
    this.events.onCrash(50)
    if (this.scoring) {
      this.score = Math.max(0, this.score - 50)
      this.floats.push({ x: ax, y: ay, text: '-50', life: 1.2, color: '#ff5d5d' })
    }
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
    if (!this.ghost && this.collisionsEnabled && !takesCurveAt(this.level, r, v) && pass !== undefined && passId !== r.id && this.time - (pass - passId * 1e7) / 1000 < 0.15) {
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
        const pts = r.bonus ? 200 : 100
        this.orderPoints += pts // real stat in EVERY mode (shown on the summary)
        if (r.bonus) this.extraPoints += 100
        if (this.scoring) {
          this.score += pts
        }
        this.delivered++
        this.recentArrivals.push({ station: v.stationIdx, t: this.time })
        r.dead = true
        this.floats.push({ x: st.px, y: st.py - 14, text: '+' + pts, life: 1.2, color: r.bonus ? '#ffd34d' : '#7dff9a' })
        this.sfx(() => music.deliver(r.bonus))
        this.events.onDeliver(pts, r.bonus)
        if (this.delivered >= this.params.orders) {
          this.beginResult('levelclear')
        }
        return
      }
      // wrong station — reverse (unless just spawned here)
      if (r.justSpawned) {
        r.justSpawned = false
      } else {
        this.vertexPass.set(v, r.id * 1e7 + Math.round(this.time * 1000))
        const back = r.from
        r.from = v
        r.to = back
        r.t = 0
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
    if (result === 'levelclear') {
      this.sfx(() => music.win())
      if (!this.scoring) {
        // training replay: the summary shows the REAL session stats (no time
        // bonus - that is campaign-only)
        this.events.onLevelClear({
          timeBonus: 0,
          orderPoints: this.orderPoints,
          extraPoints: this.extraPoints,
          crashPenalty: this.crashPenalty,
          total: this.orderPoints + this.extraPoints - this.crashPenalty,
        })
        return
      }
      const timeBonus = Math.floor(this.timeLeft) * 5
      const total = this.orderPoints + this.extraPoints - this.crashPenalty + timeBonus
      this.score += timeBonus
      this.events.onLevelClear({
        timeBonus,
        orderPoints: this.orderPoints,
        crashPenalty: this.crashPenalty,
        extraPoints: this.extraPoints,
        total,
      })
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

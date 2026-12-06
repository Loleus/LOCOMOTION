import { buildLevel, CELL, levelMeta, type Edge, type LevelGraph, type Vertex } from './level'
import { music } from './audio'
import { stationHue } from './render'

export const TICK_RATE = 60 // fixed logic step (Hz) — matches original C64 frame cadence
export const TICK_MS = 1000 / TICK_RATE

export type Phase = 'ready' | 'running' | 'paused' | 'levelclear' | 'gameover'

export interface Robot {
  id: number
  edge: Edge
  from: Vertex
  to: Vertex
  t: number // progress along edge 0..1
  speed: number // cells (vertex-to-vertex units) per second
  dest: number // station idx destination
  destLetter: string
  home: number // station idx where spawned
  state: 'run' | 'blocked' | 'reversing'
  waitT: number
  spawnGrace: number // ticks of spawn protection
  bonus: boolean // EXTRA package
  dead: boolean
  wobble: number // animation phase
  angle?: number // displayed heading (radians) — lerped for smooth turns
  committed?: boolean // already inside the switch tile: its state was read at the boundary
  forcedExit?: Edge // exit branch chosen at the commit boundary — mid-tile toggles cannot reroute
  // baked paint strings (the identity hue never changes per robot): the
  // renderer must not build hsl() strings every frame
  paintDome: string
  paintBorder: string
  paintLetter: string
  routeMap?: Map<Vertex, number> // BFS distances from this robot's destination station (cached)
  holdT?: number // standing at the station before departing (C64: ~1 s)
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
  time: number // seconds
  traffic: number // spawn interval base (seconds)
  maxRobots: number
  speed: number // robot speed cells/s
  /** C64 UNFALL-ZAEHLER (w3): tolerated collisions; each crash -1, at 0 the game ends */
  crashes: number
  tick: number // C64 game-tick seconds ($6C11[w6]/100) — paces station announcements
}

export function paramsForLevel(levelIdx1: number): LevelParams {
  // per-level parameters from the level data (12 games x 9 levels)
  const meta = levelMeta(levelIdx1)
  return { orders: meta.orders, time: meta.time, traffic: meta.traffic, maxRobots: meta.maxRobots, speed: meta.speed, crashes: (meta as { crashes?: number }).crashes ?? 6, tick: (meta as { tick?: number }).tick ?? 0 }
}

/** A station blink: the C64 announces an incoming train (~3 s) before it
 *  materialises ON the station, stands a beat, then departs. */
export interface PendingEntry {
  station: number
  remaining: number
  total: number
}

export interface EngineOptions {
  /** TRAINER: freeze the countdown timer */
  infiniteTime?: boolean
  /** replay of a cleared level: no campaign scoring (per-level best only) */
  scoring?: boolean
  /** PROF ONLY: no queueing, no junction blocking, no crashes — the
    * pure-timing ceiling used by the campaign feasibility sweep. */
  ghost?: boolean
}

export interface EngineEvents {
  onDeliver(points: number, extra: boolean): void
  onCrash(penalty: number): void
  onLevelClear(summary: { timeBonus: number; orderPoints: number; crashPenalty: number; total: number; extraPoints: number }): void
  onGameOver(score: number): void
  onTick(): void
}

export class Engine {
  level: LevelGraph
  levelIdx1: number // 1-based
  params: LevelParams
  phase: Phase = 'ready'
  robots: Robot[] = []
  sparks: Spark[] = []
  floats: FloatText[] = []
  score = 0
  delivered = 0
  crashes = 0
  /** C64 UNFALL-ZAEHLER: tolerated collisions LEFT this level (HUD KOLIZJE) */
  crashesLeft = 6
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
  private infiniteTime: boolean
  private ghost: boolean
  /** false = training replay: score stays 0 (level-best recorded by the app) */
  scoring = true
  /** SFX master switch (App mirrors the EFEKTY setting here): the ENGINE owns
   *  all game sounds so they can never double with UI-layer handlers */
  sfxEnabled = true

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
    this.ghost = !!opts.ghost
    this.scoring = opts.scoring !== false
    this.stationCooldown = this.level.stations.map((_, i) => 1.5 + i * 0.7)
    // board starts EMPTY (C64 $6C24=0); first announcement after ~2 s
    this.spawnTimer = 2
  }

  restart() {
    this.phase = 'running'
  }

  setPhase(p: Phase) {
    this.phase = p
  }

  /** toggle the junction nearest to pixel position; returns true if toggled */
  toggleAt(px: number, py: number, radius = CELL * 1.2): boolean {
    let best = -1
    let bestD = radius * radius
    for (const j of this.level.junctions) {
      const dx = j.vertex.px - px
      const dy = j.vertex.py - py
      const d = dx * dx + dy * dy
      if (d < bestD) {
        bestD = d
        best = j.idx
      }
    }
    if (best < 0) return false
    this.toggleJunction(best)
    return true
  }

  toggleJunction(idx: number) {
    const j = this.level.junctions[idx]
    if (!j) return
    // cycle ALL states: at a 3-way switch any one of the branches can be closed
    j.state = ((j.state + 1) % j.pairings.length) as 0 | 1 | 2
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
        // C64: 100 game ticks ($6C6A=$64...=$100) between the announcement
        // blink and the train materialising on the station
        // C64: ~100 game ticks ($6C6A) between the blink and materialising
        // (~2 s at PAL speed) — no six-second waits
        const total = 2 + this.rnd() * 0.8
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
    this.robots.push({
      id: this.nextId++,
      edge,
      from,
      to,
      t: 0.02,
      speed: this.params.speed * (0.9 + this.rnd() * 0.25),
      dest,
      destLetter: this.level.stations[dest].letter,
      home: homeIdx,
      state: 'run',
      waitT: 0,
      // C64: the train appears ON the station and stands ~1 s (you can preset
      // switches), then departs; protection covers entry + hold + margin
      holdT: 0.7, // C64: stands a beat (~1 s); the user wants it snappier
      spawnGrace: 4.0,
      bonus,
      dead: false,
      wobble: this.rnd() * Math.PI * 2,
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
    }

    if (this.phase !== 'running') {
      this.events.onTick()
      return
    }

    // timer (TRAINER: infinite time freezes the countdown)
    this.timeLeft -= this.infiniteTime ? 0 : dt
    if (!this.infiniteTime && this.timeLeft <= 0) {
      this.timeLeft = 0
      this.overCause = 'time'
      this.phase = 'gameover'
      this.events.onGameOver(this.score)
      this.events.onTick()
      return
    }

    // spawning — C64 pipeline: ONE global clock ($6AB3), round-robin station,
    // the station BLINKS for a few seconds (slot countdown $6C7E/$6C6A), then
    // the train appears ON the station, stands ~1 s and departs. Max one train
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
          if (this.liveCount() < this.params.maxRobots) {
            this.spawnRobotAt(pe.station)
            // C64: each slot gets a random countdown $80-$FF game ticks
            // (~2.6-5.1 s); traffic nudges it, never doubles it
            this.spawnTimer = 2.6 + this.params.traffic * 0.8 + this.rnd() * 2.5
          }
        } else {
          this.pendingEntries[w++] = pe
        }
      }
      this.pendingEntries.length = w
      w = 0
      for (let i = 0; i < this.recentArrivals.length; i++) {
        const a = this.recentArrivals[i]
        if (this.time - a.t < 2.4) this.recentArrivals[w++] = a
      }
      this.recentArrivals.length = w
    }
    this.spawnTimer -= dt
    if (this.spawnTimer <= 0) {
      const used = this.liveCount() + this.pendingEntries.length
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
      if (r.spawnGrace > 0) r.spawnGrace -= dt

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

      // QUEUE KEEPING — a robot stops BEHIND a STOPPED one (blocked at a
      // closed switch, standing before departure), nose to tail: one body
      // length (~0.5 of the edge) of spacing, like the trains queueing
      // against a signal in the original. Two MOVING robots that touch
      // crash instead — the contact pass below; the original has no
      // graceful braking for moving trains.
      let wait = false
      if (!this.ghost) for (const q of live) {
        if (q === r || q.dead || q.edge !== r.edge || q.from !== r.from || q.t <= r.t) continue
        if ((q.state === 'blocked' || (q.holdT ?? 0) > 0) && q.t - r.t < 0.5) {
          // FREEZE IN PLACE (no rewind): the old r.t = max(0, q.t - 0.5)
          // snapped the follower backward up to a couple of px
          wait = true
          break
        }
      }
      // stop just before a junction where another robot is stuck
      if (!wait && !this.ghost && r.t > 0.85) {
        for (const q of live) {
          if (q === r || q.dead || q.state !== 'blocked' || q.to !== r.to) continue
          if (q.t >= 0.95) {
            // FREEZE IN PLACE (no rewind)
            wait = true
            break
          }
        }
      }
      if (wait) continue

      const stepLen = r.speed * dt // in vertex units

      // ORIGINAL BEHAVIOR: the switch is read when the robot reaches the
      // switch tile. Closed against us -> the robot halts right BEFORE the
      // closed road, nose just outside the switch tile (like the trains in
      // the original that queue up against the signal). On a standard grid
      // edge the robot cannot fully fit between the tiles, so it stops at
      // the previous tile's centre — never inside the closed tile. Open at
      // the tile boundary -> committed: the exit branch is chosen THEN and
      // frozen (mid-tile toggles cannot reroute or snap the robot back).
      if (r.to.junctionIdx >= 0 && r.to.deg === 3 && !r.committed && !this.ghost) {
        const blen = Math.hypot(r.to.px - r.from.px, r.to.py - r.from.py) || 1
        const blockDist = Math.min(CELL / 2 + 10, blen - 2) // nose at/just past the tile boundary, never on the previous vertex
        const blockT = Math.max(0, 1 - blockDist / blen)
        const commitT = 1 - (CELL / 2) / blen // the tile boundary itself
        if (r.t < commitT) {
          const jj = this.level.junctions[r.to.junctionIdx]
          const entryIdx = r.to.edges.indexOf(r.edge)
          if (!jj.pairings[jj.state].includes(entryIdx)) {
            if (r.t + stepLen >= blockT) {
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

    // collisions — CONTACT model, like the original: robots that touch
    // crash (head-on, rear-end, merged convoys), trains with a visible gap
    // ride safely. The rover body is ~14.25px long on a 24px edge, so
    // contact = centres closer than ~0.5 of the edge.
    for (let i = 0; this.ghost ? false : i < live.length; i++) {
      const a = live[i]
      if (a.dead) continue
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j]
        if (b.dead || b.edge !== a.edge) continue
        if (a.spawnGrace > 0 || b.spawnGrace > 0) continue
        const sameDir = a.from === b.from
        if (sameDir) {
          // rear-end / merged convoy: both MOVING and overlapping
          const bothMoving = a.state !== 'blocked' && (a.holdT ?? 0) <= 0 && b.state !== 'blocked' && (b.holdT ?? 0) <= 0
          if (bothMoving && Math.abs(a.t - b.t) < 0.5) this.crash(a, b)
        } else if (a.t + b.t > 0.5) {
          // head-on: centres closer than a body length
          this.crash(a, b)
        }
      }
    }
    //  (b) junction conflicts — two robots arriving at the same vertex from
    //      different edges at (nearly) the same moment; pass-throughs are fatal
    {
      const appr = this.apprList
      appr.length = 0
      if (this.ghost) appr.length = 0
      for (const q of live) {
        if (!q.dead && q.state !== 'blocked' && (1 - q.t) / q.speed < 0.25) appr.push(q)
      }
      for (let i = 0; i < appr.length; i++) {
        const a = appr[i]
        if (a.dead) continue
        for (let j = i + 1; j < appr.length; j++) {
          const b = appr[j]
          if (b.dead || a.dead || a.to !== b.to || a.edge === b.edge) continue
          if (a.spawnGrace > 0 || b.spawnGrace > 0) continue // entry protection
          const ta = (1 - a.t) / a.speed
          const tb = (1 - b.t) / b.speed
          if (Math.abs(ta - tb) < 0.12) {
            this.crash(a, b)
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
    // C64 UNFALL-ZAEHLER ($6C1A): every tolerated collision burns one point;
    // when the counter hits 0 the game is over (C64-Wiki: "Erreicht die Zahl
    // den Wert 0, so ist das Spiel zu Ende")
    this.crashesLeft = Math.max(0, this.crashesLeft - 1)
    const gameOverNow = this.crashesLeft <= 0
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
    if (gameOverNow) {
      this.overCause = 'crashes'
      this.phase = 'gameover'
      this.events.onGameOver(this.score)
    }
    if (!this.scoring) return // training replay: spectacle, no score change
    this.score = Math.max(0, this.score - 50)
    this.floats.push({ x: ax, y: ay, text: '-50', life: 1.2, color: '#ff5d5d' })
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
    // moment ago — never for robots under entry protection (either side)
    const pass = this.vertexPass.get(v)
    const passId = pass === undefined ? -1 : Math.floor(pass / 1e7)
    if (pass !== undefined && passId !== r.id && this.time - (pass - passId * 1e7) / 1000 < 0.15) {
      let other: Robot | undefined
      for (const q of this.robots) {
        if (q.id === passId && !q.dead) {
          other = q
          break
        }
      }
      if (other && r.spawnGrace <= 0 && other.spawnGrace <= 0) {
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
        this.sfx(() => music.deliver())
        this.events.onDeliver(pts, r.bonus)
        if (this.delivered >= this.params.orders) {
          this.levelClear()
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
      return
    }

    let exitEdge: Edge | null = null
    const entryEdge = r.edge

    if (v.junctionIdx >= 0 && v.deg === 3 && !this.ghost) {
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
      const exitIdx = pairing[0] === entryIdx ? pairing[1] : pairing[0]
      exitEdge = v.edges[exitIdx]
    } else if (v.crossing || (v.junctionIdx >= 0 && this.ghost)) {
      // 4-way crossing: the robot CLOSES its route — it takes the branch
      // (PROF ghost mode: junctions too — BFS-optimal exit, no switch read)
      // that leads to its destination station (BFS distances), preferring
      // straight through when straight is at least as good (original
      // pass-through behaviour for crossings on the way)
      const dmap = this.routeMapFor(r)
      const score = (e: Edge) => {
        const o = e.a === v ? e.b : e.a
        return dmap.get(o) ?? 9999
      }
      const dx = v.px - r.from.px
      const dy = v.py - r.from.py
      const straight = v.edges.find((e) => {
        const o = e.a === v ? e.b : e.a
        return o !== r.from && (o.px - v.px) * dx + (o.py - v.py) * dy > 0 && Math.abs((o.px - v.px) * dy - (o.py - v.py) * dx) < 1
      })
      let best = straight ?? null
      let bestScore = best ? score(best) : 9999
      for (const e of v.edges) {
        if (e === entryEdge || e === best) continue
        const sc = score(e)
        if (sc < bestScore) {
          bestScore = sc
          best = e
        }
      }
      exitEdge = best ?? v.edges.find((e) => e !== entryEdge) ?? null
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
      return
    }

    this.vertexPass.set(v, r.id * 1e7 + Math.round(this.time * 1000))
    r.from = v
    r.to = exitEdge.a === v ? exitEdge.b : exitEdge.a
    r.edge = exitEdge
    r.t = 0
    r.committed = false
    r.forcedExit = undefined
  }

  private levelClear() {
    if (!this.scoring) {
      // training replay: the summary shows the REAL session stats (no time
      // bonus, no +500 level bonus - those are campaign-only)
      this.phase = 'levelclear'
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
    const total = this.orderPoints + this.extraPoints - this.crashPenalty + timeBonus + 500
    this.score += timeBonus + 500
    this.phase = 'levelclear'
    this.events.onLevelClear({
      timeBonus,
      orderPoints: this.orderPoints,
      crashPenalty: this.crashPenalty,
      extraPoints: this.extraPoints,
      total,
    })
  }

  /** BFS distances over the undirected graph, seeded at the robot's destination station */
  private routeMapFor(r: Robot): Map<Vertex, number> {
    if (r.routeMap) return r.routeMap
    const dist = new Map<Vertex, number>()
    const goal = this.level.stations[r.dest]?.vertex
    if (goal) {
      dist.set(goal, 0)
      const q: Vertex[] = [goal]
      while (q.length) {
        const v = q.shift()!
        const d = dist.get(v)!
        for (const e of v.edges) {
          const o = e.a === v ? e.b : e.a
          if (!dist.has(o)) {
            dist.set(o, d + 1)
            q.push(o)
          }
        }
      }
    }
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

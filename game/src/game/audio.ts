/**
 * LOCOBOTS — country loop, 64 bars, Web Audio API.
 * Boom-chick-a train rhythm: bass (root/fifth), chop chords (I-IV-V),
 * pentatonic lead, brush percussion. Music OFF by default (settings).
 */

const A = 440
const NOTE = (n: number) => A * Math.pow(2, (n - 69) / 12) // midi -> Hz

// Nashville numbers -> midi offsets from key root (E major-ish, gritty)
const CHORDS: Record<string, number[]> = {
  I: [0, 4, 7, 12],
  IV: [5, 9, 12, 17],
  V: [7, 11, 14, 19],
  vi: [9, 12, 16, 21],
  II: [2, 6, 9, 14],
}

/** 64-bar form: 8 sections of 8 bars, classic country changes */
const PROGRESSION: string[][] = [
  ['I', 'I', 'IV', 'I', 'V', 'I', 'I', 'V'], // A
  ['I', 'I', 'IV', 'I', 'V', 'I', 'V', 'I'], // A'
  ['I', 'VI', 'IV', 'I', 'V', 'IV', 'I', 'V'], // B
  ['I', 'I', 'IV', 'IV', 'I', 'V', 'I', 'I'], // A''
  ['I', 'IV', 'I', 'V', 'I', 'IV', 'I', 'V'], // C
  ['VI', 'VI', 'IV', 'IV', 'I', 'I', 'V', 'V'], // D (bridge)
  ['I', 'I', 'IV', 'I', 'V', 'I', 'IV', 'V'], // A'''
  ['I', 'V', 'I', 'IV', 'I', 'V', 'I', 'I'], // turnaround
]

const BASS_PAT = [0, -1, 7, -1, 0, -1, 12, -1] // root .. fifth .. octave (boom-chick)
const CHOP_PAT = [1, 0, 1, 1, 1, 0, 1, 1] // chop on offbeats (chick-a)
const LEAD_SCALE = [0, 2, 4, 7, 9, 12, 14, 16] // major pentatonic + passing

interface Voice {
  osc: OscillatorNode
  gain: GainNode
}

export class MusicEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private fx: GainNode | null = null
  private noiseBuf: AudioBuffer | null = null
  private timer: number | null = null
  private nextTime = 0
  private step = 0 // 8th-note step counter across 64 bars (64*8 = 512 steps)
  private bpm = 112
  private playing = false
  private disabled = false
  private watchdog: number | null = null
  private lastErrKey = ''
  private wantPlaying = false

  private ensure(): AudioContext | null {
    if (this.disabled) return null
    if (!this.ctx) {
      const hasAC = typeof window !== 'undefined' && ('AudioContext' in window || 'webkitAudioContext' in window)
      if (!hasAC) {
        this.disabled = true
        return null
      }
      const AC: typeof AudioContext =
        (window as unknown as { AudioContext: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.5
      this.master.connect(this.ctx.destination)
      // FX live on THEIR OWN bus: effects must never ride the MUSIC master
      // (stop() physically mutes it) — music off + fx on now coexist, and
      // toggling music can never mute a crash/deliver sound
      this.fx = this.ctx.createGain()
      this.fx.gain.value = 0.9
      this.fx.connect(this.ctx.destination)
      // LOOP HARDENING: a throttled/interrupted tab must never leave the
      // music dead — on return to the page resume + resync the scheduler
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (!this.playing || !this.ctx) return
          if (document.visibilityState === 'visible') {
            if (this.ctx.state === 'suspended') void this.ctx.resume()
            if (this.nextTime < this.ctx.currentTime + 0.05) this.nextTime = this.ctx.currentTime + 0.08
            if (this.timer === null) this.tick()
          }
        })
      }
      const len = this.ctx.sampleRate * 0.4
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const d = this.noiseBuf.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    }
    return this.ctx
  }

  get isPlaying(): boolean {
    return this.playing
  }

  private baseGain = 0.5

  // the scheduler tick — a class member so the visibility handler and the
  // watchdog can always (re)kick it
  private tick = () => {
    if (!this.playing) return
    const ctx2 = this.ctx
    if (!ctx2) return
    if (ctx2.state === 'suspended') void ctx2.resume()
    const spb = 60 / this.bpm / 2 // eighth note
    if (this.nextTime < ctx2.currentTime - 0.5) this.nextTime = ctx2.currentTime + 0.05 // skip the backlog
    while (this.nextTime < ctx2.currentTime + 0.3) {
      // EACH step is isolated: a failing note advances the loop anyway and
      // logs once — one bad step can never stall the loop into permanent
      // silence while `playing` stays true (the "music just ends" bug: the
      // old single try/catch around the whole batch left nextTime frozen
      // when a step threw, so every tick retried the same failing step)
      try {
        this.scheduleStep(this.step, this.nextTime)
      } catch (err) {
        const key = String(err)
        if (this.lastErrKey !== key) {
          this.lastErrKey = key
          console.error('[music] step', this.step, 'failed, skipping:', err)
        }
      }
      this.step = (this.step + 1) % (64 * 8)
      this.nextTime += spb
    }
    this.timer = window.setTimeout(this.tick, 60) as unknown as number
  }

  // WATCHDOG: the scheduler chain must survive anything — a killed timer
  // (tab freeze, extension, unknown UA behaviour) is re-kicked within 1 s;
  // a stalled nextTime is resynced. The loop NEVER ends while playing.
  private installWatchdog() {
    if (this.watchdog !== null) return
    this.watchdog = window.setInterval(() => {
      if (!this.playing || !this.ctx) return
      const ct = this.ctx.currentTime
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      if (this.timer === null) {
        this.nextTime = Math.max(this.nextTime, ct + 0.08)
        this.tick()
        return
      }
      if (this.nextTime < ct) this.nextTime = ct + 0.05
    }, 1000) as unknown as number
  }

  async start() {
    const ctx = this.ensure()
    if (!ctx) return
    if (ctx.state === 'suspended') await ctx.resume()
    // a stop() that ran while the resume above was pending must win: only
    // proceed when the caller still wants music (the settings race)
    if (!this.wantPlaying) return
    if (this.master) this.master.gain.value = this.baseGain // un-mute (stop mutes physically)
    if (this.playing) {
      // loop resilience: an interrupted/throttled context must never leave
      // the music dead — resync the scheduler and keep the chain alive
      if (this.nextTime < ctx.currentTime + 0.05) this.nextTime = ctx.currentTime + 0.08
      return
    }
    this.wantPlaying = true
    this.playing = true
    this.step = 0 // ALWAYS from the top: re-enabling restarts the loop
    this.nextTime = ctx.currentTime + 0.08
    this.tick()
    this.installWatchdog()
  }

  stop() {
    this.wantPlaying = false
    this.playing = false
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    // the watchdog stays alive for the NEXT start(); it is a no-op while
    // playing is false
    // PHYSICAL off: master gain to zero mutes even the already-scheduled
    // note tails; re-enabling starts from the beginning (see start())
    if (this.master) this.master.gain.value = 0
  }

  setVolume(v: number) {
    this.baseGain = v
    if (this.master) this.master.gain.value = v
  }

  /** small UI blip / effect that works even when music off */
  blip(freq = 880, dur = 0.06, type: OscillatorType = 'square', vol = 0.15) {
    const ctx = this.ensure()
    if (!ctx) return
    if (ctx.state === 'suspended') ctx.resume()
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(this.fx ?? ctx.destination)
    o.start(t)
    o.stop(t + dur + 0.02)
  }

  crash() {
    const ctx = this.ensure()
    if (!ctx) return
    if (ctx.state === 'suspended') ctx.resume()
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuf
    const g = ctx.createGain()
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(2400, t)
    f.frequency.exponentialRampToValueAtTime(120, t + 0.5)
    g.gain.setValueAtTime(0.5, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55)
    src.connect(f).connect(g).connect(this.fx ?? ctx.destination)
    src.start(t)
    src.stop(t + 0.6)
  }

  deliver() {
    this.blip(660, 0.08, 'square', 0.14)
    setTimeout(() => this.blip(990, 0.1, 'square', 0.12), 70)
  }

  toggleJunction() {
    this.blip(330, 0.045, 'square', 0.1)
    setTimeout(() => this.blip(440, 0.05, 'triangle', 0.08), 40)
  }

  private scheduleStep(step: number, t: number) {
    const ctx = this.ctx!
    if (!ctx || !this.master) return
    const bar = Math.floor(step / 8) % 64
    const inBar = step % 8
    const chordName = PROGRESSION[Math.floor(bar / 8)][bar % 8]
    const chord = CHORDS[chordName]
    const spb = 60 / this.bpm / 2

    // --- bass: boom-chick-a ---
    const bp = BASS_PAT[inBar]
    if (bp >= 0) {
      const midi = 28 + chord[0] + bp // low E-ish
      this.tone(NOTE(midi), t, spb * 0.9, 'triangle', 0.30, 0.012)
    }

    // --- chop chord (chick) ---
    if (CHOP_PAT[inBar]) {
      for (let i = 1; i < 4; i++) {
        const midi = 52 + chord[i]
        this.tone(NOTE(midi), t, spb * 0.35, 'sawtooth', 0.045, 0.006)
      }
    }

    // --- brush percussion ---
    if (inBar % 2 === 0) this.noise(t, 0.045, 5000, 0.05) // hat
    if (inBar === 4) this.noise(t, 0.14, 900, 0.10) // snare-ish

    // --- lead: sparse pentatonic phrases, rests between ---
    const phrase = (bar % 8) >= 4 ? 1 : 0
    const leadPat = [
      [0, -1, 2, -1, -1, 4, -1, -1],
      [-1, 4, -1, 2, -1, -1, 0, -1],
      [4, -1, -1, 6, -1, 5, -1, -1],
      [-1, -1, 2, -1, 4, -1, 7, -1],
    ][(bar + phrase) % 4]
    const li = leadPat[inBar]
    if (li >= 0) {
      const midi = 64 + LEAD_SCALE[li % LEAD_SCALE.length]
      this.tone(NOTE(midi), t, spb * 1.6, 'square', 0.09, 0.01)
    }

    // --- train whistle every 8 bars ---
    if (bar % 8 === 7 && inBar === 0) {
      this.whistle(t)
    }
  }

  private tone(freq: number, t: number, dur: number, type: OscillatorType, vol: number, attack: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + attack)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(this.master!)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  private noise(t: number, dur: number, hp: number, vol: number) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuf!
    const f = ctx.createBiquadFilter()
    f.type = 'highpass'
    f.frequency.value = hp
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    src.connect(f).connect(g).connect(this.master!)
    src.start(t)
    src.stop(t + dur + 0.02)
  }

  private whistle(t: number) {
    const ctx = this.ctx!
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.12, t + 0.08)
    g.gain.setValueAtTime(0.12, t + 0.5)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9)
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 1400
    f.Q.value = 8
    for (const mult of [1, 1.5]) {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(520 * mult, t)
      o.frequency.setValueAtTime(560 * mult, t + 0.35)
      o.connect(f)
      o.start(t)
      o.stop(t + 1)
    }
    f.connect(g).connect(this.master!)
  }
}

export const music = new MusicEngine()

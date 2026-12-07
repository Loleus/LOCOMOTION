/**
 * LOCOBOTS sound engine — jelly_lifting `soundEngine.ts` (proceduralna
 * synteza WebAudio + FX wypalane offline), okrojony do potrzeb tej gry:
 * jedna ścieżka muzyki (MENU — jedyna) i efekty lever/bonk/coin na
 * własnym busie, za wspólnym łańcuchem master (HPF/LPF → clipper → limiter).
 */

export type MusicTrack = "menu";

/* --------------------------- pomocnicze nuty ------------------------------ */
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/* ============================ HARMONIA — BEZ ZMIAN ======================== */

const MENU_CHORDS = [
  [48, 52, 55], [53, 57, 60], [48, 52, 55], [55, 59, 62],
  [48, 52, 55], [57, 60, 64], [53, 57, 60], [55, 59, 62],
];

const MENU_BASS_PATTERNS: Array<Array<[number, number, number]>> = [
  [[0, 0, 5], [6, 7, 2], [8, 0, 3], [12, 7, 3]],
  [[0, 0, 5], [6, 7, 2], [8, 0, 3], [11, 4, 1], [12, 7, 3]],
  [[0, 0, 5], [6, 7, 2], [8, 0, 3], [12, 7, 3]],
  [[0, 0, 3], [4, 4, 2], [6, 7, 2], [8, 0, 3], [12, 12, 2], [14, 7, 2]],
];

const MENU_LEAD: Array<[number, number, number]> = [
  [0, 76, 4], [4, 79, 2], [6, 76, 2], [8, 74, 6],
  [16, 72, 10],
  [32, 76, 3], [35, 79, 3], [38, 81, 4], [44, 79, 4],
  [48, 76, 4], [52, 74, 4], [56, 72, 8],
];

/* ============================ POZIOMY ===================================== */

export const SFX_BUS_LEVEL = 0.9;
export const MUSIC_BUS_LEVEL = 1.0;
export const MUSIC_MENU_LEVEL = 0.46;
export const MASTER_HEADROOM = 0.7;

export const GLOBAL_BOOST = 2.2;
export const MASTER_LEVEL = MASTER_HEADROOM * GLOBAL_BOOST;

/* ------------------------- SUMA: filtry / clipper / limiter --------------- */

export const SUM_HPF_HZ = 25;
export const SUM_LPF_HZ = 20000;

const BUTTERWORTH_Q1 = 0.54119610;
const BUTTERWORTH_Q2 = 1.30656296;

const CLIP_KNEE = 0.85;
const CLIP_CEILING = 1.0;
/** FIX CPU: oversampling 2x przepuszczał CAŁY miks przez waveshapera przy
 *  podwójnym sample rate (stały podatek na wątku audio). Clipper to tylko
 *  siatka bezpieczeństwa przed limiterem — wersja bez oversamplingu łapie
 *  peaki tak samo, a na transjentach różnicy nie słychać. */
const CLIP_OVERSAMPLE: OverSampleType = "none";

export const LIMITER_THRESHOLD_DB = -1.0;
const LIMITER_KNEE_DB = 4;
const LIMITER_ATTACK = 0.003;
const LIMITER_RELEASE = 0.16;

const SFX_GAIN = {
  COIN_TONE_A: 0.1,
  COIN_TONE_B: 0.05,
  COIN_OCT_A: 0.025,
  COIN_OCT_B: 0.02,
  BONK_STICK: 0.28,
  BONK_BODY_LOW: 0.34,
  BONK_BODY_TRIANGLE: 0.12,
  BONK_BODY_TAP: 0.16,
  LEVER_BANDPASS: 0.18,
  LEVER_SQUARE: 0.08,
  LEVER_THUNK: 0.16,
  LEVER_TAP: 0.08,
} as const;

const MUSIC_GAIN = {
  MENU_BASS: 0.1,
  MENU_ARP: 0.05,
  MENU_BELL: 0.04,
  MENU_KICK: 0.1,
  MENU_RIM: 0.05,
  MENU_HAT: 0.012,
  MENU_OPENHAT: 0.018,
  MENU_SKANK: 0.03,
  MENU_ECHO: 0.32,
  MENU_LEAD: 0.045,
} as const;

/* ====================== PARAMETRY BUFOROWANIA ============================= */

/** FIX CPU: 1.0 s lookaheadu = ~8 kroków × ~6 nut = ~50 nodów tworzonych co
 *  pompę na głównym wątku. 0.55 s to wciąż 4× większy margines niż pierwotne
 *  0.25 s i nadal całkowicie odporny na zatory — a alokacji o połowę mniej. */
export const LOOKAHEAD = 0.55;
export const PUMP_INTERVAL = 100;
export const LATENCY_HINT = 0.09;

export const MAX_SFX_SOURCES = 56;
/** Minimalny czas ciszy, po którym ZAPARKOWANY głos może zostać usunięty
 *  w ramach LRU nadmiaru. Pętle w zasięgu gry NIE są już niszczone przy
 *  przekroczeniu granicy słyszalności — tylko wyciszane. */
const SFX_LEAD = 0.012;
const STEAL_FADE = 0.014;

const STEPS_PER_LOOP = 64;
const TRACK_SWITCH_FADE = 0.12;
const TRACK_STOP_FADE = 0.35;
const WATCHDOG_MS = 500;
const IOS_PLAYBACK_SESSION = true;

const IS_MOBILE =
  typeof navigator !== "undefined" &&
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

/* ============================================================================
 *  PRYMITYWY SYNTEZY (wspólne dla renderu OFFLINE i grania NA ŻYWO)
 *  Identyczne obwiednie i wartości jak w dotychczasowym silniku.
 * ==========================================================================*/

type SynthTone = {
  type: OscillatorType;
  from: number;
  to?: number;
  at: number;
  dur: number;
  gain: number;
  attack?: number;
  detune?: number;
};

type SynthHiss = {
  at: number;
  dur: number;
  gain: number;
  type: BiquadFilterType;
  freq: number;
  q?: number;
  attack?: number;
};

function synthTone(
  ctx: BaseAudioContext,
  dest: AudioNode,
  o: SynthTone,
): { src: OscillatorNode; env: GainNode } {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = o.type;
  if (o.detune) osc.detune.value = o.detune;
  osc.frequency.setValueAtTime(o.from, o.at);
  if (o.to !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), o.at + o.dur);
  }
  const attack = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, o.at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, o.gain), o.at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.dur);
  g.gain.linearRampToValueAtTime(0, o.at + o.dur + 0.006);
  osc.connect(g);
  g.connect(dest);
  osc.start(o.at);
  osc.stop(o.at + o.dur + 0.02);
  return { src: osc, env: g };
}

function synthHiss(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  o: SynthHiss,
): { src: AudioBufferSourceNode; env: GainNode; filter: BiquadFilterNode } {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = o.type;
  filter.frequency.value = o.freq;
  filter.Q.value = o.q ?? 1;
  const g = ctx.createGain();
  const attack = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, o.at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, o.gain), o.at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.dur);
  g.gain.linearRampToValueAtTime(0, o.at + o.dur + 0.006);
  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(o.at);
  src.stop(o.at + o.dur + 0.02);
  return { src, env: g, filter };
}

function makeNoiseBuffer(ctx: BaseAudioContext, seconds = 0.5): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/* ============================================================================
 *  DEFINICJE PRÓBEK WYPALANYCH OFFLINE
 *  Każdy `build` to DOKŁADNIE ten sam patch, który wcześniej powstawał na żywo.
 * ==========================================================================*/

type BakedName = "bonk" | "lever" | "coin";

interface BakeSpec {
  name: BakedName;
  dur: number;
  build: (ctx: BaseAudioContext, dest: AudioNode, noise: AudioBuffer) => void;
}

function buildBakeSpecs(): BakeSpec[] {
  const specs: BakeSpec[] = [];

  // ── bonk: kij w dno blaszanego garnka (10 węzłów → 2) ──
  specs.push({
    name: "bonk",
    dur: 0.42,
    build: (ctx, dest, noise) => {
      const t = 0;
      synthHiss(ctx, dest, noise, { at: t, dur: 0.018, gain: SFX_GAIN.BONK_STICK, type: "bandpass", freq: 2400, q: 1.1 });
      synthHiss(ctx, dest, noise, { at: t, dur: 0.04, gain: SFX_GAIN.BONK_BODY_TAP, type: "lowpass", freq: 380 });
      synthTone(ctx, dest, { type: "sine", from: 118, to: 78, at: t, dur: 0.22, gain: SFX_GAIN.BONK_BODY_LOW, attack: 0.002 });
      synthTone(ctx, dest, { type: "triangle", from: 92, to: 70, at: t, dur: 0.16, gain: SFX_GAIN.BONK_BODY_TRIANGLE, attack: 0.002 });
      const partials: Array<[number, number, number]> = [
        [186, 0.11, 0.28], [194, 0.07, 0.32], [312, 0.09, 0.22],
        [478, 0.06, 0.16], [741, 0.035, 0.12], [1124, 0.02, 0.09],
      ];
      for (const [freq, gain, dur] of partials) {
        synthTone(ctx, dest, { type: "sine", from: freq, at: t + 0.004, dur, gain, attack: 0.0015 });
      }
    },
  });

  // ── dźwignia ──
  specs.push({
    name: "lever",
    dur: 0.18,
    build: (ctx, dest, noise) => {
      const t = 0;
      synthHiss(ctx, dest, noise, { at: t, dur: 0.035, gain: SFX_GAIN.LEVER_BANDPASS, type: "bandpass", freq: 980, q: 1.3 });
      synthTone(ctx, dest, { type: "square", from: 420, to: 210, at: t, dur: 0.07, gain: SFX_GAIN.LEVER_SQUARE, attack: 0.001 });
      synthTone(ctx, dest, { type: "sine", from: 96, to: 62, at: t + 0.012, dur: 0.1, gain: SFX_GAIN.LEVER_THUNK, attack: 0.002 });
      synthHiss(ctx, dest, noise, { at: t + 0.03, dur: 0.025, gain: SFX_GAIN.LEVER_TAP, type: "highpass", freq: 3500 });
    },
  });

  // ── moneta ──
  specs.push({
    name: "coin",
    dur: 0.32,
    build: (ctx, dest) => {
      const t = 0;
      synthTone(ctx, dest, { type: "sine", from: 987.77, at: t, dur: 0.1, gain: SFX_GAIN.COIN_TONE_A });
      synthTone(ctx, dest, { type: "sine", from: 1318.51, at: t + 0.08, dur: 0.2, gain: SFX_GAIN.COIN_TONE_B });
      synthTone(ctx, dest, { type: "sine", from: 1975.53, at: t, dur: 0.1, gain: SFX_GAIN.COIN_OCT_A });
      synthTone(ctx, dest, { type: "sine", from: 2637.02, at: t + 0.08, dur: 0.2, gain: SFX_GAIN.COIN_OCT_B });
    },
  });

  return specs;
}

/* ========================================================================== */

interface MusicVoice {
  track: MusicTrack;
  gain: GainNode;
  sources: Set<AudioScheduledSourceNode>;
  stopTicker: (() => void) | null;
  step: number;
  nextTime: number;
  stepDur: number;
  loopSteps: number;
}

type ToneOpts = SynthTone & { voice?: MusicVoice; dest?: AudioNode | null };
type HissOpts = SynthHiss & { voice?: MusicVoice; dest?: AudioNode | null };

function createTicker(intervalMs: number, cb: () => void): () => void {
  try {
    const src = `let id=null;onmessage=(e)=>{if(e.data>0){clearInterval(id);id=setInterval(()=>postMessage(0),e.data);}else{clearInterval(id);id=null;}};`;
    const url = URL.createObjectURL(new Blob([src], { type: "application/javascript" }));
    const worker = new Worker(url);
    worker.onmessage = () => cb();
    worker.postMessage(intervalMs);
    return () => {
      try { worker.postMessage(0); worker.terminate(); } catch {}
      try { URL.revokeObjectURL(url); } catch {}
    };
  } catch {
    const id = setInterval(cb, intervalMs);
    return () => clearInterval(id);
  }
}

function makeCurve(n: number, fn: (x: number) => number): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = fn(x);
  }
  return curve;
}

function holdParam(param: AudioParam, t: number) {
  const p = param as AudioParam & { cancelAndHoldAtTime?: (t: number) => void };
  if (typeof p.cancelAndHoldAtTime === "function") {
    try { p.cancelAndHoldAtTime(t); return; } catch {}
  }
  const current = param.value;
  try {
    param.cancelScheduledValues(t);
    param.setValueAtTime(current, t);
  } catch {}
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private clipCurve: Float32Array<ArrayBuffer> | null = null;

  /** Wypalone próbki — klucz → gotowy AudioBuffer. */
  private baked = new Map<BakedName, AudioBuffer>();
  private bakePromise: Promise<void> | null = null;
  private bakeDone = false;

  private unlocked = false;
  private stalled = false;
  private watchdog: number | null = null;

  private muted = true;
  private sfxEnabled = true;
  private musicEnabled = true;
  private pageHidden = false;

  private desiredTrack: MusicTrack | null = null;
  private voice: MusicVoice | null = null;

  private lastBonkAt = 0;

  private sfxSources = new Map<AudioScheduledSourceNode, () => void>();
  private stats = {
    sfx: 0, stolen: 0, missedSteps: 0, bakedHits: 0, liveHits: 0,
  };

  private getClipCurve(): Float32Array<ArrayBuffer> {
    if (!this.clipCurve) {
      const k = CLIP_KNEE;
      const c = CLIP_CEILING;
      this.clipCurve = makeCurve(8192, (x) => {
        const ax = Math.abs(x);
        if (ax <= k) return x;
        const over = (ax - k) / (c - k);
        const y = k + (c - k) * Math.tanh(over);
        return Math.sign(x) * y;
      });
    }
    return this.clipCurve;
  }

  private buildGraph(): AudioContext | null {
    // headless envs (node smoke tests) have no audio — the engine stays a no-op
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    let ctx: AudioContext;
    try {
      ctx = new AudioCtx({ latencyHint: IS_MOBILE ? "playback" : LATENCY_HINT });
    } catch {
      try { ctx = new AudioCtx(); } catch { return null; }
    }

    const sfx = ctx.createGain();
    sfx.gain.value = this.sfxEnabled ? SFX_BUS_LEVEL : 0;
    const music = ctx.createGain();
    music.gain.value = this.musicEnabled ? MUSIC_BUS_LEVEL : 0;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : MASTER_LEVEL;

    const hp1 = ctx.createBiquadFilter();
    hp1.type = "highpass";
    hp1.frequency.value = SUM_HPF_HZ;
    hp1.Q.value = BUTTERWORTH_Q1;

    const hp2 = ctx.createBiquadFilter();
    hp2.type = "highpass";
    hp2.frequency.value = SUM_HPF_HZ;
    hp2.Q.value = BUTTERWORTH_Q2;

    const lpHz = Math.min(SUM_LPF_HZ, ctx.sampleRate * 0.45);
    const useLp = lpHz < ctx.sampleRate * 0.42;

    const clipper = ctx.createWaveShaper();
    clipper.curve = this.getClipCurve();
    clipper.oversample = CLIP_OVERSAMPLE;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = LIMITER_THRESHOLD_DB;
    limiter.knee.value = LIMITER_KNEE_DB;
    limiter.ratio.value = 20;
    limiter.attack.value = LIMITER_ATTACK;
    limiter.release.value = LIMITER_RELEASE;

    sfx.connect(master);
    music.connect(master);

    const chain: AudioNode[] = [master, hp1, hp2];
    if (useLp) {
      const lp1 = ctx.createBiquadFilter();
      lp1.type = "lowpass";
      lp1.frequency.value = lpHz;
      lp1.Q.value = BUTTERWORTH_Q1;
      const lp2 = ctx.createBiquadFilter();
      lp2.type = "lowpass";
      lp2.frequency.value = lpHz;
      lp2.Q.value = BUTTERWORTH_Q2;
      chain.push(lp1, lp2);
    }
    chain.push(clipper, limiter);

    for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);
    limiter.connect(ctx.destination);

    this.ctx = ctx;
    this.master = master;
    this.sfxBus = sfx;
    this.musicBus = music;
    this.noiseBuf = null;
    this.unlocked = false;

    // Próbki są związane z sampleRate kontekstu — wypalamy od nowa.
    this.baked.clear();
    this.bakePromise = null;
    this.bakeDone = false;

    this.noise();
    return ctx;
  }

  /* ------------------------- WYPALANIE PRÓBEK ---------------------------- */

  /**
   * Render offline: ten sam patch, ale liczony raz, poza wątkiem audio.
   * Wynik trafia do AudioBuffer, więc w grze zostaje sam odczyt pamięci.
   */
  private async bakeAll(): Promise<void> {
    if (this.bakeDone) return;
    if (this.bakePromise) return this.bakePromise;
    const ctx = this.ctx;
    if (!ctx) return;

    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;
    if (!OfflineCtx) {
      // Brak OfflineAudioContext → zostajemy na syntezie na żywo.
      this.bakeDone = false;
      return;
    }

    const sampleRate = ctx.sampleRate;
    const specs = buildBakeSpecs();

    this.bakePromise = (async () => {
      for (const spec of specs) {
        try {
          const frames = Math.max(1, Math.ceil((spec.dur + 0.05) * sampleRate));
          const off = new OfflineCtx(1, frames, sampleRate);
          const noise = makeNoiseBuffer(off, 0.5);
          const out = off.createGain();
          out.gain.value = 1;
          out.connect(off.destination);
          spec.build(off, out, noise);
          const rendered = await off.startRendering();
          this.baked.set(spec.name, rendered);
        } catch {
          // Pojedyncza próbka się nie udała — ten efekt poleci na żywo.
        }
      }
      this.bakeDone = this.baked.size > 0;
    })();

    return this.bakePromise;
  }

  /**
   * Odtworzenie wypalonej próbki: BufferSource → Gain → dest.
   * To jest CAŁY koszt efektu — dwa węzły i jedna obwiednia.
   */
  private playBaked(
    name: BakedName,
    gain: number,
    dest?: AudioNode | null,
    rate = 1,
    at?: number,
  ): boolean {
    const ctx = this.ctx;
    const buf = this.baked.get(name);
    const target = dest ?? this.sfxBus;
    if (!ctx || !buf || !target) return false;
    const when = Math.max(at ?? this.now(ctx), ctx.currentTime + SFX_LEAD);
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      if (rate !== 1) src.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(target);
      src.start(when);
      this.budgetSfx(src, this.fadeStopper(g, [src]));
      this.retire(src, [g]);
      this.stats.bakedHits++;
      return true;
    } catch {
      return false;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx && this.ctx.state !== "closed") return this.ctx;
    this.forgetVoice();
    return this.buildGraph();
  }

  private kick(ctx: AudioContext) {
    if (ctx.state === "running") return;
    try { void ctx.resume().catch(() => {}); } catch {}
  }

  private rebuildContext() {
    const old = this.ctx;
    this.forgetVoice();
    this.sfxSources.clear();
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.noiseBuf = null;
    this.unlocked = false;
    if (old) {
      try { void old.close().catch(() => {}); } catch {}
    }
    const ctx = this.buildGraph();
    if (!ctx) return;
    this.kick(ctx);
    this.unlock();
    void this.bakeAll();
    this.syncMusic();
  }

  private armWatchdog() {
    if (this.watchdog !== null) {
      clearTimeout(this.watchdog);
      this.watchdog = null;
    }
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime;
    this.watchdog = window.setTimeout(() => {
      this.watchdog = null;
      if (this.muted || this.pageHidden || this.ctx !== ctx) return;
      const alive = ctx.state === "running" && ctx.currentTime > t0 + 0.05;
      if (!alive) this.stalled = true;
    }, WATCHDOG_MS);
  }

  private unlock() {
    const ctx = this.ctx;
    if (!ctx || this.unlocked) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      src.connect(ctx.destination);
      src.start(0);
      src.onended = () => { try { src.disconnect(); } catch {} };
      this.unlocked = true;
    } catch {}
    if (IOS_PLAYBACK_SESSION) {
      try {
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (session && session.type !== "playback") session.type = "playback";
      } catch {}
    }
  }

  private noise(): AudioBuffer | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    if (!this.noiseBuf) this.noiseBuf = makeNoiseBuffer(ctx, 0.5);
    return this.noiseBuf;
  }

  private ramp(node: GainNode | null, target: number, dur: number) {
    const ctx = this.ctx;
    if (!ctx || !node) return;
    const t = ctx.currentTime;
    try {
      node.gain.cancelScheduledValues(t);
      node.gain.setValueAtTime(node.gain.value, t);
      node.gain.linearRampToValueAtTime(target, t + dur);
    } catch {
      node.gain.value = target;
    }
  }

  private sfxCtx(): AudioContext | null {
    if (this.muted || !this.sfxEnabled) return null;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return null;
    return ctx;
  }

  private now(ctx: AudioContext): number {
    return ctx.currentTime + SFX_LEAD;
  }

  private musicDest(voice: MusicVoice): AudioNode | null {
    return voice.gain ?? this.musicBus;
  }

  /* --------------------------- budżet SFX -------------------------------- */

  private fadeStopper(env: GainNode | null, srcs: AudioScheduledSourceNode[]): () => void {
    return () => {
      const ctx = this.ctx;
      if (!ctx) return;
      const t = ctx.currentTime;
      if (env) {
        try {
          holdParam(env.gain, t);
          const from = Math.max(0.0001, env.gain.value);
          env.gain.setValueAtTime(from, t);
          env.gain.linearRampToValueAtTime(0, t + STEAL_FADE);
        } catch {}
      }
      for (const s of srcs) {
        try { s.stop(t + STEAL_FADE + 0.006); } catch {}
      }
    };
  }

  private retire(src: AudioScheduledSourceNode, nodes: AudioNode[]) {
    src.onended = () => {
      try { src.disconnect(); } catch {}
      for (const n of nodes) {
        try { n.disconnect(); } catch {}
      }
      this.sfxSources.delete(src);
      this.stats.sfx = this.sfxSources.size;
    };
  }

  private budgetSfx(src: AudioScheduledSourceNode, stopper: () => void) {
    while (this.sfxSources.size >= MAX_SFX_SOURCES) {
      const first = this.sfxSources.entries().next().value as
        | [AudioScheduledSourceNode, () => void]
        | undefined;
      if (!first) break;
      const [oldSrc, oldStop] = first;
      this.sfxSources.delete(oldSrc);
      try { oldStop(); } catch {}
      this.stats.stolen++;
    }
    this.sfxSources.set(src, stopper);
    this.stats.sfx = this.sfxSources.size;
  }

  private track(
    voice: MusicVoice | undefined,
    src: AudioScheduledSourceNode,
    nodes: AudioNode[],
    env: GainNode | null,
  ) {
    if (voice) {
      voice.sources.add(src);
      const prev = src.onended;
      src.onended = (ev) => {
        voice.sources.delete(src);
        try { src.disconnect(); } catch {}
        for (const n of nodes) {
          try { n.disconnect(); } catch {}
        }
        if (typeof prev === "function") prev.call(src, ev as Event);
      };
      return;
    }
    this.budgetSfx(src, this.fadeStopper(env, [src]));
    this.retire(src, nodes);
  }

  /* ------------------------------ synteza -------------------------------- */

  private tone(o: ToneOpts) {
    const ctx = this.ctx;
    const dest = o.dest ?? (o.voice ? this.musicDest(o.voice) : this.sfxBus);
    if (!ctx || !dest) return;
    const at = Math.max(o.at, ctx.currentTime + SFX_LEAD);
    const { src, env } = synthTone(ctx, dest, { ...o, at });
    if (!o.voice) this.stats.liveHits++;
    this.track(o.voice, src, [env], env);
  }

  private hiss(o: HissOpts) {
    const ctx = this.ctx;
    const buf = this.noise();
    const dest = o.dest ?? (o.voice ? this.musicDest(o.voice) : this.sfxBus);
    if (!ctx || !buf || !dest) return;
    const at = Math.max(o.at, ctx.currentTime + SFX_LEAD);
    const { src, env, filter } = synthHiss(ctx, dest, buf, { ...o, at });
    if (!o.voice) this.stats.liveHits++;
    this.track(o.voice, src, [filter, env], env);
  }

  /* ============================== API: stan ============================== */

  public setMuted(muted: boolean) {
    if (muted === this.muted) {
      if (!muted) this.resume(true);
      return;
    }
    this.muted = muted;
    if (!muted) this.wakeInGesture();
    this.ramp(this.master, muted ? 0 : MASTER_LEVEL, 0.06);
    this.syncMusic();
  }

  private wakeInGesture() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.stalled) {
      this.stalled = false;
      this.rebuildContext();
    } else {
      this.kick(ctx);
      this.unlock();
    }
    void this.preload();
    this.armWatchdog();
  }

  public isMuted(): boolean { return this.muted; }

  public setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
    this.ramp(this.sfxBus, enabled ? SFX_BUS_LEVEL : 0, 0.03);
  }

  public isSfxEnabled(): boolean { return this.sfxEnabled; }

  public setMusicEnabled(enabled: boolean) {
    if (enabled === this.musicEnabled) return;
    this.musicEnabled = enabled;
    this.ramp(this.musicBus, enabled ? MUSIC_BUS_LEVEL : 0, 0.08);
    this.syncMusic();
  }

  public isMusicEnabled(): boolean { return this.musicEnabled; }

  public resume(inGesture = false) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.stalled && inGesture) {
      this.stalled = false;
      this.rebuildContext();
      this.armWatchdog();
      return;
    }
    this.kick(ctx);
    if (inGesture) this.unlock();
  }

  public setPageHidden(hidden: boolean) {
    if (hidden === this.pageHidden) return;
    this.pageHidden = hidden;
    this.syncMusic();
    if (!hidden) this.resume(false);
  }

  public async preload(): Promise<void> {
    this.noise();
    this.getClipCurve();
    await this.bakeAll();
  }

  /* ======================= EFEKTY — BRZMIENIE BEZ ZMIAN ================== */

  public playCoin() {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    if (this.playBaked("coin", 1)) return;
    try {
      const t = this.now(ctx);
      this.tone({ type: "sine", from: 987.77, at: t, dur: 0.1, gain: SFX_GAIN.COIN_TONE_A });
      this.tone({ type: "sine", from: 1318.51, at: t + 0.08, dur: 0.2, gain: SFX_GAIN.COIN_TONE_B });
      this.tone({ type: "sine", from: 1975.53, at: t, dur: 0.1, gain: SFX_GAIN.COIN_OCT_A });
      this.tone({ type: "sine", from: 2637.02, at: t + 0.08, dur: 0.2, gain: SFX_GAIN.COIN_OCT_B });
    } catch {}
  }

  public playBonk() {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBonkAt < 90) return;
    this.lastBonkAt = nowMs;
    if (this.playBaked("bonk", 1)) return;
    try {
      const t = this.now(ctx);
      this.hiss({ at: t, dur: 0.018, gain: SFX_GAIN.BONK_STICK, type: "bandpass", freq: 2400, q: 1.1 });
      this.hiss({ at: t, dur: 0.04, gain: SFX_GAIN.BONK_BODY_TAP, type: "lowpass", freq: 380 });
      this.tone({ type: "sine", from: 118, to: 78, at: t, dur: 0.22, gain: SFX_GAIN.BONK_BODY_LOW, attack: 0.002 });
      this.tone({ type: "triangle", from: 92, to: 70, at: t, dur: 0.16, gain: SFX_GAIN.BONK_BODY_TRIANGLE, attack: 0.002 });
      const partials: Array<[number, number, number]> = [
        [186, 0.11, 0.28], [194, 0.07, 0.32], [312, 0.09, 0.22],
        [478, 0.06, 0.16], [741, 0.035, 0.12], [1124, 0.02, 0.09],
      ];
      for (const [freq, gain, dur] of partials) {
        this.tone({ type: "sine", from: freq, at: t + 0.004, dur, gain, attack: 0.0015 });
      }
    } catch {}
  }

  public playLever() {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    if (this.playBaked("lever", 1)) return;
    try {
      const t = this.now(ctx);
      this.hiss({ at: t, dur: 0.035, gain: SFX_GAIN.LEVER_BANDPASS, type: "bandpass", freq: 980, q: 1.3 });
      this.tone({ type: "square", from: 420, to: 210, at: t, dur: 0.07, gain: SFX_GAIN.LEVER_SQUARE, attack: 0.001 });
      this.tone({ type: "sine", from: 96, to: 62, at: t + 0.012, dur: 0.1, gain: SFX_GAIN.LEVER_THUNK, attack: 0.002 });
      this.hiss({ at: t + 0.03, dur: 0.025, gain: SFX_GAIN.LEVER_TAP, type: "highpass", freq: 3500 });
    } catch {}
  }

  /* ====================== MELODIE — BRZMIENIE BEZ ZMIAN ================== */

  public playMusic(track: MusicTrack) {
    this.desiredTrack = track;
    this.syncMusic();
  }

  public stopMusic() {
    this.desiredTrack = null;
    this.syncMusic();
  }

  /** Czy pętla muzyki ma aktywny głos (facade `music.isPlaying`). */
  public isMusicPlaying(): boolean { return this.voice !== null; }

  private syncMusic() {
    const want = !this.muted && this.musicEnabled && !this.pageHidden ? this.desiredTrack : null;
    const have = this.voice ? this.voice.track : null;
    if (have === want) return;

    if (this.voice) {
      this.killVoice(this.voice, want ? TRACK_SWITCH_FADE : TRACK_STOP_FADE);
      this.voice = null;
    }
    if (!want) return;

    const ctx = this.ctx;
    if (!ctx || ctx.state === "closed" || !this.musicBus) return;

    const voiceGain = ctx.createGain();
    const t = ctx.currentTime;
    const targetLevel = MUSIC_MENU_LEVEL;

    voiceGain.gain.setValueAtTime(0.0001, t);
    voiceGain.gain.exponentialRampToValueAtTime(targetLevel, t + 0.18);
    voiceGain.connect(this.musicBus);

    const bpm = 94;
    const chords = MENU_CHORDS;
    const voice: MusicVoice = {
      track: want,
      gain: voiceGain,
      sources: new Set(),
      stopTicker: null,
      step: 0,
      nextTime: t + 0.06,
      stepDur: 60 / bpm / 4,
      loopSteps: chords.length * 16,
    };
    this.voice = voice;
    this.pump(voice);
    voice.stopTicker = createTicker(PUMP_INTERVAL, () => this.pump(voice));
  }

  private killVoice(voice: MusicVoice, fade: number) {
    voice.stopTicker?.();
    voice.stopTicker = null;
    const ctx = this.ctx;
    if (!ctx || ctx.state === "closed") return;
    const t = ctx.currentTime;
    const g = voice.gain.gain;
    try {
      holdParam(g, t);
      g.setValueAtTime(Math.max(0.0001, g.value), t);
      g.exponentialRampToValueAtTime(0.0001, t + fade);
      g.linearRampToValueAtTime(0, t + fade + 0.01);
    } catch {}
    voice.sources.forEach((s) => {
      try { s.stop(t + fade + 0.03); } catch {}
    });
    voice.sources.clear();
    setTimeout(() => {
      try { voice.gain.disconnect(); } catch {}
    }, (fade + 0.15) * 1000);
  }

  private forgetVoice() {
    if (!this.voice) return;
    this.voice.stopTicker?.();
    this.voice = null;
  }

  private pump(voice: MusicVoice) {
    const ctx = this.ctx;
    if (!ctx || this.voice !== voice) return;
    const now = ctx.currentTime;

    if (voice.nextTime < now - 0.05) {
      const missed = Math.ceil((now - voice.nextTime) / voice.stepDur);
      voice.step = (voice.step + missed) % voice.loopSteps;
      voice.nextTime = now + 0.02;
      this.stats.missedSteps += missed;
    }
    while (voice.nextTime < now + LOOKAHEAD) {
      this.scheduleStep(voice, voice.step, voice.nextTime);
      voice.nextTime += voice.stepDur;
      voice.step = (voice.step + 1) % voice.loopSteps;
    }
  }

  /* ----------------------- instrumenty ----------------------------------- */

  private drumKick(at: number, gain: number, voice: MusicVoice) {
    this.tone({ type: "sine", from: 120, at, dur: 0.16, gain, attack: 0.002, voice });
    this.hiss({ at, dur: 0.012, gain: gain * 0.35, type: "lowpass", freq: 900, voice });
  }

  private drumRim(at: number, gain: number, voice: MusicVoice) {
    this.hiss({ at, dur: 0.028, gain, type: "bandpass", freq: 1900, q: 4, voice });
    this.tone({ type: "triangle", from: 720, to: 500, at, dur: 0.035, gain: gain * 0.7, attack: 0.001, voice });
  }

  private drumHat(at: number, gain: number, voice: MusicVoice, open = false) {
    this.hiss({ at, dur: open ? 0.14 : 0.025, gain, type: "highpass", freq: 8000, voice });
  }

  private skankChord(chord: number[], at: number, gain: number, voice: MusicVoice, dur: number) {
    for (const n of chord.slice(0, 3)) {
      this.tone({ type: "triangle", from: midi(n + 12), at, dur, gain, attack: 0.004, voice });
    }
  }

  private bassNote(note: number, at: number, dur: number, gain: number, voice: MusicVoice) {
    const f = midi(note);
    this.tone({ type: "sine", from: f, at, dur, gain, attack: 0.012, voice });
    this.tone({ type: "triangle", from: f, at, dur: dur * 0.6, gain: gain * 0.25, attack: 0.012, voice });
  }

  /* ----------------------------- scheduler ------------------------------- */

  private scheduleStep(voice: MusicVoice, step: number, at: number) {
    const bar = Math.floor(step / 16) % MENU_CHORDS.length;
    const inBar = step % 16;
    const loopStep = step % STEPS_PER_LOOP;
    const loopBar = Math.floor(loopStep / 16);
    const chord = MENU_CHORDS[bar];
    const sd = voice.stepDur;
    this.scheduleMenuStep(voice, chord, bar, inBar, loopBar, loopStep, at, sd);
  }

  private scheduleMenuStep(
    voice: MusicVoice,
    chord: number[],
    bar: number,
    inBar: number,
    loopBar: number,
    loopStep: number,
    at: number,
    sd: number,
  ) {
    const root = chord[0];

    if (inBar === 8) {
      this.drumKick(at, MUSIC_GAIN.MENU_KICK, voice);
      this.drumRim(at, MUSIC_GAIN.MENU_RIM, voice);
    }
    if (loopBar === 3 && inBar === 14) this.drumKick(at, MUSIC_GAIN.MENU_KICK * 0.6, voice);
    if ((loopBar === 1 || loopBar === 3) && inBar === 14) this.drumRim(at, MUSIC_GAIN.MENU_RIM * 0.4, voice);
    if (inBar % 2 === 0) this.drumHat(at, MUSIC_GAIN.MENU_HAT, voice);
    else this.drumHat(at, MUSIC_GAIN.MENU_HAT * 0.4, voice);
    if (loopBar === 3 && inBar === 14) this.drumHat(at, MUSIC_GAIN.MENU_OPENHAT, voice, true);

    if (inBar % 4 === 2) {
      this.skankChord(chord, at, MUSIC_GAIN.MENU_SKANK, voice, sd * 0.9);
      this.skankChord(chord, at + 3 * sd, MUSIC_GAIN.MENU_SKANK * MUSIC_GAIN.MENU_ECHO, voice, sd * 0.8);
    }

    for (const [s, iv, len] of MENU_BASS_PATTERNS[loopBar]) {
      if (s === inBar) this.bassNote(root - 12 + iv, at, len * sd * 0.92, MUSIC_GAIN.MENU_BASS, voice);
    }

    const leadGain = MUSIC_GAIN.MENU_LEAD * (bar >= 4 ? 0.7 : 1);
    for (const [s, note, len] of MENU_LEAD) {
      if (s !== loopStep) continue;
      const dur = len * sd * 0.95;
      this.tone({ type: "triangle", from: midi(note), at, dur, gain: leadGain, attack: 0.03, voice });
      this.tone({ type: "sine", from: midi(note - 12), at, dur, gain: leadGain * 0.45, attack: 0.03, voice });
    }
  }
}

export const soundEngine = new SoundEngine();
export type { SoundEngine };

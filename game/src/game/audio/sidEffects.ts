import { WebSid6581Core, type SidProfile } from './webSid6581Core'
import {
  ORIGINAL_GAMEPLAY_SID_EFFECTS,
  ORIGINAL_TRAIN_LOOP_FILTER_PATTERN,
  TRAIN_LOOP_PLAYBACK_HZ,
  TRAIN_AMBIENT_GAIN_PER_RESERVATION,
  trainAmbientGainForCount,
  type SidEffectId,
} from './sidEffectsData'

const SID_CLOCK_HZ = 50
const SID_RELEASE_TAIL_FRAMES = 36
const TRAIN_FRAMES_PER_CHUNK = 2
const TRAIN_CHUNK_SECONDS = TRAIN_FRAMES_PER_CHUNK / TRAIN_LOOP_PLAYBACK_HZ
const TRAIN_LOOKAHEAD_SECONDS = 0.12
const TRAIN_SCHEDULER_INTERVAL_MS = 50
const SILENT_PSID = (() => {
  // A tiny Locomotion-independent PSID image with inert init/play RTS routines.
  // WebSid needs a running player clock; the original driver writes the SID
  // registers directly from its audited per-frame trace below.
  const bytes = new Uint8Array(126)
  bytes.set([0x50, 0x53, 0x49, 0x44, 0x00, 0x02, 0x00, 0x7c, 0x10, 0x00, 0x10, 0x00, 0x10, 0x01, 0x00, 0x01, 0x00, 0x01])
  bytes[0x7c] = 0x60 // RTS at init $1000
  bytes[0x7d] = 0x60 // RTS at play $1001
  return bytes
})()

/** Renders the original gameplay driver's SID register writes through WebSid. */
class SidEffectsPlayer {
  private context: AudioContext | null = null
  private gain: GainNode | null = null
  private core: WebSid6581Core | null = null
  private corePromise: Promise<void> | null = null
  private trainWorker: Worker | null = null
  private trainWorkerReady = false
  private trainPendingChunks = 0
  private trainGeneration = 0
  private profile: SidProfile = '6581-r2'
  private enabled = false
  private pageHidden = false
  private pendingEffect: SidEffectId | null = null
  private effectSources = new Map<AudioBufferSourceNode, GainNode>()
  private trainGain: GainNode | null = null
  private trainSources = new Set<AudioBufferSourceNode>()
  private trainTimer: number | null = null
  private nextTrainChunkTime = 0
  private trainFadeInPending = false
  private trainCount = 0

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (this.context) return this.context
    const AudioCtx = window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    const context = new AudioCtx()
    const gain = context.createGain()
    gain.gain.value = 0.85
    gain.connect(context.destination)
    const trainGain = context.createGain()
    trainGain.gain.value = 0
    trainGain.connect(gain)
    this.context = context
    this.gain = gain
    this.trainGain = trainGain
    this.loadCore(context.sampleRate)
    return context
  }

  private loadCore(sampleRate: number): void {
    if (this.core || this.corePromise) return
    this.corePromise = WebSid6581Core.create(
      sampleRate,
      SILENT_PSID,
      Math.max(1, Math.round(sampleRate / SID_CLOCK_HZ)),
    ).then((core) => {
      this.core = core
      this.corePromise = null
      core.setProfile(this.profile)
      core.selectSubtune(1)
      core.startManual()
      if (this.enabled && !this.pageHidden && this.pendingEffect !== null) {
        const effect = this.pendingEffect
        this.pendingEffect = null
        this.play(effect)
      }
    }).catch((error: unknown) => {
      this.corePromise = null
      console.error('[Locomotion SID] Failed to initialize the original gameplay SID effects:', error)
    })
  }

  private ensureTrainWorker(sampleRate: number): void {
    // SID sample generation stays on a worker so the source-rate PAL train
    // stream never competes with the canvas/game loop on the UI thread.
    if (this.trainWorker || typeof Worker === 'undefined') return
    try {
      const worker = new Worker(new URL('./sidTrainWorker.ts', import.meta.url), { type: 'module' })
      this.trainWorker = worker
      worker.onmessage = (event: MessageEvent<{ type: string; generation?: number; pcm?: ArrayBuffer; message?: string }>) => {
        const message = event.data
        if (message.type === 'ready') {
          this.trainWorkerReady = true
          if (this.enabled && !this.pageHidden && this.trainCount > 0) this.startTrainLoop()
          return
        }
        if (message.type === 'error') {
          console.error('[Locomotion SID] Train-loop worker failed:', message.message)
          this.stopTrainLoop()
          return
        }
        if (message.type !== 'chunk' || !message.pcm || message.generation !== this.trainGeneration) return
        this.trainPendingChunks = Math.max(0, this.trainPendingChunks - 1)
        if (!this.enabled || this.pageHidden || this.trainCount <= 0 || !this.context) return

        const context = this.context
        const pcm = new Float32Array(message.pcm)
        const buffer = context.createBuffer(1, pcm.length, context.sampleRate)
        buffer.getChannelData(0).set(pcm)
        const source = context.createBufferSource()
        source.buffer = buffer
        source.connect(this.trainGain!)
        this.trainSources.add(source)
        source.onended = () => {
          this.trainSources.delete(source)
          try { source.disconnect() } catch { /* already disconnected */ }
        }
        const now = context.currentTime
        if (this.nextTrainChunkTime < now - 0.025) this.nextTrainChunkTime = now + 0.02
        const startAt = Math.max(now + 0.005, this.nextTrainChunkTime)
        if (this.trainFadeInPending && this.trainGain) {
          const trainGain = this.trainGain.gain
          trainGain.cancelScheduledValues(startAt)
          trainGain.setValueAtTime(0, startAt)
          trainGain.linearRampToValueAtTime(trainAmbientGainForCount(this.trainCount), startAt + 0.045)
          this.trainFadeInPending = false
        }
        source.start(startAt)
        this.nextTrainChunkTime = startAt + pcm.length / context.sampleRate
        this.fillTrainQueue()
      }
      worker.onerror = (error) => {
        console.error('[Locomotion SID] Train-loop worker crashed:', error.message)
        this.stopTrainLoop()
        this.trainWorkerReady = false
        worker.terminate()
        if (this.trainWorker === worker) this.trainWorker = null
      }
      worker.postMessage({ type: 'init', sampleRate, profile: this.profile })
    } catch (error) {
      console.error('[Locomotion SID] Could not create the train-loop worker:', error)
    }
  }

  private stopSource(): void {
    const context = this.context
    if (!context || this.effectSources.size === 0) return
    const now = context.currentTime
    for (const [source, voiceGain] of this.effectSources) {
      voiceGain.gain.cancelScheduledValues(now)
      voiceGain.gain.setValueAtTime(voiceGain.gain.value, now)
      voiceGain.gain.linearRampToValueAtTime(0, now + 0.008)
      try { source.stop(now + 0.012) } catch { /* already ended */ }
    }
  }

  private rampTrainGain(target: number, duration = 0.045): void {
    const context = this.context
    const param = this.trainGain?.gain
    if (!context || !param) return
    const now = context.currentTime
    param.cancelAndHoldAtTime(now)
    param.linearRampToValueAtTime(target, now + duration)
  }

  private stopTrainLoop(): void {
    const context = this.context
    const now = context?.currentTime ?? 0
    if (this.trainTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.trainTimer)
      this.trainTimer = null
    }
    this.trainGeneration++
    this.trainPendingChunks = 0
    this.nextTrainChunkTime = 0
    this.trainFadeInPending = false
    const gain = this.trainGain?.gain
    if (gain && context) {
      gain.cancelAndHoldAtTime(now)
      gain.linearRampToValueAtTime(0, now + 0.012)
    }
    for (const source of this.trainSources) {
      source.onended = () => { try { source.disconnect() } catch { /* already disconnected */ } }
      try { source.stop(now + 0.015) } catch { /* already ended */ }
    }
    this.trainSources.clear()
  }

  private startTrainLoop(): void {
    const context = this.context
    const gain = this.trainGain
    if (!context || !gain || context.state !== 'running' || !this.enabled || this.pageHidden || this.trainCount <= 0) return
    if (!this.trainWorker) this.ensureTrainWorker(context.sampleRate)
    if (!this.trainWorker || !this.trainWorkerReady) return
    if (this.trainTimer !== null) return

    this.trainGeneration++
    this.trainPendingChunks = 0
    this.nextTrainChunkTime = context.currentTime + 0.02
    this.trainWorker.postMessage({ type: 'count', count: this.trainCount })
    this.fillTrainQueue()
    this.trainTimer = window.setInterval(() => this.fillTrainQueue(), TRAIN_SCHEDULER_INTERVAL_MS)

    const now = context.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(0, now)
    // Begin the fade at the first PCM buffer's exact start time, not before
    // the worker has produced it (which left the first chunk already audible).
    this.trainFadeInPending = true
  }

  private fillTrainQueue(): void {
    const context = this.context
    const worker = this.trainWorker
    if (!context || !worker || !this.trainWorkerReady || context.state !== 'running' || !this.enabled || this.pageHidden || this.trainCount <= 0) return

    const chunkDuration = TRAIN_CHUNK_SECONDS
    const now = context.currentTime
    let queuedUntil = this.nextTrainChunkTime + this.trainPendingChunks * chunkDuration
    while (queuedUntil < now + TRAIN_LOOKAHEAD_SECONDS && this.trainPendingChunks < 4) {
      worker.postMessage({ type: 'render', generation: this.trainGeneration })
      this.trainPendingChunks++
      queuedUntil += chunkDuration
    }
  }

  private renderEffect(effect: SidEffectId): Float32Array {
    const context = this.context!
    const core = this.core!
    const writes = ORIGINAL_GAMEPLAY_SID_EFFECTS[effect]
    const lastFrame = writes[writes.length - 1][0]
    const samplesPerFrame = Math.max(1, Math.round(context.sampleRate / SID_CLOCK_HZ))
    const pcm = new Float32Array((lastFrame + 1 + SID_RELEASE_TAIL_FRAMES) * samplesPerFrame)

    // Recreate the original driver's known SID startup register state. The
    // instrument lanes then write only the same voice-2/voice-3 registers as
    // the original $7E5F player; voice 1's traffic loop is not part of an SFX.
    for (let register = 0; register < 25; register++) core.writeRegister(register, 0)
    core.writeRegister(0x17, 0xa1) // original $D417 routing/resonance
    core.writeRegister(0x18, 0x5f) // original $D418 filter + volume

    let writeIndex = 0
    for (let frame = 0; frame <= lastFrame + SID_RELEASE_TAIL_FRAMES; frame++) {
      while (writeIndex < writes.length && writes[writeIndex][0] === frame) {
        const [, register, value] = writes[writeIndex++]
        core.writeRegister(register, value)
      }
      const start = frame * samplesPerFrame
      core.render(pcm.subarray(start, start + samplesPerFrame))
    }
    return pcm
  }

  public unlockFromUserGesture(): void {
    if (this.pageHidden) return
    const context = this.getAudioContext()
    if (!context) return
    this.ensureTrainWorker(context.sampleRate)
    if (context.state === 'suspended') {
      void context.resume().then(() => {
        if (this.enabled && this.trainCount > 0 && this.trainTimer === null) this.startTrainLoop()
      }).catch(() => {})
    } else if (this.enabled && this.trainCount > 0 && this.trainTimer === null) {
      this.startTrainLoop()
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (!enabled) {
      this.pendingEffect = null
      this.stopSource()
      this.stopTrainLoop()
      this.trainWorker?.postMessage({ type: 'count', count: 0 })
    } else if (this.trainCount > 0 && this.context?.state === 'running' && this.trainTimer === null) {
      this.startTrainLoop()
    }
  }

  public setProfile(profile: SidProfile): void {
    if (this.profile === profile) return
    this.profile = profile
    this.core?.setProfile(profile)
    this.trainWorker?.postMessage({ type: 'profile', profile })
    if (this.trainCount > 0 && this.enabled) {
      this.stopTrainLoop()
      if (this.context?.state === 'running') this.startTrainLoop()
    }
  }

  public setTrainCount(count: number): void {
    const next = Math.max(0, Math.min(15, Math.floor(count)))
    if (next === this.trainCount) return
    this.trainCount = next
    if (!this.enabled || this.pageHidden) return
    if (next === 0) {
      this.stopTrainLoop()
      this.trainWorker?.postMessage({ type: 'count', count: 0 })
      return
    }
    this.trainWorker?.postMessage({ type: 'count', count: next })
    if (this.trainTimer !== null && !this.trainFadeInPending) {
      this.rampTrainGain(trainAmbientGainForCount(next))
    }
    if (this.trainTimer === null && this.context?.state === 'running') this.startTrainLoop()
  }

  public play(effect: SidEffectId): void {
    if (!this.enabled || this.pageHidden) return
    const context = this.getAudioContext()
    if (!context || context.state !== 'running') return
    if (!this.core) {
      this.pendingEffect = effect
      this.loadCore(context.sampleRate)
      return
    }

    this.stopSource()
    const pcm = this.renderEffect(effect)
    const buffer = context.createBuffer(1, pcm.length, context.sampleRate)
    buffer.getChannelData(0).set(pcm)
    const source = context.createBufferSource()
    source.buffer = buffer
    const voiceGain = context.createGain()
    voiceGain.gain.value = 1
    voiceGain.connect(this.gain!)
    source.connect(voiceGain)
    this.effectSources.set(source, voiceGain)
    source.onended = () => {
      this.effectSources.delete(source)
      try { source.disconnect() } catch { /* already disconnected */ }
      try { voiceGain.disconnect() } catch { /* already disconnected */ }
    }
    // The original mailbox is serviced on the following 50 Hz IRQ tick.
    const startAt = context.currentTime + (1 / SID_CLOCK_HZ) + 0.005
    voiceGain.gain.setValueAtTime(0, startAt)
    voiceGain.gain.linearRampToValueAtTime(1, startAt + 0.004)
    source.start(startAt)
  }

  public setPageHidden(hidden: boolean): void {
    if (this.pageHidden === hidden) return
    this.pageHidden = hidden
    if (hidden) {
      this.pendingEffect = null
      this.stopSource()
      this.stopTrainLoop()
      this.core?.stop()
      if (this.context?.state === 'running') void this.context.suspend().catch(() => {})
    } else if (this.enabled) {
      const context = this.getAudioContext()
      if (context?.state === 'suspended') {
        void context.resume().then(() => {
          this.core?.startManual()
          if (this.trainCount > 0 && this.trainTimer === null) this.startTrainLoop()
        }).catch(() => {})
      } else {
        this.core?.startManual()
        if (this.trainCount > 0 && this.trainTimer === null) this.startTrainLoop()
      }
    }
  }
}

export const sidEffects = new SidEffectsPlayer()

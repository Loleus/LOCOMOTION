import { WebSid6581Core, type SidProfile } from './webSid6581Core'
import {
  ORIGINAL_GAMEPLAY_SID_EFFECTS,
  ORIGINAL_TRAIN_LOOP_FILTER_PATTERN,
  type SidEffectId,
} from './sidEffectsData'

const SID_CLOCK_HZ = 50
const SID_RELEASE_TAIL_FRAMES = 36
const TRAIN_FRAMES_PER_CHUNK = 2
const TRAIN_LOOKAHEAD_SECONDS = 0.12
const TRAIN_SCHEDULER_INTERVAL_MS = 30
const TRAIN_AMBIENT_GAIN = 5.5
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
  private trainCore: WebSid6581Core | null = null
  private trainCorePromise: Promise<void> | null = null
  private profile: SidProfile = '6581-r2'
  private enabled = false
  private pageHidden = false
  private pendingEffect: SidEffectId | null = null
  private source: AudioBufferSourceNode | null = null
  private trainGain: GainNode | null = null
  private trainSources = new Set<AudioBufferSourceNode>()
  private trainTimer: number | null = null
  private nextTrainChunkTime = 0
  private trainFrameIndex = 0
  private trainCount = 0
  private appliedTrainCount = 0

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

  private loadTrainCore(sampleRate: number): void {
    if (this.trainCore || this.trainCorePromise) return
    this.trainCorePromise = WebSid6581Core.create(
      sampleRate,
      SILENT_PSID,
      Math.max(1, Math.round(sampleRate / SID_CLOCK_HZ)),
    ).then((core) => {
      this.trainCore = core
      this.trainCorePromise = null
      core.setProfile(this.profile)
      core.selectSubtune(1)
      core.startManual()
      if (this.enabled && !this.pageHidden && this.trainCount > 0) this.startTrainLoop()
    }).catch((error: unknown) => {
      this.trainCorePromise = null
      console.error('[Locomotion SID] Failed to initialize the original train SID loop:', error)
    })
  }

  private stopSource(): void {
    if (!this.source) return
    this.source.onended = null
    try { this.source.stop() } catch { /* already ended */ }
    try { this.source.disconnect() } catch { /* already disconnected */ }
    this.source = null
  }

  private applyTrainCount(): void {
    const core = this.trainCore
    if (!core || this.trainCount <= 0 || this.trainCount === this.appliedTrainCount) return
    core.writeRegister(0x04, 0x80) // source gates voice 1 off when its level changes
    core.writeRegister(0x06, Math.min(15, this.trainCount) << 4) // $7DD1: $7D06 * 16
    core.writeRegister(0x04, 0x81) // source reopens the triangle voice
    this.appliedTrainCount = this.trainCount
  }

  private renderTrainChunk(): Float32Array {
    const context = this.context!
    const core = this.trainCore!
    const samplesPerFrame = Math.max(1, Math.round(context.sampleRate / SID_CLOCK_HZ))
    const pcm = new Float32Array(TRAIN_FRAMES_PER_CHUNK * samplesPerFrame)

    for (let frame = 0; frame < TRAIN_FRAMES_PER_CHUNK; frame++) {
      const cutoff = ORIGINAL_TRAIN_LOOP_FILTER_PATTERN[this.trainFrameIndex]
      this.trainFrameIndex = (this.trainFrameIndex + 1) % ORIGINAL_TRAIN_LOOP_FILTER_PATTERN.length
      core.writeRegister(0x01, cutoff === 0 ? 0xff : 0x00) // $7DB3 / $7DAB
      core.writeRegister(0x16, cutoff) // $7DB7
      const start = frame * samplesPerFrame
      core.render(pcm.subarray(start, start + samplesPerFrame))
    }
    return pcm
  }

  private stopTrainLoop(): void {
    const context = this.context
    const now = context?.currentTime ?? 0
    if (this.trainTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.trainTimer)
      this.trainTimer = null
    }
    const gain = this.trainGain?.gain
    if (gain && context) {
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(gain.value, now)
      gain.linearRampToValueAtTime(0, now + 0.012)
    }
    for (const source of this.trainSources) {
      source.onended = () => { try { source.disconnect() } catch { /* already disconnected */ } }
      try { source.stop(now + 0.015) } catch { /* already ended */ }
    }
    this.trainSources.clear()
    this.nextTrainChunkTime = 0
    this.trainFrameIndex = 0
    this.appliedTrainCount = 0
  }

  private startTrainLoop(): void {
    const context = this.context
    const core = this.trainCore
    const gain = this.trainGain
    if (!context || context.state !== 'running' || !this.enabled || this.pageHidden || this.trainCount <= 0) return
    if (!core) {
      this.loadTrainCore(context.sampleRate)
      return
    }
    if (this.trainTimer !== null) return

    for (let register = 0; register < 25; register++) core.writeRegister(register, 0)
    core.writeRegister(0x17, 0xa1) // original $D417 routing/resonance
    core.writeRegister(0x18, 0x5f) // original $D418 filter + volume
    core.writeRegister(0x04, 0x80)
    core.writeRegister(0x06, Math.min(15, this.trainCount) << 4)
    core.writeRegister(0x04, 0x81)
    this.appliedTrainCount = this.trainCount
    this.trainFrameIndex = 0
    this.nextTrainChunkTime = context.currentTime + 0.02
    this.scheduleTrainLoop()
    this.trainTimer = window.setInterval(() => this.scheduleTrainLoop(), TRAIN_SCHEDULER_INTERVAL_MS)

    if (gain) {
      const now = context.currentTime
      gain.gain.cancelScheduledValues(now)
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(TRAIN_AMBIENT_GAIN, now + 0.045)
    }
  }

  private scheduleTrainLoop(): void {
    const context = this.context
    const gain = this.trainGain
    if (!context || !gain || !this.trainCore || context.state !== 'running' || !this.enabled || this.pageHidden || this.trainCount <= 0) return

    this.applyTrainCount()
    const now = context.currentTime
    if (this.trainSources.size === 0 || this.nextTrainChunkTime < now - 0.025) {
      this.nextTrainChunkTime = now + 0.02
    }

    const samplesPerFrame = Math.max(1, Math.round(context.sampleRate / SID_CLOCK_HZ))
    const duration = (TRAIN_FRAMES_PER_CHUNK * samplesPerFrame) / context.sampleRate
    let chunks = 0
    while (this.nextTrainChunkTime < now + TRAIN_LOOKAHEAD_SECONDS && chunks < 4) {
      chunks++
      const pcm = this.renderTrainChunk()
      const buffer = context.createBuffer(1, pcm.length, context.sampleRate)
      buffer.getChannelData(0).set(pcm)
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(gain)
      this.trainSources.add(source)
      source.onended = () => {
        this.trainSources.delete(source)
        try { source.disconnect() } catch { /* already disconnected */ }
      }
      const startAt = Math.max(context.currentTime + 0.005, this.nextTrainChunkTime)
      source.start(startAt)
      this.nextTrainChunkTime = startAt + duration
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
    } else if (this.trainCount > 0 && this.context?.state === 'running' && this.trainTimer === null) {
      this.startTrainLoop()
    }
  }

  public setProfile(profile: SidProfile): void {
    if (this.profile === profile) return
    this.profile = profile
    this.core?.setProfile(profile)
    this.trainCore?.setProfile(profile)
    if (this.trainCount > 0 && this.enabled && this.trainCore) {
      this.stopTrainLoop()
      this.startTrainLoop()
    }
  }

  public setTrainCount(count: number): void {
    const next = Math.max(0, Math.min(15, Math.floor(count)))
    if (next === this.trainCount) return
    this.trainCount = next
    if (!this.enabled || this.pageHidden) return
    if (next === 0) {
      this.stopTrainLoop()
      return
    }
    if (this.trainTimer !== null) {
      this.applyTrainCount()
      return
    }
    if (this.context?.state === 'running') this.startTrainLoop()
    else if (this.context) this.loadTrainCore(this.context.sampleRate)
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
    source.connect(this.gain!)
    this.source = source
    source.onended = () => {
      if (this.source === source) this.source = null
      try { source.disconnect() } catch { /* already disconnected */ }
    }
    // The original mailbox is serviced on the following 50 Hz IRQ tick.
    source.start(context.currentTime + (1 / SID_CLOCK_HZ) + 0.005)
  }

  public setPageHidden(hidden: boolean): void {
    if (this.pageHidden === hidden) return
    this.pageHidden = hidden
    if (hidden) {
      this.pendingEffect = null
      this.stopSource()
      this.stopTrainLoop()
      this.core?.stop()
      this.trainCore?.stop()
      if (this.context?.state === 'running') void this.context.suspend().catch(() => {})
    } else if (this.enabled) {
      const context = this.getAudioContext()
      if (context?.state === 'suspended') {
        void context.resume().then(() => {
          this.core?.startManual()
          this.trainCore?.startManual()
          if (this.trainCount > 0 && this.trainTimer === null) this.startTrainLoop()
        }).catch(() => {})
      } else {
        this.core?.startManual()
        this.trainCore?.startManual()
        if (this.trainCount > 0 && this.trainTimer === null) this.startTrainLoop()
      }
    }
  }
}

export const sidEffects = new SidEffectsPlayer()

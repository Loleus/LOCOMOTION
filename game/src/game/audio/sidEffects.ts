import { WebSid6581Core, type SidProfile } from './webSid6581Core'
import {
  ORIGINAL_GAMEPLAY_SID_EFFECTS,
  ORIGINAL_TRAIN_LOOP_FILTER_PATTERN,
  type SidEffectId,
} from './sidEffectsData'

const SID_CLOCK_HZ = 50
const SID_RELEASE_TAIL_FRAMES = 36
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
  private profile: SidProfile = '6581-r2'
  private enabled = false
  private pageHidden = false
  private pendingEffect: SidEffectId | null = null
  private source: AudioBufferSourceNode | null = null
  private trainSource: AudioBufferSourceNode | null = null
  private trainGain: GainNode | null = null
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
      if (this.enabled && !this.pageHidden && this.trainCount > 0) this.startTrainLoop()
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

  private stopSource(): void {
    if (!this.source) return
    this.source.onended = null
    try { this.source.stop() } catch { /* already ended */ }
    try { this.source.disconnect() } catch { /* already disconnected */ }
    this.source = null
  }

  private renderTrainLoop(count: number): Float32Array {
    const context = this.context!
    const core = this.core!
    const samplesPerFrame = Math.max(1, Math.round(context.sampleRate / SID_CLOCK_HZ))
    const pattern = ORIGINAL_TRAIN_LOOP_FILTER_PATTERN
    const pcm = new Float32Array(pattern.length * samplesPerFrame)

    for (let register = 0; register < 25; register++) core.writeRegister(register, 0)
    core.writeRegister(0x17, 0xa1) // original $D417 routing/resonance
    core.writeRegister(0x18, 0x5f) // original $D418 filter + volume
    core.writeRegister(0x04, 0x80) // reset the loop voice gate
    core.writeRegister(0x06, Math.min(15, count) << 4) // $7DD1: reserved count * 16
    core.writeRegister(0x04, 0x81) // original triangle voice, gate on

    for (let frame = 0; frame < pattern.length; frame++) {
      const cutoff = pattern[frame]
      core.writeRegister(0x01, cutoff === 0 ? 0xff : 0x00) // $7DB3 / $7DAB
      core.writeRegister(0x16, cutoff) // $7DB7
      const start = frame * samplesPerFrame
      core.render(pcm.subarray(start, start + samplesPerFrame))
    }
    return pcm
  }

  private stopTrainLoop(): void {
    const source = this.trainSource
    if (!source) return
    const context = this.context
    const now = context?.currentTime ?? 0
    const gain = this.trainGain?.gain
    if (gain && context) {
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(gain.value, now)
      gain.linearRampToValueAtTime(0, now + 0.018)
    }
    source.onended = () => { try { source.disconnect() } catch { /* already disconnected */ } }
    try { source.stop(now + 0.02) } catch { /* already ended */ }
    this.trainSource = null
  }

  private startTrainLoop(): void {
    const context = this.context
    const core = this.core
    const gain = this.trainGain
    if (!context || !core || !gain || context.state !== 'running' || !this.enabled || this.pageHidden || this.trainCount <= 0) return

    this.stopTrainLoop()
    const pcm = this.renderTrainLoop(this.trainCount)
    const buffer = context.createBuffer(1, pcm.length, context.sampleRate)
    buffer.getChannelData(0).set(pcm)
    const source = context.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.connect(gain)
    this.trainSource = source

    const startAt = context.currentTime + 0.02
    gain.gain.cancelScheduledValues(context.currentTime)
    gain.gain.setValueAtTime(0, context.currentTime)
    gain.gain.linearRampToValueAtTime(5.5, startAt + 0.025)
    source.start(startAt)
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
        if (this.enabled && this.trainCount > 0 && !this.trainSource) this.startTrainLoop()
      }).catch(() => {})
    } else if (this.enabled && this.trainCount > 0 && !this.trainSource) {
      this.startTrainLoop()
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (!enabled) {
      this.pendingEffect = null
      this.stopSource()
      this.stopTrainLoop()
    } else if (this.trainCount > 0 && this.context?.state === 'running' && !this.trainSource) {
      this.startTrainLoop()
    }
  }

  public setProfile(profile: SidProfile): void {
    if (this.profile === profile) return
    this.profile = profile
    this.core?.setProfile(profile)
    if (this.trainCount > 0 && this.enabled) {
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
    if (this.core && this.context?.state === 'running') this.startTrainLoop()
    else if (this.context) this.loadCore(this.context.sampleRate)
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
      if (this.context?.state === 'running') void this.context.suspend().catch(() => {})
    } else if (this.enabled) {
      const context = this.getAudioContext()
      if (context?.state === 'suspended') {
        void context.resume().then(() => {
          this.core?.startManual()
          if (this.trainCount > 0 && !this.trainSource) this.startTrainLoop()
        }).catch(() => {})
      } else {
        this.core?.startManual()
        if (this.trainCount > 0 && !this.trainSource) this.startTrainLoop()
      }
    }
  }
}

export const sidEffects = new SidEffectsPlayer()

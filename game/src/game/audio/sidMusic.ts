import sidFileUrl from './Locomotion.sid?url'
import { WebSid6581Core, type SidProfile } from './webSid6581Core'

const CHUNK_SECONDS = 0.12
const LOOKAHEAD_SECONDS = 0.6
const SCHEDULER_INTERVAL_MS = 80

/** Plays the original Locomotion PSID through the embedded MOS SID emulator. */
class SidMusicPlayer {
  private context: AudioContext | null = null
  private gain: GainNode | null = null
  private core: WebSid6581Core | null = null
  private corePromise: Promise<void> | null = null
  private profile: SidProfile = '6581-r2'
  private enabled = false
  private pageHidden = false
  private timer: number | null = null
  private nextChunkTime = 0
  private sources = new Set<AudioBufferSourceNode>()

  private createContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (this.context) return this.context
    const AudioCtx = window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null

    const context = new AudioCtx()
    const gain = context.createGain()
    gain.gain.value = 0.85
    gain.connect(context.destination)
    this.context = context
    this.gain = gain
    this.loadCore(context.sampleRate)
    context.addEventListener('statechange', () => {
      if (this.context === context && context.state === 'running' && this.enabled) this.startPlayback()
    })
    return context
  }

  private loadCore(sampleRate: number): void {
    if (this.core || this.corePromise) return
    this.corePromise = fetch(sidFileUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load Locomotion.sid (${response.status})`)
        return response.arrayBuffer()
      })
      .then((bytes) => WebSid6581Core.create(sampleRate, new Uint8Array(bytes)))
      .then((core) => {
        this.core = core
        this.corePromise = null
        core.setProfile(this.profile)
        if (this.enabled && !this.pageHidden) this.startPlayback()
      })
      .catch((error: unknown) => {
        this.corePromise = null
        console.error('[Locomotion SID] Failed to initialize the original SID track:', error)
      })
  }

  private clearSources(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
    for (const source of this.sources) {
      source.onended = null
      try { source.stop() } catch { /* already ended */ }
      try { source.disconnect() } catch { /* already disconnected */ }
    }
    this.sources.clear()
    this.nextChunkTime = 0
  }

  private schedule(): void {
    const context = this.context
    const core = this.core
    if (!context || !core || context.state !== 'running' || !this.enabled || this.pageHidden) return

    const now = context.currentTime
    if (this.sources.size === 0 || this.nextChunkTime < now - 0.05) this.nextChunkTime = now + 0.02
    const samples = Math.max(4096, Math.round(context.sampleRate * CHUNK_SECONDS))
    const duration = samples / context.sampleRate
    let chunks = 0
    while (this.nextChunkTime < now + LOOKAHEAD_SECONDS && chunks < 3) {
      chunks++
      const buffer = context.createBuffer(1, samples, context.sampleRate)
      core.render(buffer.getChannelData(0))
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(this.gain!)
      this.sources.add(source)
      source.onended = () => {
        this.sources.delete(source)
        try { source.disconnect() } catch { /* already disconnected */ }
      }
      const startAt = Math.max(context.currentTime + 0.005, this.nextChunkTime)
      source.start(startAt)
      this.nextChunkTime = startAt + duration
    }
  }

  private startPlayback(): void {
    const context = this.context
    if (!this.enabled || this.pageHidden || !context || context.state !== 'running') return
    if (!this.core) {
      this.loadCore(context.sampleRate)
      return
    }
    if (this.timer !== null) {
      this.schedule()
      return
    }
    this.clearSources()
    this.core.setProfile(this.profile)
    this.core.setMuted(false)
    this.core.selectSubtune(0)
    this.nextChunkTime = context.currentTime + 0.02
    this.schedule()
    this.timer = window.setInterval(() => this.schedule(), SCHEDULER_INTERVAL_MS)
  }

  public unlockFromUserGesture(): void {
    if (this.pageHidden) return
    const context = this.createContext()
    if (context?.state === 'suspended') void context.resume().catch(() => {})
  }

  public start(): void {
    this.enabled = true
    if (this.pageHidden) return
    const context = this.createContext()
    if (!context) return
    if (context.state === 'suspended') void context.resume().then(() => this.startPlayback()).catch(() => {})
    else this.startPlayback()
  }

  public stop(): void {
    this.enabled = false
    this.clearSources()
    this.core?.setMuted(true)
    this.core?.stop()
  }

  public setProfile(profile: SidProfile): void {
    if (this.profile === profile) return
    this.profile = profile
    this.core?.setProfile(profile)
    // Flush audio already synthesized using the previous SID model.
    if (this.enabled) {
      this.clearSources()
      this.startPlayback()
    }
  }

  public setPageHidden(hidden: boolean): void {
    if (this.pageHidden === hidden) return
    this.pageHidden = hidden
    if (hidden) {
      this.clearSources()
      this.core?.setMuted(true)
      this.core?.stop()
      if (this.context?.state === 'running') void this.context.suspend().catch(() => {})
    } else if (this.enabled) {
      const context = this.createContext()
      if (context?.state === 'suspended') void context.resume().then(() => this.startPlayback()).catch(() => {})
      else this.startPlayback()
    }
  }

  public isPlaying(): boolean {
    return this.enabled && this.timer !== null
  }
}

export const sidMusic = new SidMusicPlayer()
export type { SidProfile }

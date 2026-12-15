import { WebSid6581Core, type SidProfile } from './webSid6581Core'
import {
  ORIGINAL_TRAIN_LOOP_FILTER_PATTERN,
  TRAIN_LOOP_PLAYBACK_HZ,
  applyTrainPcmGain,
  setTrainPcmGainTarget,
  sourceTrainFrequencyHigh,
  type TrainPcmGainState,
} from './sidEffectsData'

const FRAMES_PER_CHUNK = 2
const SILENT_PSID = (() => {
  const bytes = new Uint8Array(126)
  bytes.set([0x50, 0x53, 0x49, 0x44, 0x00, 0x02, 0x00, 0x7c, 0x10, 0x00, 0x10, 0x00, 0x10, 0x01, 0x00, 0x01, 0x00, 0x01])
  bytes[0x7c] = 0x60 // inert init at $1000
  bytes[0x7d] = 0x60 // inert play at $1001
  return bytes
})()

type TrainWorkerMessage =
  | { type: 'init'; sampleRate: number; profile: SidProfile }
  | { type: 'profile'; profile: SidProfile }
  | { type: 'count'; count: number }
  | { type: 'render'; generation: number }

interface WorkerScope {
  addEventListener(type: 'message', listener: (event: MessageEvent<TrainWorkerMessage>) => void): void
  postMessage(message: unknown, transfer?: Transferable[]): void
}

const scope = self as unknown as WorkerScope
let core: WebSid6581Core | null = null
let corePromise: Promise<WebSid6581Core> | null = null
let profile: SidProfile = '6581-r2'
let activeCount = 0
let appliedCount = 0
const outputGain: TrainPcmGainState = { current: 0, target: 0, remainingSamples: 0 }
let patternIndex = 0
let sampleRate = 44_100

async function ensureCore(): Promise<WebSid6581Core> {
  if (core) return core
  if (!corePromise) {
    corePromise = WebSid6581Core.create(
      sampleRate,
      SILENT_PSID,
      Math.max(1, Math.round(sampleRate / TRAIN_LOOP_PLAYBACK_HZ)),
    ).then((created) => {
      core = created
      created.setProfile(profile)
      created.selectSubtune(1)
      created.startManual()
      for (let register = 0; register < 25; register++) created.writeRegister(register, 0)
      created.writeRegister(0x17, 0xa1)
      created.writeRegister(0x18, 0x5f)
      created.writeRegister(0x04, 0x80)
      // WebSID latches the sustain envelope at gate-on; use a one-reservation
      // reference and apply live source-count scaling in the WebAudio gain.
      created.writeRegister(0x06, 0x10)
      created.writeRegister(0x04, 0x81)
      return created
    }).finally(() => { corePromise = null })
  }
  return corePromise
}

function applyCount(next: number, sid: WebSid6581Core): void {
  const count = Math.max(0, Math.min(15, Math.floor(next)))
  activeCount = count
  if (count === appliedCount) return
  // The source keeps $D404=$81 gated while traffic is active. Its live $D406
  // sustain changes do not update WebSID's already-running ADSR envelope, so
  // reservation level is applied as a smoothed gain to each PCM chunk instead.
  if (count === 0) sid.writeRegister(0x01, 0) // source silence when $7D06 is zero
  setTrainPcmGainTarget(outputGain, count, sampleRate, appliedCount === 0 && count > 0)
  appliedCount = count
}

async function renderChunk(generation: number): Promise<void> {
  const sid = await ensureCore()
  if (activeCount <= 0) return
  applyCount(activeCount, sid)

  const samplesPerFrame = Math.max(1, Math.round(sampleRate / TRAIN_LOOP_PLAYBACK_HZ))
  const pcm = new Float32Array(FRAMES_PER_CHUNK * samplesPerFrame)
  for (let frame = 0; frame < FRAMES_PER_CHUNK; frame++) {
    const cutoff = ORIGINAL_TRAIN_LOOP_FILTER_PATTERN[patternIndex]
    patternIndex = (patternIndex + 1) % ORIGINAL_TRAIN_LOOP_FILTER_PATTERN.length
    sid.writeRegister(0x01, sourceTrainFrequencyHigh(cutoff)) // source $7DAB/$7DB3: zero -> $00, nonzero -> $FF
    sid.writeRegister(0x16, cutoff) // original $D416 filter cutoff
    const start = frame * samplesPerFrame
    sid.render(pcm.subarray(start, start + samplesPerFrame))
  }
  applyTrainPcmGain(pcm, outputGain)
  scope.postMessage({ type: 'chunk', generation, pcm: pcm.buffer }, [pcm.buffer])
}

scope.addEventListener('message', (event) => {
  const message = event.data
  if (message.type === 'init') {
    sampleRate = message.sampleRate
    profile = message.profile
    void ensureCore().then(() => scope.postMessage({ type: 'ready' })).catch((error: unknown) => {
      scope.postMessage({ type: 'error', message: String(error) })
    })
    return
  }
  if (message.type === 'profile') {
    profile = message.profile
    core?.setProfile(profile)
    return
  }
  if (message.type === 'count') {
    activeCount = Math.max(0, Math.min(15, Math.floor(message.count)))
    if (core) applyCount(activeCount, core)
    return
  }
  if (message.type === 'render') void renderChunk(message.generation).catch((error: unknown) => {
    scope.postMessage({ type: 'error', message: String(error) })
  })
})

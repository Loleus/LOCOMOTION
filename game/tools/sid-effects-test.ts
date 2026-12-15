import { WebSid6581Core } from '../src/game/audio/webSid6581Core'
import { ORIGINAL_GAMEPLAY_SID_EFFECTS, SOURCE_EVENT_BY_EFFECT } from '../src/game/audio/sidEffectsData'

const SAMPLE_RATE = 44_100
const SID_FRAME_SAMPLES = SAMPLE_RATE / 50
const RELEASE_TAIL_FRAMES = 36
const silentPsid = new Uint8Array(126)
silentPsid.set([0x50, 0x53, 0x49, 0x44, 0x00, 0x02, 0x00, 0x7c, 0x10, 0x00, 0x10, 0x00, 0x10, 0x01, 0x00, 0x01, 0x00, 0x01])
silentPsid[0x7c] = 0x60 // init: RTS
silentPsid[0x7d] = 0x60 // play: RTS

const core = await WebSid6581Core.create(SAMPLE_RATE, silentPsid, SID_FRAME_SAMPLES)
core.selectSubtune(1)
core.startManual()

for (const id of [1, 2, 3, 4] as const) {
  const writes = ORIGINAL_GAMEPLAY_SID_EFFECTS[id]
  if (!writes.length || writes[0][0] !== 0) throw new Error(`SID SFX ${id} has no frame-zero writes`)
  if (!SOURCE_EVENT_BY_EFFECT[id].startsWith('$')) throw new Error(`SID SFX ${id} has no original source mapping`)
  if (writes.some(([, register, value]) => register < 0 || register > 24 || value < 0 || value > 255)) {
    throw new Error(`SID SFX ${id} contains an invalid SID register write`)
  }

  for (let register = 0; register < 25; register++) core.writeRegister(register, 0)
  core.writeRegister(0x17, 0xa1)
  core.writeRegister(0x18, 0x5f)

  const endFrame = writes[writes.length - 1][0]
  const output = new Float32Array(SID_FRAME_SAMPLES)
  let writeIndex = 0
  let peak = 0
  let energy = 0
  let sampleCount = 0
  for (let frame = 0; frame <= endFrame + RELEASE_TAIL_FRAMES; frame++) {
    while (writeIndex < writes.length && writes[writeIndex][0] === frame) {
      const [, register, value] = writes[writeIndex++]
      core.writeRegister(register, value)
    }
    core.render(output)
    for (const sample of output) {
      peak = Math.max(peak, Math.abs(sample))
      energy += sample * sample
      sampleCount++
    }
  }
  const rms = Math.sqrt(energy / sampleCount)
  if (!(peak > 0.01) || !(rms > 0.001)) {
    throw new Error(`SID SFX ${id} (${SOURCE_EVENT_BY_EFFECT[id]}) rendered silent PCM: peak=${peak}, rms=${rms}`)
  }
  console.log(`SID SFX ${id} ${SOURCE_EVENT_BY_EFFECT[id]}: ${endFrame + 1} frames, peak ${peak.toFixed(3)}, RMS ${rms.toFixed(3)}`)
}

import { WebSid6581Core } from '../src/game/audio/webSid6581Core'
import {
  ORIGINAL_GAMEPLAY_SID_EFFECTS,
  C64_PAL_CPU_CYCLES_PER_SECOND,
  C64_PAL_CYCLES_PER_FRAME,
  TRAIN_LOOP_SOURCE_FRAMES_PER_CYCLE,
  ORIGINAL_TRAIN_LOOP_FILTER_PATTERN,
  TRAIN_LOOP_PLAYBACK_HZ,
  SOURCE_EVENT_BY_EFFECT,
  sourceTrainFrequencyHigh,
} from '../src/game/audio/sidEffectsData'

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

if (ORIGINAL_TRAIN_LOOP_FILTER_PATTERN.length !== 31) {
  throw new Error('Original train SID loop should contain 31 pattern steps before its $FF terminator')
}
const palFramesPerSecond = C64_PAL_CPU_CYCLES_PER_SECOND / C64_PAL_CYCLES_PER_FRAME
const expectedSourceRate = palFramesPerSecond * ORIGINAL_TRAIN_LOOP_FILTER_PATTERN.length /
  TRAIN_LOOP_SOURCE_FRAMES_PER_CYCLE
if (TRAIN_LOOP_PLAYBACK_HZ !== expectedSourceRate) {
  throw new Error(`VICE-measured train-loop rate should be ${expectedSourceRate} Hz, got ${TRAIN_LOOP_PLAYBACK_HZ} Hz`)
}
const trainFrameSamples = Math.max(1, Math.round(SAMPLE_RATE / TRAIN_LOOP_PLAYBACK_HZ))
const trainLoopSeconds = ORIGINAL_TRAIN_LOOP_FILTER_PATTERN.length / TRAIN_LOOP_PLAYBACK_HZ
const expectedLoopSeconds = TRAIN_LOOP_SOURCE_FRAMES_PER_CYCLE * C64_PAL_CYCLES_PER_FRAME /
  C64_PAL_CPU_CYCLES_PER_SECOND
if (Math.abs(trainLoopSeconds - expectedLoopSeconds) > 1e-12) {
  throw new Error(`31-step VICE SID cycle should complete in ${expectedLoopSeconds} seconds, got ${trainLoopSeconds}`)
}
const trainCore = await WebSid6581Core.create(SAMPLE_RATE, silentPsid, trainFrameSamples)
trainCore.selectSubtune(1)
trainCore.startManual()
for (let register = 0; register < 25; register++) trainCore.writeRegister(register, 0)
trainCore.writeRegister(0x17, 0xa1)
trainCore.writeRegister(0x18, 0x5f)
trainCore.writeRegister(0x04, 0x80)
trainCore.writeRegister(0x06, 0x10)
trainCore.writeRegister(0x04, 0x81)
const trainFrame = new Float32Array(trainFrameSamples)
let trainPeak = 0
let trainEnergy = 0
let trainSamples = 0
for (const cutoff of ORIGINAL_TRAIN_LOOP_FILTER_PATTERN) {
  const expectedFrequencyHigh = cutoff === 0 ? 0x00 : 0xff
  if (sourceTrainFrequencyHigh(cutoff) !== expectedFrequencyHigh) {
    throw new Error(`Train-loop source frequency mapping mismatch for cutoff $${cutoff.toString(16)}`)
  }
  trainCore.writeRegister(0x01, sourceTrainFrequencyHigh(cutoff))
  trainCore.writeRegister(0x16, cutoff)
  trainCore.render(trainFrame)
  for (const sample of trainFrame) {
    trainPeak = Math.max(trainPeak, Math.abs(sample))
    trainEnergy += sample * sample
    trainSamples++
  }
}
const trainRms = Math.sqrt(trainEnergy / trainSamples)
if (!(trainPeak > 0.01) || !(trainRms > 0.001)) {
  throw new Error(`Original train loop rendered silent PCM: peak=${trainPeak}, rms=${trainRms}`)
}
console.log(`SID train loop $7F59: ${ORIGINAL_TRAIN_LOOP_FILTER_PATTERN.length} steps at ${TRAIN_LOOP_PLAYBACK_HZ} Hz = ${trainLoopSeconds.toFixed(3)}s/cycle, peak ${trainPeak.toFixed(3)}, RMS ${trainRms.toFixed(3)}`)

import { WebSid6581Core } from '../src/game/audio/webSid6581Core'
import {
  ORIGINAL_GAMEPLAY_SID_EFFECTS,
  C64_PAL_CPU_CYCLES_PER_SECOND,
  C64_PAL_CYCLES_PER_FRAME,
  TRAIN_LOOP_SOURCE_FRAMES_PER_CYCLE,
  ORIGINAL_TRAIN_LOOP_FILTER_PATTERN,
  TRAIN_LOOP_PLAYBACK_HZ,
  TRAIN_AMBIENT_GAIN_SINGLE_RESERVATION,
  trainAmbientGainForCount,
  setTrainPcmGainTarget,
  applyTrainPcmGain,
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

const effectRmsAtSharedBus: number[] = []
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
  effectRmsAtSharedBus.push(rms * 0.85) // same AudioContext bus gain as the train layer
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

// VICE gameplay PCM with voices 2/3 ungated: a controlled original-driver
// capture measured count 1 -> RMS 0.003087 and count 2 -> 0.005247 (about
// 1.70x, not 2x); the longer natural capture measured count 2 -> 0.005386 and
// count 3 -> 0.008078. Render the same loop through WebSID and app gains.
async function renderTrainCountRms(count: number): Promise<number> {
  const sid = await WebSid6581Core.create(SAMPLE_RATE, silentPsid, trainFrameSamples)
  sid.selectSubtune(1)
  sid.startManual()
  for (let register = 0; register < 25; register++) sid.writeRegister(register, 0)
  sid.writeRegister(0x17, 0xa1)
  sid.writeRegister(0x18, 0x5f)
  sid.writeRegister(0x04, 0x80)
  sid.writeRegister(0x06, 0x10) // fixed one-reservation reference envelope
  sid.writeRegister(0x04, 0x81)

  const samplesPerCycle = ORIGINAL_TRAIN_LOOP_FILTER_PATTERN.length * trainFrameSamples
  const measuredCycle = new Float32Array(samplesPerCycle)
  const frame = new Float32Array(trainFrameSamples)
  for (let cycle = 0; cycle < 4; cycle++) {
    for (let step = 0; step < ORIGINAL_TRAIN_LOOP_FILTER_PATTERN.length; step++) {
      const cutoff = ORIGINAL_TRAIN_LOOP_FILTER_PATTERN[step]
      sid.writeRegister(0x01, sourceTrainFrequencyHigh(cutoff))
      sid.writeRegister(0x16, cutoff)
      sid.render(frame)
      if (cycle === 3) measuredCycle.set(frame, step * trainFrameSamples)
    }
  }
  const gainState = { current: 0, target: 0, remainingSamples: 0 }
  setTrainPcmGainTarget(gainState, count, SAMPLE_RATE, true)
  applyTrainPcmGain(measuredCycle, gainState)
  let energy = 0
  for (const sample of measuredCycle) {
    const routed = sample * 0.85
    energy += routed * routed
  }
  return Math.sqrt(energy / measuredCycle.length)
}

const trainCount1Rms = await renderTrainCountRms(1)
const trainCount2Rms = await renderTrainCountRms(2)
const trainCount3Rms = await renderTrainCountRms(3)
const viceTrainCount1Rms = 0.0030873
const viceTrainCount2Rms = 0.0052471
const viceTrainCount3Rms = 0.0078940
const withinViceCalibration = (actual: number, expected: number) => Math.abs(actual / expected - 1) <= 0.08
if (!withinViceCalibration(trainCount1Rms, viceTrainCount1Rms) ||
    !withinViceCalibration(trainCount2Rms, viceTrainCount2Rms) ||
    !withinViceCalibration(trainCount3Rms, viceTrainCount3Rms)) {
  throw new Error(`Train loop output is not VICE-level matched: count 1 RMS ${trainCount1Rms}, count 2 RMS ${trainCount2Rms}, count 3 RMS ${trainCount3Rms}`)
}
const trainCount2Over1 = trainCount2Rms / trainCount1Rms
if (Math.abs(trainCount2Over1 - 1.70) > 0.04) {
  throw new Error(`Original VICE count 1→2 loop RMS should rise about 1.70x, got ${trainCount2Over1}x`)
}
if (trainCount3Rms >= Math.min(...effectRmsAtSharedBus)) {
  throw new Error(`Train loop count-3 RMS ${trainCount3Rms} should remain below the quietest rendered SFX RMS ${Math.min(...effectRmsAtSharedBus)}`)
}
const trainPerCountRatio = trainCount3Rms / trainCount2Rms
if (Math.abs(trainPerCountRatio - 1.5) > 0.05) {
  throw new Error(`Train reservation-to-level slope should match source $D406 sustain scaling (1.5x from 2 to 3), got ${trainPerCountRatio}x`)
}
if (TRAIN_AMBIENT_GAIN_SINGLE_RESERVATION !== 2.35 || trainAmbientGainForCount(0) !== 0 ||
    trainAmbientGainForCount(1) !== 2.35 || trainAmbientGainForCount(2) !== 4 || trainAmbientGainForCount(3) !== 6) {
  throw new Error('Train reservation changes must follow the measured nonlinear VICE output curve')
}
const transitionGain = { current: 0, target: 0, remainingSamples: 0 }
setTrainPcmGainTarget(transitionGain, 2, SAMPLE_RATE, true)
setTrainPcmGainTarget(transitionGain, 3, SAMPLE_RATE)
const transitionSamples = new Float32Array(Math.round(SAMPLE_RATE * 0.045)).fill(1)
applyTrainPcmGain(transitionSamples, transitionGain)
if (!(transitionSamples[0] > 4 && transitionSamples[0] < 4.01) ||
    Math.abs(transitionSamples[transitionSamples.length - 1] - 6) > 1e-5) {
  throw new Error('Live count 2→3 must produce a smooth 1.5x PCM gain increase over 45 ms')
}
console.log(`SID train RMS after VICE-calibrated gains: count 1 ${trainCount1Rms.toFixed(5)}, count 2 ${trainCount2Rms.toFixed(5)}, count 3 ${trainCount3Rms.toFixed(5)}; count 1→2 ratio ${trainCount2Over1.toFixed(2)}x (VICE ≈1.70x)`)

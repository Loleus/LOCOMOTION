/** Original Locomotion $7Dxx gameplay-driver SFX lanes, captured from source SID writes. */
export type SidEffectId = 1 | 2 | 3 | 4
export type SidEffectWrite = readonly [frame: number, register: number, value: number]

/**
 * Per-frame MOS SID writes emitted by the original gameplay driver after each
 * $7D07 mailbox ID is dispatched at $7DE1. Register numbers are offsets from
 * $D400; the separate train loop on voice 1 is intentionally excluded.
 */
export const ORIGINAL_GAMEPLAY_SID_EFFECTS: Readonly<Record<SidEffectId, readonly SidEffectWrite[]>> = {
  // 1: collision ($7168), instrument pair 1/2
  1: [
    [0, 12, 0], [0, 13, 249], [0, 10, 8], [0, 19, 0], [0, 20, 250], [0, 17, 0], [0, 11, 137], [0, 8, 0], [0, 18, 137], [0, 15, 0],
    [1, 11, 129], [1, 8, 128], [1, 18, 129], [1, 15, 128],
    [2, 11, 65], [2, 8, 12], [2, 18, 128], [2, 15, 128],
    [3, 11, 65], [3, 8, 11], [3, 18, 20], [3, 15, 18],
    [4, 11, 128], [4, 8, 80],
  ],
  // 2: correct delivery ($7578), instrument pair 3/4
  2: [
    [0, 12, 0], [0, 13, 73], [0, 10, 0], [0, 19, 0], [0, 20, 169], [0, 17, 0], [0, 11, 137], [0, 8, 0], [0, 18, 137], [0, 15, 0],
    [1, 11, 129], [1, 8, 128], [1, 18, 129], [1, 15, 254],
    [2, 11, 16], [2, 8, 18], [2, 18, 18], [2, 15, 86],
    [3, 11, 16], [3, 8, 36],
    [4, 11, 16], [4, 8, 18],
  ],
  // 3: junction/switch changed ($719A), instrument pair 5/0
  3: [
    [0, 12, 0], [0, 13, 183], [0, 10, 8], [0, 11, 137], [0, 8, 0],
    [1, 11, 129], [1, 8, 128],
    [2, 11, 64], [2, 8, 11],
    [3, 11, 0], [3, 8, 0],
    [4, 11, 0], [4, 8, 0],
    [5, 11, 137], [5, 8, 0],
    [6, 11, 129], [6, 8, 128],
    [7, 11, 16], [7, 8, 13],
    [8, 11, 128], [8, 8, 254],
  ],
  // 4: train materialized ($6B6D), instrument pair 6/7
  4: [
    [0, 12, 0], [0, 13, 73], [0, 10, 0], [0, 19, 0], [0, 20, 105], [0, 17, 0], [0, 11, 137], [0, 8, 0], [0, 18, 137], [0, 15, 0],
    [1, 11, 129], [1, 8, 128], [1, 18, 129], [1, 15, 128],
    [2, 11, 129], [2, 8, 80], [2, 18, 85], [2, 15, 37],
    [3, 11, 129], [3, 8, 80], [3, 18, 85], [3, 15, 37],
    [4, 11, 129], [4, 8, 80], [4, 18, 85], [4, 15, 37],
    [5, 11, 129], [5, 8, 80], [5, 18, 85], [5, 15, 37],
    [6, 11, 129], [6, 8, 80], [6, 18, 85], [6, 15, 37],
    [7, 11, 129], [7, 8, 80], [7, 18, 85], [7, 15, 37],
    [8, 11, 129], [8, 8, 80], [8, 18, 85], [8, 15, 37],
    [9, 11, 129], [9, 8, 80], [9, 18, 85], [9, 15, 37],
    [10, 11, 129], [10, 8, 80], [10, 18, 85], [10, 15, 37],
    [11, 11, 129], [11, 8, 80], [11, 18, 84], [11, 15, 37],
    [12, 11, 129], [12, 8, 80],
    [13, 11, 129], [13, 8, 80],
    [14, 11, 129], [14, 8, 80],
    [15, 11, 129], [15, 8, 80],
    [16, 11, 129], [16, 8, 80],
    [17, 11, 129], [17, 8, 80],
    [18, 11, 128], [18, 8, 80],
  ],
}

/** `$7F59` entries 1–31; entry 32 is `$FF`, the driver's loop terminator. */
export const ORIGINAL_TRAIN_LOOP_FILTER_PATTERN = [

  0x70, 0x60, 0x40, 0x28, 0x00, 0x00, 0x00, 0x00,
  0x40, 0x30, 0x20, 0x10, 0x00, 0x00, 0x00, 0x00,
  0xc0, 0xb0, 0xa0, 0x90, 0x80, 0x90, 0x00, 0x00,
  0x40, 0x30, 0x20, 0x10, 0x00, 0x00, 0x00,
] as const

/** VICE-measured PAL timing for the original train SID loop. */
export const C64_PAL_CPU_CYCLES_PER_SECOND = 985_248
export const C64_PAL_CYCLES_PER_FRAME = 312 * 63
/** The 31-entry source index wraps every 25 VICE PAL frames in gameplay. */
export const TRAIN_LOOP_SOURCE_FRAMES_PER_CYCLE = 25
export const TRAIN_LOOP_PLAYBACK_HZ = C64_PAL_CPU_CYCLES_PER_SECOND / C64_PAL_CYCLES_PER_FRAME *
  ORIGINAL_TRAIN_LOOP_FILTER_PATTERN.length / TRAIN_LOOP_SOURCE_FRAMES_PER_CYCLE
/**
 * PCM gain calibrated to the original SID loop's non-additive count response.
 * VICE RMS for one vs. two reservations is about 1.70x; the old linear gain
 * made it exactly 2x. Count 2+ retains the measured 2-unit steps.
 */
export const TRAIN_AMBIENT_GAIN_SINGLE_RESERVATION = 2.35
export const TRAIN_AMBIENT_GAIN_PER_ADDITIONAL_RESERVATION = 2

export function trainAmbientGainForCount(count: number): number {
  const reservations = Math.max(0, Math.min(15, Math.floor(count)))
  if (reservations === 0) return 0
  if (reservations === 1) return TRAIN_AMBIENT_GAIN_SINGLE_RESERVATION
  return 4 + (reservations - 2) * TRAIN_AMBIENT_GAIN_PER_ADDITIONAL_RESERVATION
}

export interface TrainPcmGainState {
  current: number
  target: number
  remainingSamples: number
}

export function setTrainPcmGainTarget(state: TrainPcmGainState, count: number, sampleRate: number, starting = false): void {
  state.target = trainAmbientGainForCount(count)
  if (count <= 0) {
    state.current = 0
    state.remainingSamples = 0
  } else if (starting) {
    state.current = state.target
    state.remainingSamples = 0
  } else {
    state.remainingSamples = Math.max(1, Math.round(sampleRate * 0.045))
  }
}

export function applyTrainPcmGain(samples: Float32Array, state: TrainPcmGainState): void {
  for (let i = 0; i < samples.length; i++) {
    if (state.remainingSamples > 0) {
      state.current += (state.target - state.current) / state.remainingSamples
      state.remainingSamples--
    }
    samples[i] *= state.current
  }
}

/** `$7DAB/$7DB3`: zero cutoff writes $D401=0, nonzero writes $D401=$FF. */
export function sourceTrainFrequencyHigh(cutoff: number): number {
  return cutoff === 0 ? 0x00 : 0xff
}

export const SOURCE_EVENT_BY_EFFECT: Readonly<Record<SidEffectId, string>> = {
  1: '$7168 collision',
  2: '$7578 correct delivery',
  3: '$719A switch changed',
  4: '$6B6D train materialized',
}

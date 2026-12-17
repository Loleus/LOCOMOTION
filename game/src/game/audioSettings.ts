import type { Settings } from './storage'

/** Resolve only the intentional master/backend side effects for audio toggles.
 *  Music and FX are independent channels; switching to the C64 backend turns
 *  off music while leaving the FX preference untouched. */
export function resolveAudioSettingsPatch(updates: Partial<Settings>): Partial<Settings> {
  const patch = { ...updates }
  if (patch.audioOn !== undefined) {
    // Master AUDIO is a gate. Re-enabling it never silently resumes a channel.
    patch.musicOn = false
    patch.sfxOn = false
  } else if (patch.c64SoundOn === true) {
    patch.musicOn = false
  }
  return patch
}

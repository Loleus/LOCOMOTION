/** Audio facade for the legacy WebAudio path and the original MOS SID option. */
import { soundEngine } from './soundEngine'
import { sidMusic, type SidProfile } from './audio/sidMusic'
import { sidEffects } from './audio/sidEffects'
import type { SidEffectId } from './audio/sidEffectsData'

class MusicEngine {
  private audioEnabled = false
  private c64SoundEnabled = true
  private musicEnabled = false
  private sfxEnabled = false

  private syncMusicMode() {
    if (!this.audioEnabled) {
      sidMusic.stop()
      sidEffects.setEnabled(false)
      soundEngine.setSfxEnabled(false)
      soundEngine.setMusicEnabled(false)
      soundEngine.stopMusic()
      return
    }

    if (this.c64SoundEnabled) {
      soundEngine.setSfxEnabled(false)
      soundEngine.setMusicEnabled(false)
      soundEngine.stopMusic()
      const playEffects = this.sfxEnabled
      // Tearing down the gameplay/train FX loop must not prevent the selected
      // SID music backend from starting. WebAudio cleanup can fail while a
      // context is suspended; isolate that failure from music playback.
      try {
        sidEffects.setEnabled(playEffects)
        if (playEffects) sidEffects.unlockFromUserGesture()
      } catch (error) {
        console.error('[Locomotion SID] Could not synchronize gameplay effects:', error)
      }
      if (this.musicEnabled) sidMusic.start()
      else sidMusic.stop()
      return
    }

    sidMusic.stop()
    sidEffects.setEnabled(false)
    soundEngine.setSfxEnabled(this.sfxEnabled)
    soundEngine.setMusicEnabled(this.musicEnabled)
    if (this.musicEnabled) {
      soundEngine.setMuted(false)
      soundEngine.resume(true)
      soundEngine.playMusic('menu')
    } else {
      soundEngine.stopMusic()
    }
  }

  setAudioEnabled(enabled: boolean) {
    this.audioEnabled = enabled
    // Master AUDIO is only the output gate. Selecting MUSIC or FX is a
    // separate action, so enabling the master always starts with both modes
    // idle (including after toggling the master off and on again).
    this.musicEnabled = false
    this.sfxEnabled = false
    if (!enabled) {
      sidMusic.stop()
      sidEffects.setEnabled(false)
      soundEngine.setSfxEnabled(false)
      soundEngine.setMusicEnabled(false)
      soundEngine.setMuted(true)
      soundEngine.stopMusic()
      return
    }

    // This is the AUDIO ON gesture and may unlock the browser output, but it
    // must not start either sound channel. The user enables one explicitly.
    soundEngine.setMuted(false)
    this.syncMusicMode()
  }

  start() {
    if (!this.audioEnabled) return
    this.musicEnabled = true
    this.syncMusicMode()
  }

  stop() {
    this.musicEnabled = false
    this.syncMusicMode()
  }

  setC64SoundEnabled(enabled: boolean) {
    // Switching to the C64 output silences only music. Effects stay selected
    // and are routed through the SID effects path.
    if (enabled) this.musicEnabled = false
    // Always re-sync even when the selection already matches. A prior backend
    // call may have updated this flag before a browser WebAudio operation
    // threw; the settings screen can retry the selected output path on commit.
    this.c64SoundEnabled = enabled
    this.syncMusicMode()
  }

  setSidProfile(profile: SidProfile) {
    sidMusic.setProfile(profile)
    sidEffects.setProfile(profile)
  }

  // Enable the selected effect path in the same user-gesture stack.
  unlockSfx() {
    if (!this.audioEnabled) return
    this.sfxEnabled = true
    soundEngine.setMuted(false)
    if (this.c64SoundEnabled) sidEffects.unlockFromUserGesture()
    else soundEngine.resume(true)
    this.syncMusicMode()
  }

  setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled
    this.syncMusicMode()
  }

  setTrainCount(count: number) {
    sidEffects.setTrainCount(count)
  }

  get isPlaying(): boolean {
    if (!this.audioEnabled) return false
    return this.c64SoundEnabled ? sidMusic.isPlaying() : soundEngine.isMusicPlaying()
  }

  private playGameplayEffect(effect: SidEffectId, legacy: () => void) {
    if (!this.audioEnabled || !this.sfxEnabled) return
    if (this.c64SoundEnabled) sidEffects.play(effect)
    else legacy()
  }

  crash() {
    this.playGameplayEffect(1, () => soundEngine.playBonk())
  }

  deliver(extra = false) {
    this.playGameplayEffect(2, () => {
      if (extra) soundEngine.playCheckpoint()
      else soundEngine.playCoin()
    })
  }

  spawn() {
    this.playGameplayEffect(4, () => soundEngine.playBallBounce())
  }

  toggleJunction() {
    this.playGameplayEffect(3, () => {
      soundEngine.playLand(0.7)
      soundEngine.playLever(0.35)
    })
  }

  // The audited gameplay driver only has IDs 1–4. Keep these unported cues
  // on the legacy path only; do not substitute unrelated or authored sounds
  // for the C64 selection until their original source routine is traced.
  win() {
    if (!this.c64SoundEnabled && this.audioEnabled && this.sfxEnabled) soundEngine.playWin()
  }

  gameOver() {
    if (!this.c64SoundEnabled && this.audioEnabled && this.sfxEnabled) soundEngine.playGameOver()
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    const hidden = document.visibilityState === 'hidden'
    soundEngine.setPageHidden(hidden)
    sidMusic.setPageHidden(hidden)
    sidEffects.setPageHidden(hidden)
  })
  window.addEventListener('pagehide', () => {
    soundEngine.setPageHidden(true)
    sidMusic.setPageHidden(true)
    sidEffects.setPageHidden(true)
  })
  window.addEventListener('pageshow', () => {
    soundEngine.setPageHidden(false)
    sidMusic.setPageHidden(false)
    sidEffects.setPageHidden(false)
  })
}

export const music = new MusicEngine()

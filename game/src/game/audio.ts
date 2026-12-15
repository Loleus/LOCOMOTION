/** Audio facade for the legacy WebAudio path and the original MOS SID option. */
import { soundEngine } from './soundEngine'
import { sidMusic, type SidProfile } from './audio/sidMusic'

class MusicEngine {
  private audioEnabled = false
  private c64SoundEnabled = true
  private musicEnabled = false

  private syncMusicMode() {
    if (!this.audioEnabled) {
      sidMusic.stop()
      soundEngine.setMusicEnabled(false)
      soundEngine.stopMusic()
      return
    }

    if (this.c64SoundEnabled) {
      if (this.musicEnabled) soundEngine.setSfxEnabled(false)
      soundEngine.setMusicEnabled(false)
      soundEngine.stopMusic()
      if (this.musicEnabled) sidMusic.start()
      else sidMusic.stop()
      return
    }

    sidMusic.stop()
    if (this.musicEnabled) soundEngine.setSfxEnabled(false)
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
    if (!enabled) {
      sidMusic.stop()
      soundEngine.setSfxEnabled(false)
      soundEngine.setMusicEnabled(false)
      soundEngine.setMuted(true)
      soundEngine.stopMusic()
      return
    }

    // This must be invoked from the AUDIO ON gesture on Safari/iOS.
    soundEngine.setMuted(false)
    if (this.c64SoundEnabled) sidMusic.unlockFromUserGesture()
    else soundEngine.resume(true)
    this.syncMusicMode()
  }

  start() {
    this.musicEnabled = true
    if (!this.audioEnabled) this.setAudioEnabled(true)
    else this.syncMusicMode()
  }

  stop() {
    this.musicEnabled = false
    this.syncMusicMode()
  }

  setC64SoundEnabled(enabled: boolean) {
    if (this.c64SoundEnabled === enabled) return
    this.c64SoundEnabled = enabled
    this.syncMusicMode()
  }

  setSidProfile(profile: SidProfile) {
    sidMusic.setProfile(profile)
  }

  // The current effects path remains available when selected.
  unlockSfx() {
    if (!this.audioEnabled) this.setAudioEnabled(true)
    soundEngine.setMuted(false)
    soundEngine.setSfxEnabled(true)
    soundEngine.resume(true)
  }

  setSfxEnabled(enabled: boolean) {
    soundEngine.setSfxEnabled(this.audioEnabled && enabled)
  }

  get isPlaying(): boolean {
    if (!this.audioEnabled) return false
    return this.c64SoundEnabled ? sidMusic.isPlaying() : soundEngine.isMusicPlaying()
  }

  crash() {
    soundEngine.playBonk()
  }

  deliver(extra = false) {
    if (extra) soundEngine.playCheckpoint()
    else soundEngine.playCoin()
  }

  spawn() {
    soundEngine.playBallBounce()
  }

  toggleJunction() {
    soundEngine.playLand(0.7)
    soundEngine.playLever(0.35)
  }

  win() {
    soundEngine.playWin()
  }

  gameOver() {
    soundEngine.playGameOver()
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    const hidden = document.visibilityState === 'hidden'
    soundEngine.setPageHidden(hidden)
    sidMusic.setPageHidden(hidden)
  })
  window.addEventListener('pagehide', () => {
    soundEngine.setPageHidden(true)
    sidMusic.setPageHidden(true)
  })
  window.addEventListener('pageshow', () => {
    soundEngine.setPageHidden(false)
    sidMusic.setPageHidden(false)
  })
}

export const music = new MusicEngine()

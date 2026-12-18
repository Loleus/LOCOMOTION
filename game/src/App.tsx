import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Engine, type EngineEvents, type Phase } from './game/engine'
import { c64TurboMultiplier } from './game/engine/Engine'
import { junctionAtTile } from './game/engine/routing'
import {
  resolvePointerAction,
  resolveMouseAction,
  isTouchGeneratedMouse,
  boardPointerEffects,
  applyPointerEffects,
  TurboGate,
} from './game/engine/pointerInput'
import { useGameLoop } from './game/useGameLoop'
import { C64_ACTIVE_HEIGHT, C64_ACTIVE_WIDTH, gfxUrl, invalidateStatic, preloadTileFiles, preloadC64Art } from './game/render'
import { preloadGrounds } from './game/render/ground'
import { music } from './game/audio'
import { loadSessionSave, persist, submitScore, submitBankScore, recordLevelBest, recordBankProgress, checkpointBankProgress, completeBankProgress, markBankLevelCleared, clearBankRunBadges, isBankLevelCompleted, maxPlayableBankLevel, submitOwnBankScore, unlockBankLevels, resetProgress, resetBankProgress, resetBankLevels, addPlayer, selectPlayer, lockBankPlayer, unlockBankPlayer, type SaveData, type Settings } from './game/storage'
import { isCampaignLevel, advanceCampaign } from './game/campaign'
import { effectiveTrainers } from './game/trainers'
import { resolveAudioSettingsPatch } from './game/audioSettings'
import { CELL, LEVEL_COUNT, LEVELS_PER_GAME, PASSWORDS, gameLetterOf, gameStartLevel, levelName } from './game/level'
import { gridCellCenter, snapGridCursor, stepGridCursor } from './game/engine/cursorGrid'
import { Menus } from './components/Menus'
import { DPad } from './components/DPad'
import { FsButton } from './components/FsButton'
import { LanguageSwitcher } from './components/LanguageSwitcher'
import { LevelScoreBreakdown, type LevelScoreSummary } from './components/LevelScoreBreakdown'
import { platform } from './platform'
import { translate } from './game/i18n'
import { perfStart, perfEnd } from './game/perfProbe'

type Screen = 'menu' | 'game' | 'scores' | 'settings' | 'help' | 'editor' | 'intro' | 'c64-menu'

function scoreQualifies(scores: Array<{ score: number }>, score: number): boolean {
  return score > 0 && (scores.length < 10 || score > scores[scores.length - 1].score)
}

interface RunState {
  levelIdx1: number
  score: number
  /** score at level start (retry resets the board to this) */
  startScore: number
  /** false = practice outside the campaign frontier; no campaign scoring */
  scoring: boolean
  /** Set only for original C64 SPIEL → bank-selection runs. */
  bankLetter?: string
  /** Browser-menu bank progression is separate from the original C64 selector. */
  ownBank?: boolean
  /** Nick is captured at bank entry and cannot change for the run. */
  playerName: string
}

// Keep the boot cover until the loader credit and all game assets have shown
// for one complete paint; reveal the application as a single frame.
function hideLoadingScreen() {
  const b = document.getElementById('boot')
  if (b) b.style.display = 'none'
  const sp = document.getElementById('loading-spinner')
  if (sp) sp.style.display = 'none'
  const lb = document.getElementById('loadbar')
  if (lb) lb.style.display = 'none'
}
let tilePct = 0
let groundPct = 0
let c64Pct = 0
let fontPct = 0
let revealed = false
let preloadsStarted = false
let creditShown = false
let creditShownAt = 0
let revealTimer = 0
const applyBootPct = () => {
  const pct = (tilePct + groundPct + c64Pct + fontPct) / 4
  const bar = document.getElementById('loadbar-fill')
  if (bar) bar.style.width = `${Math.round(pct * 100)}%`
  if (pct >= 1 && creditShown && !revealed) {
    const hold = Math.max(0, 400 - (performance.now() - creditShownAt))
    if (hold > 0) {
      if (!revealTimer) revealTimer = window.setTimeout(() => { revealTimer = 0; applyBootPct() }, hold)
      return
    }
    revealed = true
    platform.loadingFinished()
    requestAnimationFrame(hideLoadingScreen)
  }
}
const startPreloads = () => {
  void preloadTileFiles((pct) => {
    tilePct = pct
    applyBootPct()
  })
  void preloadGrounds((pct) => {
    groundPct = pct
    applyBootPct()
  })
  void preloadC64Art((pct) => {
    c64Pct = pct
    applyBootPct()
  })
  // Self-hosted UI fonts load as boot assets too: the logo (Palette Mosaic),
  // body (Chelsea Market latin + latin-ext), and counter digits (Squada One).
  const fontLoads = [
    document.fonts.load('1em "Palette Mosaic"'),
    document.fonts.load('16px "Chelsea Market"', 'Aa'),
    document.fonts.load('16px "Chelsea Market"', 'ąćęłńóśźż'),
    document.fonts.load('16px "Squada One"', '0123456789'),
  ]
  let done = 0
  for (const p of fontLoads) {
    p.then(() => {
      done++
      fontPct = done / fontLoads.length
      applyBootPct()
    }).catch(() => {
      done++
      fontPct = done / fontLoads.length
      applyBootPct()
    })
  }
}
const onLoaderCreditShown = () => {
  if (creditShown) return
  creditShown = true
  creditShownAt = performance.now()
  if (!preloadsStarted) {
    preloadsStarted = true
    startPreloads()
  }
  applyBootPct()
}
window.addEventListener('lukami-shown', onLoaderCreditShown, { once: true })
if (document.documentElement.dataset.lukamiShown === '1') onLoaderCreditShown()
// failsafe: even if a file stalls, the loading chrome is gone after 6s
setTimeout(hideLoadingScreen, 6000)

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSessionSave())
  const [selectedC64Bank, setSelectedC64Bank] = useState(save.selectedBank)
  const [screen, setScreen] = useState<Screen>('menu')

  const [run, setRun] = useState<RunState | null>(null)
  // HUD during play = DIRECT DOM WRITES (refs) — React state only carries
  // the PHASE (paused/clear/over: rare, and the game is stopped then). The
  // old setHud ran the whole component ~4x/s (fps 2Hz + time 1Hz) — each
  // re-render a micro-hitch on slow devices, visually clustered around
  // robot spawns.
  const [hudPhase, setHudPhase] = useState<Phase>('ready')
  const scoreRef = useRef<HTMLSpanElement | null>(null)
  const turboRef = useRef<HTMLSpanElement | null>(null)
  const timeRef = useRef<HTMLSpanElement | null>(null)
  const delRef = useRef<HTMLSpanElement | null>(null)
  const botsRef = useRef<HTMLSpanElement | null>(null)
  const kolRef = useRef<HTMLSpanElement | null>(null)
  const jankRef = useRef<HTMLSpanElement | null>(null)
  const fpsRefEl = useRef<HTMLSpanElement | null>(null)
  const hudOrders = useRef(1)
  const phaseRef = useRef<Phase>('ready') // the rAF closure must not depend on state
  const optsRef = useRef({ scale: 1, cursor: null as { x: number; y: number } | null, hoverJunction: -1 as number | undefined, graphicsMode: 'hd' as 'hd' | 'c64', crt: { enabled: true, effectsEnabled: true, antialiasing: false, rasterWidth: 1.4, intensity: 0.75, colorMode: 'color' as const, palette: 'current' as const } })
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1)
  const turboPointerRef = useRef<number | null>(null)
  const turboMouseRef = useRef(false)
  const turboLeftMouseRef = useRef(false)
  // The original turbo gate ($37): a switch change closes it.
  const turboGateRef = useRef(new TurboGate())
  const [summary, setSummary] = useState<LevelScoreSummary | null>(null)
  const [gameOver, setGameOver] = useState<{ score: number; newHigh: boolean; win?: boolean; scoredRun: boolean; savedNick: string; bankLetter?: string } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  // contextual board hints (A1 only): fire ON the board at the spot they
  // concern, when the situation actually happens; each shows once

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const c64PointerOverlayRef = useRef<HTMLDivElement>(null)
  const boardCursorVisibleRef = useRef(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<Engine | null>(null)
  // $6C0F/$6C10 are not cleared by C64 level initialization. Keep this
  // small gameplay state across retries, next levels and returning to menu.
  const trafficWarningMemory = useRef({ phase: 2, lastStation: 0 })
  // The C64 $6B93-$6B9F robot-value/color ring survives level transitions.
  const sourceSpawnCount = useRef(0)
  const rafRef = useRef(0)
  const lastFrameRef = useRef(0)
  const fpsRef = useRef({ frames: 0, last: 0, value: 0 })
  const scaleRef = useRef(1)
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  const hoverRef = useRef(-1)
  const saveRef = useRef(save)
  const audioPrefsUnlockedRef = useRef(false)
  saveRef.current = save
  const tx = (phrase: string) => translate(save.settings.language, phrase)

  // Live changes in the pause/settings screen apply to the current run.
  useEffect(() => {
    if (!engineRef.current || !run) return
    const t = effectiveTrainers(save.settings, run.scoring)
    engineRef.current.setTrainers(t.infiniteTime, t.collisionsEnabled)
  }, [save.settings, run])

  // the engine owns game sfx: mirror the EFEKTY setting into the active engine
  useEffect(() => {
    if (engineRef.current) engineRef.current.sfxEnabled = save.settings.sfxOn
  }, [save.settings.sfxOn, screen, run])

  // Apply the saved SID chip model before audio is unlocked.
  useEffect(() => {
    try { music.setSidProfile(save.settings.sidProfile) }
    catch (error) { console.error('[settings] Could not apply SID profile:', error) }
    try { music.setC64SoundEnabled(save.settings.c64SoundOn) }
    catch (error) { console.error('[settings] Could not apply selected sound output:', error) }
  }, [save.settings.sidProfile, save.settings.c64SoundOn])

  // Persisted audio preferences are restored, but wait for a real gesture to
  // unlock Web Audio on browsers that block autoplay.
  useEffect(() => {
    if (audioPrefsUnlockedRef.current || !save.settings.audioOn || (!save.settings.musicOn && !save.settings.sfxOn)) return
    const unlockAudio = () => {
      if (audioPrefsUnlockedRef.current) return
      audioPrefsUnlockedRef.current = true
      window.removeEventListener('pointerdown', unlockAudio)
      window.removeEventListener('keydown', unlockAudio)
      if (saveRef.current.settings.musicOn) music.start()
      if (saveRef.current.settings.sfxOn) music.unlockSfx()
    }
    window.addEventListener('pointerdown', unlockAudio)
    window.addEventListener('keydown', unlockAudio)
    return () => {
      window.removeEventListener('pointerdown', unlockAudio)
      window.removeEventListener('keydown', unlockAudio)
    }
  }, [save.settings.audioOn, save.settings.musicOn, save.settings.sfxOn])

  const showToast = useCallback((msg: string) => {
    setToast(translate(saveRef.current.settings.language, msg))
    window.setTimeout(() => setToast(null), 1600)
  }, [])

  // portal builds: gameplayStart/Stop + the SAFE-SCENE signal for the PWA
  // update flow (<html data-screen> + locobots:screen — see pwa/register.ts;
  // a pending update reloads the page ONLY when this is not 'game')
  useEffect(() => {
    document.documentElement.dataset.screen = screen
    window.dispatchEvent(new Event('locobots:screen'))
    if (screen === 'game') platform.gameplayStart()
    else platform.gameplayStop()
  }, [screen])

  // scale board to fit stage before the first visible gameplay frame
  useLayoutEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas || screen !== 'game') return
    const engine = engineRef.current
    if (!engine) return
    const fit = () => {
      const availW = stage.clientWidth
      const availH = stage.clientHeight
      if (availW < 40 || availH < 40) return // layout not settled yet: keep previous scale
      // Fit the board proportionally within the available stage. C64's source
      // border has already been cropped; this preserves its 312x192 aspect and
      // avoids introducing any letterbox inside the active game raster.
      const c64Screen = saveRef.current.settings.graphicsMode === 'c64' && /^[A-L][1-3]$/.test(engine.level.name)
      const fitWidth = c64Screen ? C64_ACTIVE_WIDTH : engine.level.widthPx
      const fitHeight = c64Screen ? C64_ACTIVE_HEIGHT : engine.level.heightPx
      const s = Math.max(0.35, Math.min(availH / fitHeight, availW / fitWidth))
      if (Math.abs(s - scaleRef.current) > 1e-9) scaleRef.current = s
    }
    // ResizeObserver = exactly ONE settled fit (no 60ms second pass -> no
    // visible few-pixel scale jump) and instant re-fit on any layout change
    fit()
    const ro = new ResizeObserver(() => fit())
    ro.observe(stage)
    const appEl = stage.parentElement
    if (appEl) ro.observe(appEl)
    window.addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [screen, run?.levelIdx1, save.settings.graphicsMode])

  const makeEvents = useCallback((runState: RunState): EngineEvents => ({
    onResultPending: () => setSummary(null), // keep the finishing animation unobscured
    onDeliver: () => {}, // sfx live in the engine (single source, sfxEnabled)
    onCrash: () => {},
    onLevelClear: (s) => {
      const finished = engineRef.current!
      let newSave = { ...saveRef.current }
      if (runState.bankLetter) {
        const bankStart = gameStartLevel(runState.bankLetter.charCodeAt(0) - 65)
        const localLevel = runState.levelIdx1 - bankStart + 1
        const score = finished.score
        newSave = runState.scoring
          ? recordBankProgress(newSave, runState.bankLetter, localLevel, score)
          : markBankLevelCleared(newSave, runState.bankLetter, localLevel)
        if (localLevel >= LEVELS_PER_GAME) {
          if (!runState.scoring) {
            newSave = clearBankRunBadges(newSave, runState.bankLetter)
            saveRef.current = newSave
            setSave(newSave)
            setSummary(null)
            setGameOver({ score: 0, newHigh: false, win: true, scoredRun: false, savedNick: runState.playerName, bankLetter: runState.bankLetter })
            finished.setPhase('levelclear')
            return
          }
          const nick = runState.playerName
          const priorTable = runState.ownBank ? newSave.ownScoresByBank : newSave.scoresByBank
          const oldEntries = [...(priorTable[runState.bankLetter] ?? [])]
          const prior = oldEntries.find((entry) => entry.name === nick)?.score ?? 0
          const savedToTable = scoreQualifies(oldEntries, score)
          newSave = runState.ownBank
            ? submitOwnBankScore(newSave, runState.bankLetter, score, runState.levelIdx1, nick)
            : submitBankScore(newSave, runState.bankLetter, score, runState.levelIdx1, nick)
          const updatedTable = runState.ownBank ? newSave.ownScoresByBank : newSave.scoresByBank
          const newHigh = score > prior && (updatedTable[runState.bankLetter]?.some((entry) => entry.name === nick && entry.score === score) ?? false)
          newSave = completeBankProgress(newSave, runState.bankLetter)
          saveRef.current = newSave
          setSave(newSave)
          persist(newSave)
          setSummary(null)
          setGameOver({ score, newHigh, win: true, scoredRun: savedToTable, savedNick: nick, bankLetter: runState.bankLetter })
          finished.setPhase('levelclear')
          return
        }
      } else if (runState.scoring && isCampaignLevel(runState.levelIdx1, newSave.progress.level, LEVEL_COUNT)) {
        newSave = recordLevelBest(newSave, runState.levelIdx1, finished.score)
        newSave = advanceCampaign(newSave, runState.levelIdx1, finished.score, LEVEL_COUNT)
      }
      setSummary({ ...s, remainingTime: Math.floor(finished.timeLeft), remainingCrashes: finished.crashesLeft })
      setSave(newSave)
      persist(newSave)
      finished.setPhase('levelclear')
    },
    onGameOver: (score) => {
      let newSave = { ...saveRef.current }
      if (runState.scoring && !runState.bankLetter) newSave = recordLevelBest(newSave, runState.levelIdx1, score)
      let scoredRun = false
      let savedNick = ''
      let isHigh = false
      if (runState.bankLetter) {
        const bankStart = gameStartLevel(runState.bankLetter.charCodeAt(0) - 65)
        const localLevel = runState.levelIdx1 - bankStart + 1
        // A failed attempt may keep the resume level, but its carried points
        // reset to zero. The high-score table below remains an independent best.
        if (runState.scoring) newSave = checkpointBankProgress(newSave, runState.bankLetter, localLevel, 0)
        newSave = clearBankRunBadges(newSave, runState.bankLetter)
        if (runState.scoring) {
          savedNick = runState.playerName
          const priorTable = runState.ownBank ? newSave.ownScoresByBank : newSave.scoresByBank
          const oldEntries = [...(priorTable[runState.bankLetter] ?? [])]
          const previous = oldEntries.find((entry) => entry.name === savedNick)?.score ?? 0
          scoredRun = scoreQualifies(oldEntries, score)
          if (runState.ownBank) newSave = submitOwnBankScore(newSave, runState.bankLetter, score, runState.levelIdx1, runState.playerName)
          else newSave = submitBankScore(newSave, runState.bankLetter, score, runState.levelIdx1, runState.playerName)
          const updatedTable = runState.ownBank ? newSave.ownScoresByBank : newSave.scoresByBank
          isHigh = score > previous && (updatedTable[runState.bankLetter]?.some((entry) => entry.name === savedNick && entry.score === score) ?? false)
        }
      } else if (runState.scoring) {
        // The ordinary campaign keeps its existing global leaderboard.
        newSave = submitScore(newSave, score, runState.levelIdx1, runState.playerName)
        savedNick = runState.playerName
        scoredRun = true
        newSave = resetProgress()
        const top = newSave.scores[0]
        isHigh = scoredRun && !!top && top.name === savedNick && top.score === score
      } else {
        persist(newSave)
      }
      saveRef.current = newSave
      setSave(newSave)
      setGameOver({ score, newHigh: isHigh, scoredRun, savedNick, bankLetter: runState.bankLetter })
    },
    onTick: () => {},
  }), [])

  const startLevel = useCallback((levelIdx1: number, score: number, bankLetter?: string, ownBank = false) => {
    // A bank run is scored independently and its captured player nick remains
    // fixed for every level in this run.
    const bankIndex = bankLetter ? bankLetter.charCodeAt(0) - 65 : -1
    const localBankLevel = bankLetter ? levelIdx1 - gameStartLevel(bankIndex) + 1 : 0
    const bankCleared = !!bankLetter && isBankLevelCompleted(saveRef.current, bankLetter, localBankLevel)
    const scoring = bankLetter ? !bankCleared : isCampaignLevel(levelIdx1, saveRef.current.progress.level, LEVEL_COUNT)
    const runScore = bankCleared ? 0 : score
    const runState: RunState = { levelIdx1, score: runScore, startScore: runScore, scoring, bankLetter, ownBank, playerName: saveRef.current.playerName }
    const engineStartedAt = perfStart()
    const engine = new Engine(levelIdx1, runScore, makeEvents(runState), Math.random, {
      ...effectiveTrainers(saveRef.current.settings, scoring),
      trafficWarningMemory: trafficWarningMemory.current,
      c64CollisionGeometry: true,
      sourceSpawnCount: sourceSpawnCount.current,
      onSourceSpawn: (count) => { sourceSpawnCount.current = count },
      scoring,
    })
    perfEnd('startLevel.Engine', engineStartedAt, `level=${levelIdx1}`)
    engineRef.current = engine
    cursorRef.current = gridCellCenter(0, 0, CELL)
    hoverRef.current = junctionAtTile(engine.level, cursorRef.current.x, cursorRef.current.y)
    turboPointerRef.current = null
    setSpeedMultiplier(1)
    // A new run always begins in the running phase. Keep the HUD's cached
    // phase in lockstep so a stale pause from a previous screen cannot disable
    // in-game controls while the engine itself is running.
    phaseRef.current = 'running'
    setHudPhase('running')
    engine.sfxEnabled = saveRef.current.settings.sfxOn
    // No invented C64 level-number card: begin the board immediately until a
    // source-faithful intro screen can be ported from original memory/code.
    const phaseStartedAt = perfStart()
    engine.setPhase('running')
    perfEnd('startLevel.setPhase', phaseStartedAt, `level=${levelIdx1}`)
    setSummary(null)
    setGameOver(null)
    setRun(runState)
    hudOrders.current = engineRef.current?.params.orders ?? 1
    setScreen('game')
    // Campaign boards are immutable: preserve their already-baked menu/game
    // rasters across START and MENU. User-authored boards can change topology,
    // so discard cached rasters when entering one.
    if (levelIdx1 > LEVEL_COUNT) invalidateStatic()
  }, [makeEvents])

  const startC64Bank = useCallback((bank: string) => {
    const bankIndex = bank.charCodeAt(0) - 65
    if (bankIndex < 0 || bankIndex >= 12) {
      showToast(`BANK ${bank} NIE JEST DOSTĘPNY W ZAINSTALOWANYCH DANYCH`)
      return
    }
    setSelectedC64Bank(bank)
    const savedBank = saveRef.current.bankProgress[bank] ?? { furthestLevel: 0, currentLevel: 1, score: 0 }
    const localLevel = Math.max(1, Math.min(9, savedBank.currentLevel ?? 1))
    const score = Math.max(0, savedBank.score)
    const lockedSave = lockBankPlayer({ ...saveRef.current }, bank)
    const nextSave = checkpointBankProgress(lockedSave, bank, localLevel, score)
    saveRef.current = nextSave
    setSave(nextSave)
    // Resume this player's bank checkpoint; every bank has its own level and
    // carried score, independent from every other player and bank.
    startLevel(gameStartLevel(bankIndex) + localLevel - 1, score, bank)
  }, [showToast, startLevel])

  const startOwnBankLevel = useCallback((bank: string, localLevel: number) => {
    const bankIndex = bank.charCodeAt(0) - 65
    if (bankIndex < 0 || bankIndex >= 12 || localLevel < 1 || localLevel > 9) return
    const savedBank = saveRef.current.bankProgress[bank] ?? { furthestLevel: 0, currentLevel: 1, score: 0 }
    const maxPlayableLevel = maxPlayableBankLevel(saveRef.current, bank)
    if (localLevel > maxPlayableLevel) {
      showToast(`DOSTĘPNE POZIOMY BANKU ${bank}: 1–${maxPlayableLevel}`)
      return
    }
    setSelectedC64Bank(bank)
    const resumeSavedRun = localLevel === (savedBank.currentLevel ?? 1)
    const score = resumeSavedRun ? savedBank.score : 0
    const lockedSave = lockBankPlayer({ ...saveRef.current, selectedBank: bank }, bank)
    const nextSave = checkpointBankProgress(lockedSave, bank, localLevel, score)
    saveRef.current = nextSave
    persist(nextSave)
    setSave(nextSave)
    startLevel(gameStartLevel(bankIndex) + localLevel - 1, score, bank, true)
  }, [showToast, startLevel])

  const selectMenuBank = useCallback((bank: string) => {
    setSelectedC64Bank(bank)
    const nextSave = { ...saveRef.current, selectedBank: bank }
    saveRef.current = nextSave
    setSave(nextSave)
    persist(nextSave)
  }, [])

  const nextLevel = useCallback(() => {
    if (!run) return
    if (run.bankLetter && !run.scoring) {
      const newSave = clearBankRunBadges({ ...saveRef.current }, run.bankLetter)
      saveRef.current = newSave
      setSave(newSave)
      setSummary(null)
      setScreen('menu')
      return
    }
    // Any practice level: DALEJ resumes the campaign at the frontier
    if (!run.scoring) {
      const p = saveRef.current.progress
      startLevel(p.level, p.score)
      return
    }
    const nxt = run.levelIdx1 + 1
    if (run.bankLetter) {
      const bankIndex = run.bankLetter.charCodeAt(0) - 65
      const bankEnd = (bankIndex + 1) * LEVELS_PER_GAME
      if (run.levelIdx1 >= bankEnd) {
        const score = engineRef.current?.score ?? run.score
        const nick = run.playerName
        const priorTable = run.ownBank ? saveRef.current.ownScoresByBank : saveRef.current.scoresByBank
        const prior = priorTable[run.bankLetter]?.find((entry) => entry.name === nick)?.score ?? 0
        const baseSave = { ...saveRef.current }
        let newSave = run.ownBank
          ? submitOwnBankScore(baseSave, run.bankLetter, score, run.levelIdx1, run.playerName)
          : submitBankScore(baseSave, run.bankLetter, score, run.levelIdx1, run.playerName)
        const updatedTable = run.ownBank ? newSave.ownScoresByBank : newSave.scoresByBank
        newSave = completeBankProgress(newSave, run.bankLetter)
        saveRef.current = newSave
        setSave(newSave)
        setSummary(null)
        setGameOver({
          score, newHigh: score > prior && (updatedTable[run.bankLetter]?.some((entry) => entry.name === nick && entry.score === score) ?? false),
          win: true, scoredRun: score > 0, savedNick: nick, bankLetter: run.bankLetter,
        })
        return
      }
      startLevel(nxt, engineRef.current?.score ?? run.score, run.bankLetter, run.ownBank)
      return
    }
    if (nxt > LEVEL_COUNT) {
      // campaign complete — the run ends here: the score is saved with the
      // menu nick and the campaign goes back to the zero state (A1/0)
      const score = engineRef.current?.score ?? run.score
      let newSave = submitScore({ ...saveRef.current }, score, run.levelIdx1, run.playerName)
      const savedNick = run.playerName
      newSave = resetProgress()
      setSave(newSave)
      setGameOver({ score, newHigh: true, win: true, scoredRun: true, savedNick })
      return
    }
    startLevel(nxt, engineRef.current?.score ?? run.score)
  }, [run, startLevel])

  const retryLevel = useCallback(() => {
    if (!run) return
    // reset gry = fresh board; score rewinds to the level-start value
    startLevel(run.levelIdx1, run.startScore, run.bankLetter, run.ownBank)
  }, [run, startLevel])

  const restartRun = useCallback(() => {
    // A replay of an already-cleared bank level remains a zero-score replay;
    // retry the same level instead of jumping to the player's frontier.
    if (run?.bankLetter && !run.scoring) {
      startLevel(run.levelIdx1, 0, run.bankLetter, run.ownBank)
      return
    }
    // On bank loss the checkpoint is the level where play stopped, with score
    // already reset to zero by onGameOver. Resume exactly from that checkpoint.
    if (run?.bankLetter) {
      const bankStart = gameStartLevel(run.bankLetter.charCodeAt(0) - 65)
      const saved = saveRef.current.bankProgress[run.bankLetter] ?? { furthestLevel: 0, currentLevel: 1, score: 0 }
      startLevel(bankStart + saved.currentLevel - 1, 0, run.bankLetter, run.ownBank)
      return
    }
    startLevel(1, 0)
  }, [run, startLevel])

  const leaveGame = useCallback((destination: 'menu' | 'c64-menu') => {
    let nextSave = { ...saveRef.current }
    if (nextSave.activeBankLock) nextSave = unlockBankPlayer(nextSave)
    if (run?.bankLetter) nextSave = clearBankRunBadges(nextSave, run.bankLetter)
    if (nextSave !== saveRef.current) {
      saveRef.current = nextSave
      setSave(nextSave)
    }
    // Commit the navigation first and detach the engine before touching audio.
    // A train-loop cleanup error must never swallow the MENU button click or
    // leave the running engine able to enqueue another loop chunk.
    engineRef.current = null
    setRun(null)
    setSummary(null)
    setGameOver(null)
    setScreen(destination)
    // Run audio teardown after this click handler has returned, so a slow or
    // unsupported WebAudio stop operation cannot delay/abort the screen change.
    window.setTimeout(() => {
      try {
        music.setTrainCount(0)
      } catch (error) {
        console.error('[game] Could not stop train audio while leaving the game:', error)
      }
    }, 0)
  }, [run])

  // The corner logo is an explicit escape to the app's main menu, even when
  // this run was launched from the original C64 bank selector.
  const backToMainMenu = useCallback(() => leaveGame('menu'), [leaveGame])
  // Every exit from gameplay returns to the app's own menu. The C64 menu is
  // opened only by the explicit MENU C64 control in the main menu.
  const backToMenu = useCallback(() => leaveGame('menu'), [leaveGame])
  const continueNextBank = useCallback(() => {
    if (!run?.bankLetter) return
    const nextIndex = run.bankLetter.charCodeAt(0) - 64
    if (nextIndex >= 12) {
      leaveGame('menu')
      return
    }
    startC64Bank(String.fromCharCode(65 + nextIndex))
  }, [run, startC64Bank, leaveGame])

  // Settings unmounts the game-loop hook, which freezes simulation time while
  // the settings screen is visible. Keep the engine phase unchanged: pausing it
  // also drops the station-reservation train loop to zero and restarts that
  // audio loop when the player returns.
  const settingsFromGame = useRef(false)
  const openSettings = () => {
    const en = engineRef.current
    settingsFromGame.current = !!en && (en.phase === 'running' || en.phase === 'resolving' || en.phase === 'paused')
    stopTurbo()
    setScreen('settings')
  }
  const closeSettings = () => {
    if (settingsFromGame.current) {
      settingsFromGame.current = false
      setScreen('game')
    } else {
      setScreen('menu')
    }
  }

  // ===== main loop: fixed 60Hz logic + interpolated render (in
  // game/useGameLoop.ts); every dependency is a ref, so the rAF closure
  // keeps zero state dependencies =====
  useGameLoop({ screen, run, engineRef, canvasRef, rafRef, fpsRef, optsRef, scaleRef, cursorRef, hoverRef, saveRef, phaseRef, setHudPhase, scoreRef, turboRef, timeRef, delRef, botsRef, kolRef, jankRef, fpsRefEl, hudOrders, boardCursorVisibleRef })

  // HIDDEN TAB = AUTO-PAUSE (sim + clock freeze when the board cannot be
  // seen; Chrome suspends rAF in occluded/hidden pages — without this the
  // level clock would burn while the tab is in the background). Auto-resume
  // on return, but only if WE paused it (a manual P-pause stays paused).
  const visPausedRef = useRef(false)
  useEffect(() => {
    const onVis = () => {
      const en = engineRef.current
      if (!en) return
      if (document.hidden) {
        if (en.phase === 'running' || en.phase === 'resolving') {
          en.setPhase('paused')
          visPausedRef.current = true
        }
      } else if (visPausedRef.current) {
        visPausedRef.current = false
        if (en.phase === 'paused') en.setPhase('running')
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  // Keyboard cursor movement shares the source's cell-grid repeat cadence.
  useEffect(() => {
    if (screen !== 'game') return
    let moveKey: string | null = null
    let moveTimer: number | null = null
    const stopMove = () => {
      moveKey = null
      if (moveTimer !== null) window.clearInterval(moveTimer)
      moveTimer = null
    }
    const onKey = (e: KeyboardEvent) => {
      const engine = engineRef.current
      if (!engine) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        if (engine.phase === 'running' && cursorRef.current) {
          engine.toggleAt(cursorRef.current.x, cursorRef.current.y)
        }
        return
      }
      if (e.key === 'p' || e.key === 'P') {
        if (engine.phase === 'running' || engine.phase === 'resolving') engine.setPhase('paused')
        else if (engine.phase === 'paused') engine.setPhase('running')
        return
      }
      const move = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]
      if (!move) return
      e.preventDefault()
      boardCursorVisibleRef.current = true
      if (!saveRef.current.settings.showDpad && c64PointerOverlayRef.current) {
        c64PointerOverlayRef.current.style.display = 'none'
      }
      if (moveKey === e.key) return
      stopMove()
      moveKey = e.key
      const [dx, dy] = move
      moveTimer = window.setInterval(() => {
        const active = engineRef.current
        if (!active || active.phase !== 'running') return
        cursorRef.current = stepGridCursor(cursorRef.current, active.level.W, active.level.H, dx, dy, CELL)
        hoverRef.current = junctionAtTile(active.level, cursorRef.current.x, cursorRef.current.y)
        if (saveRef.current.settings.showDpad) drawC64PointerOverlay(cursorRef.current, hoverRef.current)
      }, 100)
    }
    const onKeyUp = (e: KeyboardEvent) => { if (e.key === moveKey) stopMove() }
    const onBlur = () => stopMove()
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      stopMove()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [screen])

  const isDpadCursorMode = useCallback(() => {
    return !!engineRef.current && saveRef.current.settings.showDpad
  }, [])

  const pointerToBoard = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const level = engineRef.current?.level
    const c64Active = !!level && saveRef.current.settings.graphicsMode === 'c64' && /^[A-L][1-3]$/.test(level.name)
    // The C64 canvas itself is proportionally fitted, so its bounding box has
    // the same 312x192 aspect as the cropped raster. Map pointer positions
    // directly back to the active source coordinates.
    const x = c64Active
      ? ((clientX - rect.left) / rect.width) * C64_ACTIVE_WIDTH
      : (clientX - rect.left) / scaleRef.current
    const y = c64Active
      ? ((clientY - rect.top) / rect.height) * C64_ACTIVE_HEIGHT
      : (clientY - rect.top) / scaleRef.current
    // Only the active C64 picture is interactive; its removed border has no
    // target area. Non-C64/custom boards retain their original coordinate map.
    if (level && c64Active &&
      (x < 0 || y < 0 || x >= level.widthPx || y >= level.heightPx)) return null
    if (level && c64Active && !saveRef.current.settings.smoothC64Mouse) {
      return snapGridCursor({ x, y }, level.W, level.H, CELL)
    }
    return { x, y }
  }, [])

  // One CSS-only pointer layer: pointer movement updates two positioned spans,
  // never creates or redraws another canvas/context.
  const drawC64PointerOverlay = useCallback((point: { x: number; y: number } | null, hoverJunction: number) => {
    const overlay = c64PointerOverlayRef.current
    const canvas = canvasRef.current
    const engine = engineRef.current
    const settings = saveRef.current.settings
    const authenticC64 = settings.graphicsMode === 'c64' && !!engine && /^[A-L][1-3]$/.test(engine.level.name)
    const enabled = !!engine && (settings.showDpad || authenticC64)
    const renderWidth = authenticC64 ? C64_ACTIVE_WIDTH : engine?.level.widthPx ?? C64_ACTIVE_WIDTH
    const renderHeight = authenticC64 ? C64_ACTIVE_HEIGHT : engine?.level.heightPx ?? C64_ACTIVE_HEIGHT
    if (!overlay || !canvas) return
    const cursor = overlay.children[0] as HTMLSpanElement | undefined
    const hover = overlay.children[1] as HTMLSpanElement | undefined
    if (!cursor || !hover) return
    if (!point || !enabled) {
      overlay.style.display = 'none'
      canvas.style.cursor = authenticC64 && !settings.showDpad ? 'auto' : 'none'
      return
    }
    const rect = canvas.getBoundingClientRect()
    const scaleX = rect.width / renderWidth
    const scaleY = rect.height / renderHeight
    cursor.style.left = `${point.x / renderWidth * 100}%`
    cursor.style.top = `${point.y / renderHeight * 100}%`
    cursor.style.width = `${16 * scaleX}px`
    cursor.style.height = `${16 * scaleY}px`
    cursor.style.setProperty('--line-x', `${Math.max(0.6, 1.5 * scaleX)}px`)
    cursor.style.setProperty('--line-y', `${Math.max(0.6, 1.5 * scaleY)}px`)
    const junction = engine && hoverJunction >= 0 ? engine.level.junctions[hoverJunction] : undefined
    if (junction) {
      hover.style.display = 'block'
      hover.style.left = `${junction.vertex.px / renderWidth * 100}%`
      hover.style.top = `${junction.vertex.py / renderHeight * 100}%`
      hover.style.width = `${20 * scaleX}px`
      hover.style.height = `${20 * scaleY}px`
      hover.style.setProperty('--hover-line', `${2 * Math.max(scaleX, scaleY)}px`)
    } else hover.style.display = 'none'
    overlay.style.display = 'block'
    canvas.style.cursor = 'none'
  }, [])

  useLayoutEffect(() => {
    const engine = engineRef.current
    if (save.settings.showDpad && engine && cursorRef.current) {
      cursorRef.current = snapGridCursor(cursorRef.current, engine.level.W, engine.level.H, CELL)
      hoverRef.current = junctionAtTile(engine.level, cursorRef.current.x, cursorRef.current.y)
      drawC64PointerOverlay(cursorRef.current, hoverRef.current)
    } else {
      drawC64PointerOverlay(null, -1)
    }
  }, [drawC64PointerOverlay, save.settings.graphicsMode, save.settings.smoothC64Mouse, save.settings.showDpad, screen, run?.levelIdx1])

  const stopTurbo = useCallback(() => {
    turboPointerRef.current = null
    turboMouseRef.current = false
    turboLeftMouseRef.current = false
    if (engineRef.current) engineRef.current.speedMultiplier = 1
    setSpeedMultiplier(1)
  }, [])

  useEffect(() => {
    if (hudPhase !== 'running') stopTurbo()
  }, [hudPhase, stopTurbo])

  useEffect(() => {
    const cancel = () => stopTurbo()
    const onVisibility = () => { if (document.hidden) cancel() }
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', onVisibility)
    return () => { window.removeEventListener('blur', cancel); document.removeEventListener('visibilitychange', onVisibility) }
  }, [stopTurbo])

  const applyTurbo = useCallback((active: boolean) => {
    const engine = engineRef.current
    if (!engine) return
    const nextMultiplier = active ? c64TurboMultiplier(engine.params.tick) : 1
    if (engine.speedMultiplier === nextMultiplier) return
    engine.speedMultiplier = nextMultiplier
    setSpeedMultiplier(nextMultiplier)
  }, [])

  // Original $717E: with the cursor over a switch tile the press toggles the
  // switch and clears the turbo gate ($37 = 0). The turbo decision at $6DF5
  // needs the held fire AND $37 = $FF, so changing a switch releases the
  // turbo and the turbo needs a fresh press afterwards.
  const toggleSwitchAt = useCallback((x: number, y: number) => {
    const engine = engineRef.current
    if (!engine) return
    if (!engine.toggleAt(x, y)) return
    hoverRef.current = junctionAtTile(engine.level, x, y)
    turboGateRef.current.switchChanged()
    stopTurbo()
  }, [stopTurbo])

  const beginTurbo = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const engine = engineRef.current
    if (!engine || engine.phase !== 'running' || turboPointerRef.current !== null) return
    // A fresh press opens the original turbo gate ($37 = $FF).
    turboGateRef.current.turboPressed()
    turboPointerRef.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    applyTurbo(true)
  }, [applyTurbo])

  const endTurbo = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (turboPointerRef.current !== e.pointerId) return
    turboPointerRef.current = null
    applyTurbo(turboMouseRef.current || turboLeftMouseRef.current)
  }, [applyTurbo])

  // Mouse turbo can be held with the right button anywhere, or with left
  // fire away from a switch. Track each button separately so releasing one
  // while the other is still down does not cancel turbo.
  const beginMouseTurbo = useCallback((button: 0 | 2) => {
    const engine = engineRef.current
    const alreadyHeld = button === 0 ? turboLeftMouseRef.current : turboMouseRef.current
    if (!engine || engine.phase !== 'running' || alreadyHeld) return
    // A fresh press opens the original turbo gate ($37 = $FF).
    turboGateRef.current.turboPressed()
    if (button === 0) turboLeftMouseRef.current = true
    else turboMouseRef.current = true
    applyTurbo(true)
  }, [applyTurbo])

  const syncMouseTurbo = useCallback((buttons: number) => {
    if (turboLeftMouseRef.current && !(buttons & 1)) turboLeftMouseRef.current = false
    if (turboMouseRef.current && !(buttons & 2)) turboMouseRef.current = false
    applyTurbo(turboLeftMouseRef.current || turboMouseRef.current || turboPointerRef.current !== null)
  }, [applyTurbo])

  useEffect(() => {
    // Check the button mask on releases and movement: this also repairs state
    // if release occurs outside the board or browser window.
    const sync = (e: MouseEvent) => { if (!isTouchGeneratedMouse(e)) syncMouseTurbo(e.buttons) }
    window.addEventListener('mouseup', sync)
    window.addEventListener('mousemove', sync)
    return () => {
      window.removeEventListener('mouseup', sync)
      window.removeEventListener('mousemove', sync)
    }
  }, [syncMouseTurbo])

  // Touch and pen: a switch toggles on tap, holding anywhere else is turbo.
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current
    if (!engine || engine.phase !== 'running') return
    // The mouse is handled by the mouse events: a mouse reports pointerdown
    // only for the FIRST button that goes down, so the second button would
    // never be seen here. In authentic C64 D-pad mode the board cursor is
    // fixed to the grid and is controlled only by arrows/D-pad controls.
    if (e.pointerType === 'mouse' || isDpadCursorMode()) return
    const action = resolvePointerAction(e.pointerType, e.button)
    if (action === 'none') return
    e.preventDefault()
    const p = pointerToBoard(e.clientX, e.clientY)
    if (!p) return
    cursorRef.current = p
    const onSwitch = junctionAtTile(engine.level, p.x, p.y) >= 0
    applyPointerEffects(boardPointerEffects(action, onSwitch), {
      toggleSwitch: () => toggleSwitchAt(p.x, p.y),
      // touch: holding away from a switch is turbo
      startTurbo: () => beginTurbo(e),
    })
  }, [pointerToBoard, beginTurbo, toggleSwitchAt, isDpadCursorMode])

  // Left fire toggles a switch, or holds turbo away from switches; right
  // mouse remains a turbo-only hold anywhere on the board.
  const onMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current
    if (!engine || engine.phase !== 'running') return
    // Touch produces compatibility mouse events; those are already handled.
    if (isTouchGeneratedMouse(e.nativeEvent)) return
    const action = resolveMouseAction(e.button)
    if (action === 'none') return
    if (action === 'turbo') {
      if (!pointerToBoard(e.clientX, e.clientY)) return
      e.preventDefault()
      beginMouseTurbo(2)
      return
    }
    e.preventDefault()
    const p = pointerToBoard(e.clientX, e.clientY)
    if (!p) return
    cursorRef.current = p
    boardCursorVisibleRef.current = false
    hoverRef.current = junctionAtTile(engine.level, p.x, p.y)
    drawC64PointerOverlay(p, hoverRef.current)
    const onSwitch = hoverRef.current >= 0
    applyPointerEffects(boardPointerEffects(action, onSwitch), {
      toggleSwitch: () => toggleSwitchAt(p.x, p.y),
      startTurbo: () => beginMouseTurbo(0),
    })
  }, [pointerToBoard, beginMouseTurbo, toggleSwitchAt, drawC64PointerOverlay])

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current
    if (!engine) return
    const p = pointerToBoard(e.clientX, e.clientY)
    if (!p) {
      cursorRef.current = null
      hoverRef.current = -1
      boardCursorVisibleRef.current = false
      drawC64PointerOverlay(null, -1)
      return
    }
    hoverRef.current = junctionAtTile(engine.level, p.x, p.y)
    if (e.pointerType === 'mouse') {
      cursorRef.current = p
      boardCursorVisibleRef.current = false
      drawC64PointerOverlay(p, hoverRef.current)
    }
  }, [pointerToBoard, drawC64PointerOverlay])

  const onPointerLeave = useCallback(() => {
    if (isDpadCursorMode()) return
    cursorRef.current = null
    hoverRef.current = -1
    boardCursorVisibleRef.current = false
    drawC64PointerOverlay(null, -1)
  }, [isDpadCursorMode, drawC64PointerOverlay])

  const dpadMove = useCallback((dx: number, dy: number) => {
    const engine = engineRef.current
    if (!engine) return
    cursorRef.current = snapGridCursor(cursorRef.current ?? gridCellCenter(0, 0, CELL), engine.level.W, engine.level.H, CELL)
    cursorRef.current = stepGridCursor(cursorRef.current, engine.level.W, engine.level.H, dx, dy, CELL)
    boardCursorVisibleRef.current = true
    hoverRef.current = junctionAtTile(engine.level, cursorRef.current.x, cursorRef.current.y)
    drawC64PointerOverlay(cursorRef.current, hoverRef.current)
  }, [drawC64PointerOverlay])

  const dpadToggle = useCallback(() => {
    const engine = engineRef.current
    if (!engine || engine.phase !== 'running') return
    if (cursorRef.current) engine.toggleAt(cursorRef.current.x, cursorRef.current.y)
    if (cursorRef.current) drawC64PointerOverlay(cursorRef.current, junctionAtTile(engine.level, cursorRef.current.x, cursorRef.current.y))
  }, [drawC64PointerOverlay])

  const setSettings = useCallback((s: Partial<Settings>) => {
    // Music and FX are independent channels. The shared resolver handles the
    // master-output reset and the C64-switch rule without coupling MUSIC to FX.
    const patch = resolveAudioSettingsPatch(s)

    // Commit the controlled checkbox/settings state before calling WebAudio.
    // A browser audio error must not leave the C64 SOUND checkbox stuck ON
    // after its internal output mode has already switched.
    const next = { ...saveRef.current, settings: { ...saveRef.current.settings, ...patch } }
    saveRef.current = next
    setSave(next)
    try { persist(next) } catch (error) { console.error('[settings] Could not persist preferences:', error) }

    const applyAudio = (action: () => void) => {
      try { action() } catch (error) { console.error('[settings] Audio mode change failed:', error) }
    }
    // AUDIO ON is the master browser permission switch and must be handled in
    // the same click stack to satisfy Safari/iOS autoplay restrictions.
    if (patch.audioOn !== undefined) {
      applyAudio(() => music.setAudioEnabled(patch.audioOn!))
    }
    if (patch.c64SoundOn !== undefined) {
      applyAudio(() => music.setC64SoundEnabled(patch.c64SoundOn!))
      // Treat persisted mode toggles as the source of truth when crossing
      // between SID and HD output; reassert the selected mode on the new path.
      if (next.settings.audioOn && next.settings.musicOn) applyAudio(() => music.start())
      else if (next.settings.audioOn && next.settings.sfxOn) applyAudio(() => music.unlockSfx())
    }

    if (patch.musicOn !== undefined) {
      if (patch.musicOn) {
        applyAudio(() => music.start())
        audioPrefsUnlockedRef.current = true
      } else applyAudio(() => music.stop())
    }
    if (patch.sfxOn === true) {
      applyAudio(() => music.unlockSfx())
      audioPrefsUnlockedRef.current = true
    } else if (patch.sfxOn === false) {
      applyAudio(() => music.setSfxEnabled(false))
    }
    if (patch.sidProfile) applyAudio(() => music.setSidProfile(patch.sidProfile!))
  }, [])

  // level info lives in the SIDE panel, not on the board

  if (screen === 'menu' || screen === 'scores' || screen === 'settings' || screen === 'help' || screen === 'editor' || screen === 'intro' || screen === 'c64-menu') {
    return (
      <>
      {screen !== 'editor' && <LanguageSwitcher language={save.settings.language} onChange={(language) => setSettings({ language })} />}
      <FsButton />
      <Menus
        screen={screen}
        setScreen={setScreen}
        save={save}
        settingsScoredRun={settingsFromGame.current && !!run?.scoring}
        settingsPreviewLevel={settingsFromGame.current ? run?.levelIdx1 : undefined}
        setSettings={setSettings}
        onSelectPlayer={(name) => {
          setSave((prev) => {
            const next = selectPlayer({ ...prev }, name)
            saveRef.current = next
            return next
          })
        }}
        onAddPlayer={(name) => {
          setSave((prev) => {
            const next = addPlayer({ ...prev }, name)
            saveRef.current = next
            return next
          })
        }}
        onStart={(lvl) => startLevel(lvl, 0)}
        onStartBankLevel={startOwnBankLevel}
        onStartC64Bank={startC64Bank}
        selectedC64Bank={selectedC64Bank}
        onC64BankChange={selectMenuBank}
        bankProgress={save.bankProgress}
        bankUnlocked={save.bankUnlocked}
        onResetBankProgress={(bank) => {
          setSave((prev) => resetBankProgress({ ...prev }, bank))
          showToast(`Progres banku ${bank} wyzerowany.`)
        }}
        onResetBankLevels={(bank) => {
          setSave((prev) => resetBankLevels({ ...prev }, bank))
          showToast(`Poziomy banku ${bank} zablokowane.`)
        }}
        onUnlockBank={(bank) => {
          setSave((prev) => unlockBankLevels({ ...prev }, bank))
          showToast(`Poziomy banku ${bank} odblokowane.`)
        }}
        onSaveBoard={(b) => {
          setSave((prev) => {
            const next = { ...prev, customBoards: [...prev.customBoards.filter((x) => x.name !== b.name), b] }
            persist(next)
            return next
          })
        }}
        onDeleteBoard={(nm, bank) => {
          setSave((prev) => {
            const next = { ...prev, customBoards: prev.customBoards.filter((x) => !(x.name === nm && (x.bank ?? 'M') === bank)) }
            persist(next)
            return next
          })
        }}
        onImportBoards={(bs) => {
          setSave((prev) => {
            const merged = [...prev.customBoards.filter((x) => !bs.some((b) => b.name === x.name)), ...bs]
            const next = { ...prev, customBoards: merged.slice(0, 40) }
            persist(next)
            return next
          })
        }}
        showToast={showToast}
        onCloseSettings={closeSettings}
      />
      </>
    )
  }

  return (
    <div className={`app appGame ${save.settings.graphicsMode === 'c64' ? 'appGameC64' : 'appGameHd'}`}>
      {/* Fixed transparent controls share one order in HD and authentic C64. */}
      <div className="gameTop">
        <div className="gtLeft" />
        <div className="gtRight">
          <button
            className="chip"
            onClick={() => {
              const en = engineRef.current
              if (!en) return
              if (en.phase === 'paused') en.setPhase('running')
              else if (en.phase === 'running' || en.phase === 'resolving') en.setPhase('paused')
            }}
            title={hudPhase === 'paused' ? tx('START') : tx('PAUZA')}
            aria-label={hudPhase === 'paused' ? tx('START') : tx('PAUZA')}
          >
            {hudPhase === 'paused' ? '▶' : '⏸'}
          </button>
          <button className="chip" onClick={retryLevel} disabled={hudPhase === 'paused'} title={tx("RESTART POZIOMU")} aria-label={tx("RESTART POZIOMU")}>↻</button>
          <button type="button" className="chip gtMenuExit" onClick={backToMainMenu} title={tx("WYJŚCIE DO MENU")} aria-label={tx("WYJŚCIE DO MENU")}>{tx('MENU')}</button>
          <button type="button" className="chip" onClick={openSettings} title={tx("USTAWIENIA")} aria-label={tx("Ustawienia")}>⚙</button>
          <FsButton inline />
        </div>
      </div>
      <div className="gameSide">
        {run && <span className="stat">{tx("Poziom:")} <b>{run.levelIdx1 > LEVEL_COUNT ? tx('WŁASNY') : `${gameLetterOf(run.levelIdx1)} ${String(run.levelIdx1).padStart(3, '0')}/${LEVEL_COUNT}`}</b></span>}
        <span className="stat">{tx("WYNIK")} <b ref={scoreRef} className={run && !run.scoring ? 'statTrain' : ''}>0</b></span>
        <span className="stat">{tx("CZAS")} <b ref={timeRef} className={run && effectiveTrainers(save.settings, run.scoring).infiniteTime ? 'statTimeInf' : ''}>{run && effectiveTrainers(save.settings, run.scoring).infiniteTime ? '∞' : String(Math.max(0, Math.ceil(engineRef.current?.timeLeft ?? 0)))}</b></span>
        <span className="stat" title={tx("Pozostała pula kolizji")}>{tx("KOLIZJE")} <b ref={kolRef}>0</b></span>
        <span className="stat">{tx("DOSTAWY")} <b ref={delRef}>0/1</b></span>
        <span className="stat">{tx("BOTY")} <b ref={botsRef}>0</b></span>
        <span className="stat" title={tx("Punkty naliczane za turbo")}>{tx("BONUS TURBO")} <b ref={turboRef}>0</b></span>
        <button className="speedControl" onPointerDown={beginTurbo} onPointerUp={endTurbo} onPointerCancel={endTurbo} onLostPointerCapture={endTurbo} onContextMenu={(e) => e.preventDefault()} title={tx("Przytrzymaj, aby przyspieszyć")}>{speedMultiplier === 1 ? tx('TURBO · TRZYMAJ') : `TURBO ${speedMultiplier}×`}</button>
        {save.settings.showFps && (
          <span className="stat" title={tx("najgorsza klatka w ostatnich 60 s")}>
            <b ref={fpsRefEl}>0</b> FPS · <b ref={jankRef}>0</b> ms
          </span>
        )}
      </div>
      <div className="stage" ref={stageRef}>
          <div className="gameCrtScreen" data-graphics-mode={save.settings.graphicsMode}>
          <canvas className="gameCanvas"
            style={{ cursor: save.settings.graphicsMode === 'c64' && !save.settings.showDpad && !!engineRef.current && /^[A-L][1-3]$/.test(engineRef.current.level.name) ? 'auto' : 'none' }}
            ref={canvasRef}
            onPointerDown={onPointerDown}
            onMouseDown={onMouseDown}
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
            onPointerUp={endTurbo}
            onPointerCancel={endTurbo}
            onLostPointerCapture={endTurbo}
            onContextMenu={(e) => e.preventDefault()}
          />
          <div ref={c64PointerOverlayRef} className="c64PointerOverlay" aria-hidden="true">
            <span className="c64CursorMark"><i /></span>
            <span className="c64HoverMark" />
          </div>
          </div>
          {save.settings.showDpad && hudPhase === 'running' && (
            <div className="dpadWrap"><DPad onMove={dpadMove} onToggle={dpadToggle} language={save.settings.language} /></div>
          )}
          {hudPhase === 'paused' && (
            <div className="overlay"><div className="panelbox bigmsg"><h1>{tx("PAUZA")}</h1><button className="primary" onClick={() => engineRef.current?.setPhase('running')}>{tx("WRÓĆ DO GRY")}</button></div></div>
          )}
          {summary && hudPhase === 'levelclear' && (
            <div className="overlay">
              <div className="panelbox bigmsg">
                <h1>{tx("POZIOM ZALICZONY!")}</h1>
                {run?.scoring ? <>
                  <div className="score">{summary.level}</div>
                  <LevelScoreBreakdown summary={summary} language={save.settings.language} />
                </> : <p>{tx("Trening — bez punktów i zmiany postępu kampanii.")}</p>}
                <p>
                {run?.bankLetter
                  ? run.levelIdx1 % LEVELS_PER_GAME === 0
                    ? tx(`BANK ${run.bankLetter} UKOŃCZONY — WYNIK ZOSTANIE ZAPISANY`)
                    : `${tx('Następny poziom w banku')} ${run.bankLetter}: ${levelName(run.levelIdx1 + 1)}`
                  : run && !run.scoring ? `${tx('Powrót do kampanii:')} ${levelName(save.progress.level)}` : run && run.levelIdx1 < LEVEL_COUNT
                    ? run.levelIdx1 % 9 === 0
                      ? `${tx('Hasło do gry')} ${gameLetterOf(run.levelIdx1 + 1)}: ${PASSWORDS[run.levelIdx1 / 9 - 1]}`
                      : `${tx('Następny poziom:')} ${levelName(run.levelIdx1 + 1)}`
                    : tx('KAMPANIA UKOŃCZONA!')}
              </p>
                {run && (run.bankLetter || !run.scoring || run.levelIdx1 < LEVEL_COUNT)
                  ? <button className="primary" onClick={nextLevel}>{tx('NASTĘPNY POZIOM')}</button>
                  : <button className="primary" onClick={backToMenu}>{tx("DO MENU")}</button>}
              </div>
            </div>
          )}
          {gameOver && (
            <div className="overlay">
              <div className="panelbox bigmsg">
                <h1>{gameOver.bankLetter && gameOver.win ? tx(`BANK ${gameOver.bankLetter} UKOŃCZONY!`) : gameOver.win ? tx('KAMPANIA UKOŃCZONA!') : gameOver.newHigh ? tx('NOWY REKORD!') : tx('KONIEC GRY')}</h1>
                <div className="score">{gameOver.score}</div>
                <p>{gameOver.bankLetter
                  ? gameOver.win ? tx(`Bank ${gameOver.bankLetter} ukończony.`) : engineRef.current?.overCause === 'crashes' ? tx('Licznik kolizji spadł do zera.') : tx('Czas minął.')
                  : gameOver.win ? tx('Kampania ukończona — 108/108!') : engineRef.current?.overCause === 'crashes' ? tx('Licznik kolizji spadł do zera.') : tx('Czas minął.')}</p>
                {gameOver.scoredRun ? (
                  <p>{tx('Zapisano na liście:')} {gameOver.bankLetter ? `${tx('Bank')} ${gameOver.bankLetter} — ` : ''}<b>{gameOver.savedNick}</b> — {gameOver.score}</p>
                ) : gameOver.bankLetter ? (
                  <p>{tx('Wynik nie zmieścił się na liście hi-score.')}</p>
                ) : (
                  <p>{tx("Trening — bez listy wyników.")}</p>
                )}
                {gameOver.bankLetter && gameOver.win ? (
                  <>
                    {gameOver.bankLetter !== 'L' && <button className="primary" onClick={continueNextBank}>{tx('NASTĘPNA PULA')}</button>}
                    {' '}<button onClick={backToMenu}>{tx('DO MENU')}</button>
                  </>
                ) : !gameOver.win ? (
                  <button className="primary" onClick={gameOver.bankLetter ? restartRun : retryLevel}>{tx('JESZCZE RAZ')}</button>
                ) : gameOver.scoredRun ? (
                  <>
                    <button className="primary" onClick={restartRun}>{tx('OD NOWA')}</button>
                    {' '}<button onClick={backToMenu}>{tx('DO MENU')}</button>
                  </>
                ) : (
                  <>
                    <button className="primary" onClick={retryLevel}>{tx('JESZCZE RAZ')}</button>
                    {' '}<button onClick={backToMenu}>{tx('MENU')}</button>
                  </>
                )}
              </div>
            </div>
          )}
          {toast && <div className="toast">{toast}</div>}
        </div>
    </div>
  )
}

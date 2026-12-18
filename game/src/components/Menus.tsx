import { useEffect, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react'
import { MenuBoard } from './menu/MenuBoard'
import { translate } from '../game/i18n'
import { BoardEditor } from './menu/BoardEditor'
import { C64IntroPlayer } from './menu/C64IntroPlayer'
import { C64OriginalMenu } from './menu/C64OriginalMenu'
import { Engine, type EngineEvents } from '../game/engine'
import { gfxUrl } from '../game/render'
import { gameStartLevel, levelMeta, CELL, registerCustomLevel, buildGraph, type LevelGraph } from '../game/level'
import { CRT_MODE_DEFAULTS, DEFAULT_CUSTOM_PARAMS, normalizePlayerName, isBankLevelCompleted, type SaveData, type Settings, type CustomBoard } from '../game/storage'
import { C64_CRT_PALETTE_LABELS, isC64PaletteModeActive, type C64CrtPalette } from '../game/render/crtPalette'
import { customRaw, connsFromEdges, edgesFromConns, validateDraft, EDITOR_W, EDITOR_H, EDITOR_PIECES, PIECE_ERASE, EDITOR_MAX_STATIONS, iconEdges } from '../game/customBoard'

import { BUILD_ID } from '../game/build'
import { ALLOW_INFINITE_TIME_IN_SCORED_GAME, ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME } from '../game/trainers'

type Screen = 'menu' | 'scores' | 'settings' | 'help' | 'editor' | 'game' | 'intro' | 'c64-menu'

interface Props {
  screen: Screen
  setScreen: (s: Screen) => void
  save: SaveData
  settingsScoredRun: boolean
  settingsPreviewLevel?: number
  setSettings: (s: Partial<Settings>) => void
  onSelectPlayer: (name: string) => void
  onAddPlayer: (name: string) => void
  onStart: (level: number) => void
  onStartBankLevel: (bank: string, localLevel: number) => void
  onStartC64Bank: (bank: string) => void
  selectedC64Bank: string
  onC64BankChange: (bank: string) => void
  onResetBankProgress: (bank: string) => void
  onResetBankLevels: (bank: string) => void
  bankProgress: SaveData['bankProgress']
  bankUnlocked: SaveData['bankUnlocked']
  onCloseSettings: () => void
  onUnlockBank: (bank: string) => void
  onSaveBoard: (b: CustomBoard) => void
  onDeleteBoard: (name: string, bank: string) => void
  onImportBoards: (bs: CustomBoard[]) => void
  showToast: (msg: string) => void
}

export function Menus({ screen, setScreen, save, settingsScoredRun, settingsPreviewLevel, setSettings, onSelectPlayer, onAddPlayer, onStart, onStartBankLevel, onStartC64Bank, selectedC64Bank, onC64BankChange, onResetBankProgress, onResetBankLevels, bankProgress, bankUnlocked, onUnlockBank, onSaveBoard, onDeleteBoard, onImportBoards, showToast, onCloseSettings }: Props) {
  // The browser menu is bank-first: level choices are local to the selected bank.
  const [levelSel, setLevelSel] = useState(() => Math.min(9, Math.max(1, bankProgress[selectedC64Bank]?.currentLevel ?? 1)))
  const [playerDraft, setPlayerDraft] = useState(save.playerName)
  const [addingPlayer, setAddingPlayer] = useState(false)
  const [playerDropOpen, setPlayerDropOpen] = useState(false)
  const playerDropRef = useRef<HTMLDivElement | null>(null)
  const [levelDropOpen, setLevelDropOpen] = useState(false)
  const levelDropRef = useRef<HTMLDivElement | null>(null)
  const selectedLevelOptionRef = useRef<HTMLButtonElement | null>(null)
  const [scoresFromC64, setScoresFromC64] = useState(false)
  const [confirmLevels, setConfirmLevels] = useState(false)
  const [confirmProgress, setConfirmProgress] = useState(false)
  const [editBoard, setEditBoard] = useState<CustomBoard | null>(null)
  const [editorDraftBank, setEditorDraftBank] = useState(selectedC64Bank >= 'M' ? selectedC64Bank : 'M')
  const editorReturnScreen = useRef<Screen>('menu')
  const onPlayCustom = (b: CustomBoard) => onStart(registerCustomLevel(customRaw(b), { ...DEFAULT_CUSTOM_PARAMS, ...b.params }))
  const tx = (phrase: string) => translate(save.settings.language, phrase)
  const commitPlayerDraft = () => {
    const name = normalizePlayerName(playerDraft)
    if (!name) {
      setPlayerDraft(save.playerName)
      setAddingPlayer(false)
      return
    }
    onAddPlayer(name)
    setPlayerDraft(name)
    setAddingPlayer(false)
  }
  const crtEffectsEnabled = save.settings.crtEnabled
  const palettePassEnabled = !crtEffectsEnabled && save.settings.crtPalette !== 'current'
  const crt = {
    enabled: crtEffectsEnabled || palettePassEnabled,
    effectsEnabled: crtEffectsEnabled,
    antialiasing: crtEffectsEnabled && save.settings.crtAntialiasing,
    rasterWidth: save.settings.crtRasterWidth,
    intensity: crtEffectsEnabled ? save.settings.crtIntensity : 0,
    colorMode: crtEffectsEnabled ? save.settings.crtColorMode : 'color' as const,
    palette: save.settings.crtPalette,
  }

  // Confirmations expire and cannot survive leaving/reopening settings.
  useEffect(() => {
    if (screen !== 'settings') { setConfirmLevels(false); setConfirmProgress(false); return }
    if (!confirmLevels && !confirmProgress) return
    const timer = window.setTimeout(() => { setConfirmLevels(false); setConfirmProgress(false) }, 3500)
    return () => window.clearTimeout(timer)
  }, [screen, confirmLevels, confirmProgress])

  const bankIndex = selectedC64Bank.charCodeAt(0) - 65
  const isGameBank = bankIndex >= 0 && bankIndex < 12
  const isEmptyStarterProfile = save.players.length === 1 && save.players[0]?.name === 'PLAYER' &&
    Object.keys(save.players[0].bankProgress).length === 0 && Object.keys(save.players[0].bankUnlocked).length === 0
  const bankLevelStart = isGameBank ? gameStartLevel(bankIndex) : 0
  const selectedGlobalLevel = isGameBank ? bankLevelStart + levelSel - 1 : 0
  const currentBankProgress = bankProgress[selectedC64Bank] ?? { furthestLevel: 0, currentLevel: 1, score: 0 }
  const allLevelsUnlocked = bankUnlocked[selectedC64Bank] === true
  const maxSelectableLevel = isGameBank
    ? allLevelsUnlocked ? 9 : Math.max(1, Math.min(9, currentBankProgress.furthestLevel + 1))
    : 0
  const selectedLevelClearedThisRun = (currentBankProgress.clearedThisRun ?? []).includes(levelSel)
  const selectedLevelCompleted = isBankLevelCompleted(save, selectedC64Bank, levelSel)
  const selectedEditorBank = selectedC64Bank >= 'M' && selectedC64Bank <= 'X' ? selectedC64Bank : 'M'
  const formatLevelOption = (localLevel: number) => {
    const meta = levelMeta(bankLevelStart + localLevel - 1)
    return `${selectedC64Bank}${localLevel} · ${meta.time} · ${meta.orders} ${tx('DOSTAWY').toLocaleLowerCase(save.settings.language === 'pl' ? 'pl-PL' : 'en-US')}`
  }

  useEffect(() => {
    setLevelSel(Math.min(maxSelectableLevel || 1, currentBankProgress.currentLevel))
    setLevelDropOpen(false)
  }, [selectedC64Bank, save.playerName, currentBankProgress.currentLevel, maxSelectableLevel])
  useEffect(() => {
    setPlayerDraft(save.playerName)
    setPlayerDropOpen(false)
  }, [save.playerName, selectedC64Bank])
  useEffect(() => {
    if (!playerDropOpen) return
    const onDown = (event: MouseEvent) => {
      if (playerDropRef.current && !playerDropRef.current.contains(event.target as Node)) setPlayerDropOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPlayerDropOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [playerDropOpen])
  const resetLevels = () => {
    onResetBankLevels(selectedC64Bank)
    setLevelSel(1)
  }
  const selectBank = (bank: string) => {
    onC64BankChange(bank)
    setLevelSel(bankProgress[bank]?.currentLevel ?? 1)
  }
  const openEditorForBank = (bank: string) => {
    editorReturnScreen.current = 'menu'
    setEditBoard(null)
    setScreen('editor')
    setEditorDraftBank(bank)
  }
  // a screen change starts from the top of the page container (the board
  // preview is absolutely positioned against it)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    wrapRef.current?.scrollTo(0, 0)
  }, [screen])

  // Level list keeps the menu's original custom dropdown appearance.
  useEffect(() => {
    if (!levelDropOpen) return
    const list = levelDropRef.current?.querySelector('.wlist') as HTMLElement | null
    const selected = selectedLevelOptionRef.current
    if (list && selected) list.scrollTop = selected.offsetTop + selected.offsetHeight / 2 - list.clientHeight / 2
    const onDown = (event: MouseEvent) => {
      if (levelDropRef.current && !levelDropRef.current.contains(event.target as Node)) setLevelDropOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLevelDropOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [levelDropOpen])

  const start = () => {
    if (!isGameBank) {
      openEditorForBank(selectedC64Bank)
      return
    }
    if (levelSel > maxSelectableLevel) {
      showToast(tx(`DOSTĘPNE POZIOMY BANKU ${selectedC64Bank}: 1–${maxSelectableLevel}`))
      return
    }
    onStartBankLevel(selectedC64Bank, levelSel)
  }

  // the wozzle-style card: menu at the TOP, board preview behind.
  // showBoard=false for the EDITOR: the preview engine re-fit itself to the
  // (much taller) editor page every render and its canvas — absolutely
  // positioned inset:0 with NO max-width — spilled past the narrow editor
  // card as full-width dirt strips ("the tape"); the editor has its own
  // draft canvas and needs no campaign preview behind it
  const card = (title: ReactNode, sub: ReactNode, close: (() => void) | null, inner: ReactNode, showBoard = true, titleFullWidth = false) => (
    <div className="wwrap" ref={wrapRef}>
      {showBoard && <MenuBoard
        key={screen === 'settings' && settingsPreviewLevel ? `game-${settingsPreviewLevel}` : `${selectedC64Bank}-${levelSel}`}
        levelIdx1={screen === 'settings' && settingsPreviewLevel ? settingsPreviewLevel : selectedGlobalLevel || 1}
        graphicsMode={save.settings.graphicsMode}
        crt={crt}
      />}
      <div className={`wcard ${screen === 'menu' ? 'menuHomeCard' : ''}`}>
        {titleFullWidth ? (
          <div className="wmainTitle">
            <div className="wtitle">{typeof title === 'string' ? tx(title) : title}</div>
            {sub ? <div className="wsub">{sub}</div> : null}
          </div>
        ) : (
          <div className="whead">
            <div>
              <div className="wtitle">{typeof title === 'string' ? tx(title) : title}</div>
              {sub ? <div className="wsub">{sub}</div> : null}
            </div>
            {close && (
              <div className="wheadBtns">
                <button className="wbtn small muted" onClick={close} aria-label={tx('Zamknij')}>✕</button>
              </div>
            )}
          </div>
        )}
        {inner}
      </div>
    </div>
  )

  if (screen === 'intro') {
    return <C64IntroPlayer onExit={() => setScreen('menu')} onMenu={() => setScreen('menu')} crt={crt} />
  }

  if (screen === 'c64-menu') {
    return (
      <C64OriginalMenu
        onExit={() => setScreen('menu')}
        onStartBank={onStartC64Bank}
        onScores={(bank) => {
          onC64BankChange(bank)
          setScoresFromC64(true)
          setScreen('scores')
        }}
        initialBank={selectedC64Bank}
        onBankChange={onC64BankChange}
        crt={crt}
        onEditor={() => {
          editorReturnScreen.current = 'c64-menu'
          setEditBoard(null)
          setEditorDraftBank(selectedEditorBank)
          setScreen('editor')
        }}
      />
    )
  }

  if (screen === 'menu') {
    const trainer = save.settings.trainerTime
    return card(
      <img className="menuTitleLogo" src={gfxUrl('gfx/c64/menu-title-logo.png')} alt="LOCOMOTION" />,
      <a className="wsubLink" href="https://loleus.github.io/" target="_blank" rel="noreferrer">{tx('Ported by LUKAMI (c)2026')}</a>, null, (
      <>
        <div className="playerProgressRow">
          <div className="playerRosterRow">
            <div className="playerNameControl">
              {addingPlayer ? (
                <input autoFocus className="winput playerRosterInput" value={playerDraft} maxLength={12}
                  placeholder={tx('PLAYER NAME')}
                  aria-label={tx('Wpisz nowego gracza')}
                  title={tx('Dodaj nowego gracza')}
                  onChange={(event) => setPlayerDraft(event.target.value.slice(0, 12))}
                  onBlur={commitPlayerDraft}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') { event.preventDefault(); commitPlayerDraft() }
                    if (event.key === 'Escape') { setAddingPlayer(false); setPlayerDraft(save.playerName) }
                  }} />
              ) : (
                <div className="playerPicker" ref={playerDropRef}>
                  <button type="button" className={`playerPickerBtn ${playerDropOpen ? 'open' : ''}`}
                    aria-haspopup="listbox" aria-expanded={playerDropOpen}
                    aria-label={tx('Wybierz gracza')}
                    title={tx('Wybierz gracza')}
                    onClick={() => {
                      if (isEmptyStarterProfile) {
                        setPlayerDraft('')
                        setAddingPlayer(true)
                      } else {
                        setPlayerDropOpen((open) => !open)
                      }
                    }}>
                    {!isEmptyStarterProfile && <span className="playerPickerArrow" aria-hidden="true">{playerDropOpen ? '▲' : '▼'}</span>}
                    <span className="playerPickerName">{isEmptyStarterProfile ? tx('Add new player...') : save.playerName}</span>
                    {isGameBank && !isEmptyStarterProfile && <span className="playerPickerScore">{currentBankProgress.score}</span>}
                  </button>
                  {playerDropOpen && <div className="playerPickerList" role="listbox" aria-label={tx('Wybierz gracza')}>
                    <button type="button" role="option" aria-selected="false"
                      className="playerPickerOption playerPickerAddOption"
                      onClick={() => {
                        setPlayerDropOpen(false)
                        setPlayerDraft('')
                        setAddingPlayer(true)
                      }}>
                      <span className="playerPickerOptionName">{tx('Add new player...')}</span>
                    </button>
                    {save.players.filter((player) => !isEmptyStarterProfile || player.name !== 'PLAYER').map((player) => {
                      const score = player.bankProgress[selectedC64Bank]?.score ?? 0
                      const selected = player.name === save.playerName
                      return <button key={player.name} type="button" role="option" aria-selected={selected}
                        className={`playerPickerOption ${selected ? 'selected' : ''}`}
                        onClick={() => {
                          setPlayerDraft(player.name)
                          onSelectPlayer(player.name)
                          setPlayerDropOpen(false)
                        }}>
                        <span className="playerPickerOptionName">{player.name}</span>
                        {isGameBank && <span className="playerPickerOptionScore">{score}</span>}
                      </button>
                    })}
                  </div>}
                </div>
              )}
            </div>
          </div>
          <div className="bankProgressPicker">
            {isGameBank && <div className="wsel menuSel bankLevelSelect" ref={levelDropRef}>
              <button type="button" aria-haspopup="listbox" aria-expanded={levelDropOpen}
                aria-label={`${tx('Poziom banku')} ${selectedC64Bank}: ${selectedC64Bank}${levelSel}`}
                className={`wselBtn ${levelDropOpen ? 'open' : ''}`} onClick={() => setLevelDropOpen((open) => !open)}>
                <span>{formatLevelOption(levelSel)}</span><span aria-hidden="true">{levelDropOpen ? '▲' : '▼'}</span>
              </button>
              {levelDropOpen && <div className="wlist" role="listbox" aria-label={`${tx('Poziomy banku')} ${selectedC64Bank}`}>
                {Array.from({ length: maxSelectableLevel }, (_, index) => index + 1).map((local) => {
                  const selected = local === levelSel
                  const cleared = (currentBankProgress.clearedThisRun ?? []).includes(local)
                  return <button key={local} ref={selected ? selectedLevelOptionRef : undefined} type="button" role="option"
                    aria-selected={selected}
                    className={`wopt ${selected ? 'sel' : ''} ${cleared ? 'cleared' : ''}`}
                    onClick={() => { setLevelSel(local); setLevelDropOpen(false) }}>
                    <span>{formatLevelOption(local)}</span><span className="levelBadge" aria-label={cleared ? 'Ukończony w tej grze' : undefined}>{cleared ? '✓' : ''}</span>
                  </button>
                })}
              </div>}
            </div>}
          </div>
        </div>
        {isGameBank && <div className={`levelInfoPanel ${selectedLevelCompleted ? 'cleared' : ''}`}>
          <span>{formatLevelOption(levelSel)}</span>
          <strong>{selectedLevelCompleted ? 'NO SCORING' : `${currentBankProgress.score} ${tx('WYNIK').toLocaleLowerCase(save.settings.language === 'pl' ? 'pl-PL' : 'en-US')}`}</strong>
        </div>}

        <div className="bankSelectGrid" role="group" aria-label={tx('Wybór banku A–X')}>
          {'ABCDEFGHIJKLMNOPQRSTUVWX'.split('').map((bank, index) => (
            <button key={bank} type="button"
              className={`bankSelectButton ${selectedC64Bank === bank ? 'selected' : ''} ${index >= 12 ? 'editorBank' : 'gameBank'}`}
              aria-pressed={selectedC64Bank === bank} aria-label={`${tx(index < 12 ? 'Gra' : 'Edytor')} bank ${bank}`}
              onClick={() => selectBank(bank)}>{bank}</button>
          ))}
        </div>
        <div className="wgroup menuAudioGroup">
          <div className="wgrid3 audioControlRow menuAudioRow">
            <button type="button" disabled={!save.settings.audioOn}
              className={`wbtn menuMusic ${save.settings.audioOn && save.settings.musicOn ? 'on-cyan' : 'muted'}`}
              aria-pressed={save.settings.audioOn && save.settings.musicOn}
              aria-label={`${tx('MUZYKA')} ${save.settings.audioOn && save.settings.musicOn ? tx('ON') : tx('OFF')}`}
              onClick={() => setSettings({ musicOn: !save.settings.musicOn })}>{tx('MUZYKA')}</button>
            <button type="button"
              className={`wbtn menuAudioPower ${save.settings.audioOn ? 'on-green' : 'muted'}`}
              aria-pressed={save.settings.audioOn}
              onClick={() => setSettings({ audioOn: !save.settings.audioOn })}>
              {tx('AUDIO')} {save.settings.audioOn ? tx('ON') : tx('OFF')}
            </button>
            <button type="button" disabled={!save.settings.audioOn}
              className={`wbtn menuSfx ${save.settings.audioOn && save.settings.sfxOn ? 'on-cyan' : 'muted'}`}
              aria-pressed={save.settings.audioOn && save.settings.sfxOn}
              aria-label={`${tx('FX')} ${save.settings.audioOn && save.settings.sfxOn ? tx('ON') : tx('OFF')}`}
              onClick={() => setSettings({ sfxOn: !save.settings.sfxOn })}>{tx('FX')}</button>
          </div>
        </div>

        <div className="wgrid3">
          <button className="wbtn" onClick={() => setScreen('settings')}>{tx('USTAWIENIA')}</button>
          <button className="wbtn" onClick={() => setScreen('help')}>{tx('INSTRUKCJA')}</button>
          <button className="wbtn" onClick={() => { setScoresFromC64(false); setScreen('scores') }}>{tx('WYNIKI')}</button>
        </div>

        <div className="wgrid2 c64ClassicEntryRow">
          <button className="wbtn" onClick={() => setScreen('intro')}>{tx('INTRO C64')}</button>
          <button className="wbtn" onClick={() => setScreen('c64-menu')}>{tx('MENU C64')}</button>
        </div>

        {trainer && (
          <div className="wbanner">
            {tx('TRENER: NIESKOŃCZONY CZAS')}
          </div>
        )}

        <button className="wbtn menuStartButton" onClick={start}>
          {isGameBank ? tx('START') : tx('OTWÓRZ EDYTOR')}
        </button>
      </>
    ), isGameBank, true)
  }

  if (screen === 'settings') {
    const t = (key: keyof Settings, label: string, disabled = false) => (
      <button disabled={disabled} className={`wbtn ${!disabled && save.settings[key] ? 'on-green' : 'muted'}`} onClick={() => setSettings({ [key]: !save.settings[key] })}>
        {tx(label)} {!disabled && save.settings[key] ? tx('ON') : tx('OFF')}
      </button>
    )
    const audioMode = (key: 'musicOn' | 'sfxOn', label: string) => (
      <button type="button" disabled={!save.settings.audioOn}
        className={`wbtn ${save.settings.audioOn && save.settings[key] ? 'on-cyan' : 'muted'}`}
        aria-pressed={save.settings.audioOn && save.settings[key]}
        aria-label={`${tx(label)} ${save.settings.audioOn && save.settings[key] ? tx('ON') : tx('OFF')}`}
        onClick={() => setSettings({ [key]: !save.settings[key] })}>{tx(label)}</button>
    )
    return card('USTAWIENIA', null, onCloseSettings, (
      <>
        <div className="wgroup graphicsSettingsGroup">
          <div className="wgroupTitle">{tx("GRAFIKA")}</div>
          <div className="wgrid2">
            <button className={`wbtn ${save.settings.graphicsMode === 'c64' ? 'on-green' : 'muted'}`} onClick={() => setSettings({ graphicsMode: 'c64', crtEnabled: true })}>
              {tx('C64 AUTHENTIC')}
            </button>
            <button className={`wbtn ${save.settings.graphicsMode === 'hd' ? 'on-green' : 'muted'}`} onClick={() => setSettings({ graphicsMode: 'hd', crtEnabled: false })}>
              {tx('ROBOT')} {tx('HD')}
            </button>
          </div>
          {isC64PaletteModeActive(save.settings.graphicsMode) && <div className="crtPaletteModes" role="group" aria-label={tx('C64 PALETTE')}>
            {(['pepto', 'colodore', 'vice', 'current'] as const).map((palette: C64CrtPalette) => {
              const selected = save.settings.crtPalette === palette
              return <button key={palette} type="button"
                className={`wbtn ${selected ? 'on-green' : 'muted'}`}
                aria-pressed={selected}
                onClick={() => setSettings({ crtPalette: palette })}>
                <span className="crtPaletteCheck" aria-hidden="true">{selected ? '✓' : ''}</span>
                {tx(C64_CRT_PALETTE_LABELS[palette])}
              </button>
            })}
          </div>}
          {save.settings.graphicsMode === 'c64' && <label className="crtSettingToggle">
            <span>{tx('PŁYNNA MYSZ')}</span>
            <input type="checkbox" checked={save.settings.smoothC64Mouse}
              onChange={(e) => setSettings({ smoothC64Mouse: e.target.checked })} />
          </label>}
          <label className="crtSettingToggle">
            <span>{tx('CRT RASTER SHADER')}</span>
            <input type="checkbox" checked={save.settings.crtEnabled} onChange={(e) => setSettings({ crtEnabled: e.target.checked })} />
          </label>
          {save.settings.crtEnabled && <div className="crtSettingsPanel">
            <label className="crtSettingToggle">
              <span>{tx('ANTIALIASING')}</span>
              <input type="checkbox" checked={save.settings.crtAntialiasing} onChange={(e) => setSettings({ crtAntialiasing: e.target.checked })} />
            </label>
            <label className="crtRangeSetting">
              <span>{tx('RASTER WIDTH')} <b>{save.settings.crtRasterWidth.toFixed(1)}×</b></span>
              <input type="range" min="0.5" max="2.5" step="0.1" value={save.settings.crtRasterWidth} onChange={(e) => setSettings({ crtRasterWidth: Number(e.target.value) })} />
            </label>
            <label className="crtRangeSetting">
              <span>{tx('CRT INTENSITY')} <b>{Math.round(save.settings.crtIntensity * 100)}%</b></span>
              <input type="range" min="0" max="1" step="0.05" value={save.settings.crtIntensity} onChange={(e) => setSettings({ crtIntensity: Number(e.target.value) })} />
            </label>
            <div className="wgrid3 crtColorModes" role="group" aria-label={tx('DISPLAY COLOR')}>
              {(['color', 'bw', 'mono'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={save.settings.crtColorMode === mode}
                  className={`wbtn ${save.settings.crtColorMode === mode ? 'on-green' : 'muted'}`}
                  onClick={() => setSettings({ crtColorMode: mode, ...CRT_MODE_DEFAULTS[mode] })}
                >
                  {tx(mode === 'bw' ? 'B/W' : mode === 'mono' ? 'GREEN' : 'COLOR')}
                </button>
              ))}
            </div>
          </div>}
        </div>
        {/* sound controls follow the display options in the settings card */}
        <div className="wgroup">
          <div className="wgroupTitle">{tx("DŹWIĘK")}</div>
          <div className="wgrid3 audioControlRow">
            {audioMode('musicOn', 'MUZYKA')}
            {t('audioOn', 'AUDIO')}
            {audioMode('sfxOn', 'FX')}
          </div>
          {save.settings.audioOn && <>
            <label className="crtSettingToggle">
              <span>{tx('C64 SOUND')}</span>
              <input type="checkbox" checked={save.settings.c64SoundOn}
                onChange={(e) => setSettings({ c64SoundOn: e.target.checked })} />
            </label>
            {save.settings.c64SoundOn && <div className="sidProfileSettings" role="group" aria-label="MOS chip model">
              <div className="wgrid3 crtColorModes sidProfileModes">
                {([
                  ['6581-r2', 'MOS 6581 R2'],
                  ['6581-r4', 'MOS 6581 R4'],
                  ['8580', 'MOS 8580'],
                ] as const).map(([sidProfile, label]) => (
                  <button key={sidProfile} type="button"
                    className={`wbtn ${save.settings.sidProfile === sidProfile ? 'on-green' : 'muted'}`}
                    aria-pressed={save.settings.sidProfile === sidProfile}
                    onClick={() => setSettings({ sidProfile })}>{label}</button>
                ))}
              </div>
            </div>}
          </>}
        </div>
        <div className="wgrid2 trainerRow">
          {t('trainerTime', 'INF CZAS', settingsScoredRun && !ALLOW_INFINITE_TIME_IN_SCORED_GAME)}
          <button disabled={settingsScoredRun && !ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME}
            className={`wbtn ${save.settings.trainerNoCollisions && !(settingsScoredRun && !ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME) ? 'muted' : 'on-green'}`}
            onClick={() => setSettings({ trainerNoCollisions: !save.settings.trainerNoCollisions })}>
            {tx('KOLIZJE')} {save.settings.trainerNoCollisions && !(settingsScoredRun && !ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME) ? tx('OFF') : tx('ON')}
          </button>
        </div>
        <div className="wgrid2">
          {t('showFps', 'FPS')}
          {t('showDpad', 'DPAD')}
        </div>
        <button className="wbtn settingsEditorButton" onClick={() => openEditorForBank(selectedEditorBank)}>{tx('EDYTOR BANKU')} {selectedEditorBank}</button>
        {/* the plan library lives ONLY in the editor — no duplicate here */}
        <div className="wgrid2">
          <button className="wbtn" onClick={() => onUnlockBank(selectedC64Bank)} disabled={!isGameBank}>{tx('ODBLOKUJ BANK')} {selectedC64Bank}</button>
          <button className={`wbtn ${confirmProgress ? 'on-cyan' : ''}`}
            onClick={() => {
              if (confirmProgress) { setConfirmProgress(false); onResetBankProgress(selectedC64Bank) }
              else { setConfirmLevels(false); setConfirmProgress(true) }
            }}
            aria-label={confirmProgress ? tx('Potwierdź reset progresu') : `${tx('RESET PROGRESU')} ${selectedC64Bank}`}
          >{confirmProgress ? tx('POTWIERDŹ RESET') : `${tx('RESET PROGRESU')} ${selectedC64Bank}`}</button>
        </div>
        <button
          className={`wbtn ${confirmLevels ? 'on-cyan' : 'muted'}`}
          onClick={() => {
            if (confirmLevels) {
              setConfirmLevels(false)
              resetLevels()
            } else {
              setConfirmProgress(false)
              setConfirmLevels(true)
            }
          }}
        >
          {confirmLevels ? tx('NA PEWNO? KLIKNIJ ZNOWU') : `${tx('RESET LEVELI')} ${selectedC64Bank}`}
        </button>
        <div className="buildStamp">BUILD {BUILD_ID}</div>
      </>
    ))
  }

  if (screen === 'help') {
    return card('INSTRUKCJA', null, () => setScreen('menu'), (
      <>
        <ul className="whelp">
          <li>{tx('Robot wjeżdża sam — doprowadź go do stacji z jego literą.')}</li>
          <li>{tx('Zwrotnica (3 odnogi): klik cykluje. Zamknięta odnoga = przerwa w szynach.')}</li>
          <li>{tx('Lewy przycisk myszy zmienia zwrotnice, a przytrzymany poza zwrotnicą włącza turbo. Prawy przycisk włącza turbo niezależnie od miejsca; puszczenie przywraca normalne tempo. Turbo ma tempo C64 zależne od poziomu; przycisk TURBO działa także na ekranie dotykowym.')}</li>
          <li>{tx('Licznik na planszy pokazuje pozostałe dostawy, pulę kolizji i pozostały czas.')}</li>
          <li>{tx('Skrzyżowanie (4 odnogi): klik przełącza kierunek poziomy lub pionowy.')}</li>
          <li>{tx('Zderzenie usuwa oba roboty i zmniejsza pulę kolizji.')}</li>
          <li>{tx('Dostarcz wymagane roboty, zanim CZAS się skończy.')}</li>
        </ul>
      </>
    ))
  }

  if (screen === 'scores') {
    const bankScores = scoresFromC64
      ? save.scoresByBank[selectedC64Bank] ?? []
      : save.ownScoresByBank[selectedC64Bank] ?? []
    return <>
      {scoresFromC64 && <button type="button" className="authC64MenuExit" onClick={() => { setScoresFromC64(false); setScreen('menu') }} title={tx('Wróć do mojego menu')} aria-label={tx('Wyjście do mojego menu')}>{tx('MENU')}</button>}
      {card(`${tx(scoresFromC64 ? 'WYNIKI C64' : 'WYNIKI')} — ${tx('Bank')} ${selectedC64Bank}`, null, () => {
      const destination: Screen = scoresFromC64 ? 'c64-menu' : 'menu'
      setScoresFromC64(false)
      setScreen(destination)
    }, (
      <>
        <div className="scoreScreen">
          <div className="scoreboard">
          {Array.from({ length: 10 }, (_, i) => {
            const e = bankScores[i]
            return (
              <div key={i} className={`scoreboard-row ${e ? '' : 'empty'}`}>
                <span className="rank">{i + 1}.</span>
                <span className="name">{e ? e.name : '---'}</span>
                <span className="value">{e ? e.score : 0}</span>
                <span className="lvl">{e ? `${selectedC64Bank}${((e.level - 1) % 9) + 1}` : '\u00A0'}</span>
              </div>
            )
          })}
          </div>
        </div>
      </>
      ))}
    </>
  }

  if (screen === 'editor') {
    return (
      <BoardEditor
        key={`${editorDraftBank}-${editBoard?.name ?? 'draft'}`}
        initial={editBoard}
        draftBank={editorDraftBank}
        onPlay={(idx) => onStart(idx)}
        onSave={(b) => {
          onSaveBoard(b)
          showToast('Plan zapisany.')
        }}
        onExit={() => setScreen(editorReturnScreen.current)}
        onLogoMenu={() => setScreen('menu')}
        showToast={showToast}
        boards={save.customBoards.filter((board) => (board.bank ?? 'M') === editorDraftBank)}
        onPlayCustom={(b) => {
          setEditBoard(b)
          setEditorDraftBank(b.bank ?? 'M')
          onPlayCustom(b)
        }}
        onDeleteBoard={(name) => onDeleteBoard(name, editorDraftBank)}
        onImportBoards={(bs) => {
          for (const b of bs) onSaveBoard({ ...b, bank: editorDraftBank })
        }}
        onResetLevels={() => onResetBankLevels(selectedC64Bank)}
        crt={crt}
        language={save.settings.language}
      />
    )
  }

  return null
}


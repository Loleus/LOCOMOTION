import { useEffect, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react'
import { MenuBoard } from './menu/MenuBoard'
import { BoardEditor } from './menu/BoardEditor'
import { C64IntroPlayer } from './menu/C64IntroPlayer'
import { C64OriginalMenu } from './menu/C64OriginalMenu'
import { Engine, type EngineEvents } from '../game/engine'
import { gfxUrl } from '../game/render'
import { PASSWORDS, gameStartLevel, levelMeta, CELL, registerCustomLevel, buildGraph, type LevelGraph } from '../game/level'
import { CRT_MODE_DEFAULTS, DEFAULT_CUSTOM_PARAMS, normalizePlayerName, type SaveData, type Settings, type CustomBoard } from '../game/storage'
import { customRaw, connsFromEdges, edgesFromConns, validateDraft, EDITOR_W, EDITOR_H, EDITOR_PIECES, PIECE_ERASE, EDITOR_MAX_STATIONS, iconEdges } from '../game/customBoard'

import { BUILD_ID } from '../game/build'
import { ALLOW_INFINITE_TIME_IN_SCORED_GAME, ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME } from '../game/trainers'

type Screen = 'menu' | 'scores' | 'settings' | 'help' | 'editor' | 'game' | 'intro' | 'c64-menu'

interface Props {
  screen: Screen
  setScreen: (s: Screen) => void
  save: SaveData
  settingsScoredRun: boolean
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

export function Menus({ screen, setScreen, save, settingsScoredRun, setSettings, onSelectPlayer, onAddPlayer, onStart, onStartBankLevel, onStartC64Bank, selectedC64Bank, onC64BankChange, onResetBankProgress, onResetBankLevels, bankProgress, bankUnlocked, onUnlockBank, onSaveBoard, onDeleteBoard, onImportBoards, showToast, onCloseSettings }: Props) {
  // The browser menu is bank-first: level choices are local to the selected bank.
  const [levelSel, setLevelSel] = useState(1)
  const [playerDraft, setPlayerDraft] = useState(save.playerName)
  const [levelDropOpen, setLevelDropOpen] = useState(false)
  const levelDropRef = useRef<HTMLDivElement | null>(null)
  const selectedLevelOptionRef = useRef<HTMLButtonElement | null>(null)
  const [scoresFromC64, setScoresFromC64] = useState(false)
  const [codeOpen, setCodeOpen] = useState(false)
  const [confirmLevels, setConfirmLevels] = useState(false)
  const [confirmProgress, setConfirmProgress] = useState(false)
  const codeRef = useRef<HTMLDivElement | null>(null)
  const [editBoard, setEditBoard] = useState<CustomBoard | null>(null)
  const [editorDraftBank, setEditorDraftBank] = useState(selectedC64Bank >= 'M' ? selectedC64Bank : 'M')
  const editorReturnScreen = useRef<Screen>('menu')
  const onPlayCustom = (b: CustomBoard) => onStart(registerCustomLevel(customRaw(b), { ...DEFAULT_CUSTOM_PARAMS, ...b.params }))

  // Confirmations expire and cannot survive leaving/reopening settings.
  useEffect(() => {
    if (screen !== 'settings') { setConfirmLevels(false); setConfirmProgress(false); return }
    if (!confirmLevels && !confirmProgress) return
    const timer = window.setTimeout(() => { setConfirmLevels(false); setConfirmProgress(false) }, 3500)
    return () => window.clearTimeout(timer)
  }, [screen, confirmLevels, confirmProgress])

  const bankIndex = selectedC64Bank.charCodeAt(0) - 65
  const isGameBank = bankIndex >= 0 && bankIndex < 12
  const bankLevelStart = isGameBank ? gameStartLevel(bankIndex) : 0
  const selectedGlobalLevel = isGameBank ? bankLevelStart + levelSel - 1 : 0
  const currentBankProgress = bankProgress[selectedC64Bank] ?? { furthestLevel: 0, currentLevel: 1, score: 0 }
  const allLevelsUnlocked = bankUnlocked[selectedC64Bank] === true
  const maxSelectableLevel = isGameBank
    ? allLevelsUnlocked ? 9 : Math.max(1, Math.min(9, currentBankProgress.furthestLevel + 1))
    : 0
  const selectedEditorBank = selectedC64Bank >= 'M' && selectedC64Bank <= 'X' ? selectedC64Bank : 'M'
  const formatLevelOption = (localLevel: number) => {
    const meta = levelMeta(bankLevelStart + localLevel - 1)
    return `${selectedC64Bank}${localLevel} · ${meta.time} · ${meta.orders} dostaw`
  }

  useEffect(() => {
    setLevelSel(Math.min(maxSelectableLevel || 1, currentBankProgress.currentLevel))
    setLevelDropOpen(false)
  }, [selectedC64Bank, save.playerName, currentBankProgress.currentLevel, maxSelectableLevel])
  useEffect(() => {
    setPlayerDraft(save.playerName)
  }, [save.playerName])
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

  // code dropdown: close on outside click / Escape (same pattern as levels)
  useEffect(() => {
    if (!codeOpen) return
    const onDown = (ev: MouseEvent) => {
      if (codeRef.current && !codeRef.current.contains(ev.target as Node)) setCodeOpen(false)
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setCodeOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [codeOpen])

  const start = () => {
    if (!isGameBank) {
      openEditorForBank(selectedC64Bank)
      return
    }
    if (levelSel > maxSelectableLevel) {
      showToast(`DOSTĘPNE POZIOMY BANKU ${selectedC64Bank}: 1–${maxSelectableLevel}`)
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
      {showBoard && <MenuBoard key={`${selectedC64Bank}-${levelSel}`} levelIdx1={selectedGlobalLevel || 1} graphicsMode={save.settings.graphicsMode} crt={{ enabled: save.settings.crtEnabled, antialiasing: save.settings.crtAntialiasing, rasterWidth: save.settings.crtRasterWidth, intensity: save.settings.crtIntensity, colorMode: save.settings.crtColorMode }} />}
      <div className="wcard">
        {titleFullWidth ? (
          <div className="wmainTitle">
            <div className="wtitle">{title}</div>
            {sub ? <div className="wsub">{sub}</div> : null}
          </div>
        ) : (
          <div className="whead">
            <div>
              <div className="wtitle">{title}</div>
              {sub ? <div className="wsub">{sub}</div> : null}
            </div>
            {close && (
              <div className="wheadBtns">
                <button className="wbtn small muted" onClick={close} aria-label="Zamknij">✕</button>
              </div>
            )}
          </div>
        )}
        {inner}
      </div>
    </div>
  )

  if (screen === 'intro') {
    return <C64IntroPlayer onExit={() => setScreen('menu')} onMenu={() => setScreen('menu')} crt={{ enabled: save.settings.crtEnabled, antialiasing: save.settings.crtAntialiasing, rasterWidth: save.settings.crtRasterWidth, intensity: save.settings.crtIntensity, colorMode: save.settings.crtColorMode }} />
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
        crt={{ enabled: save.settings.crtEnabled, antialiasing: save.settings.crtAntialiasing, rasterWidth: save.settings.crtRasterWidth, intensity: save.settings.crtIntensity, colorMode: save.settings.crtColorMode }}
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
      <a className="wsubLink" href="https://loleus.github.io/" target="_blank" rel="noreferrer">Ported by LUKAMI (c)2026</a>, null, (
      <>
        <div className="playerProgressRow">
          <div className="playerRosterRow">
            <div className="playerNameControl">
              <input className="winput playerRosterInput" list="saved-player-list" value={playerDraft} maxLength={12}
                disabled={!!save.activeBankLock} placeholder="PLAYER" aria-label="Wybierz lub wpisz nick gracza"
                title={save.activeBankLock ? `Nick zablokowany do ukończenia banku ${save.activeBankLock.bank}` : 'Wpisz nowy nick albo wybierz zapisany z listy'}
                onChange={(event) => {
                  const value = event.target.value.slice(0, 12)
                  setPlayerDraft(value)
                  const existing = save.players.find((player) => player.name === normalizePlayerName(value))
                  if (existing) onSelectPlayer(existing.name)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && normalizePlayerName(playerDraft)) onAddPlayer(playerDraft)
                }} />
              <datalist id="saved-player-list">
                {save.players.map((player) => <option key={player.name} value={player.name} />)}
              </datalist>
              {isGameBank && <span className="playerBankScore" aria-label="Wynik gracza">{currentBankProgress.score}</span>}
            </div>
            <button type="button" className="playerAddIcon" aria-label="Dodaj lub wybierz gracza"
              title="Dodaj wpisany nick do listy" disabled={!normalizePlayerName(playerDraft) || !!save.activeBankLock}
              onClick={() => onAddPlayer(playerDraft)}>+</button>
          </div>
          <div className="bankProgressPicker">
            {isGameBank && <div className="wsel menuSel bankLevelSelect" ref={levelDropRef}>
              <button type="button" aria-haspopup="listbox" aria-expanded={levelDropOpen}
                aria-label={`Poziom banku ${selectedC64Bank}: ${selectedC64Bank}${levelSel}`}
                className={`wselBtn ${levelDropOpen ? 'open' : ''}`} onClick={() => setLevelDropOpen((open) => !open)}>
                <span>{formatLevelOption(levelSel)}</span><span aria-hidden="true">{levelDropOpen ? '▲' : '▼'}</span>
              </button>
              {levelDropOpen && <div className="wlist" role="listbox" aria-label={`Poziomy banku ${selectedC64Bank}`}>
                {Array.from({ length: 9 }, (_, index) => index + 1).map((local) => {
                  const locked = local > maxSelectableLevel
                  const selected = local === levelSel
                  return <button key={local} ref={selected ? selectedLevelOptionRef : undefined} type="button" role="option"
                    aria-selected={selected} disabled={locked}
                    className={`wopt ${selected ? 'sel' : ''} ${locked ? 'lock' : ''}`}
                    onClick={() => { setLevelSel(local); setLevelDropOpen(false) }}>
                    <span>{formatLevelOption(local)}</span>{locked && <span aria-hidden="true">🔒</span>}
                  </button>
                })}
              </div>}
            </div>}
          </div>
        </div>

        <div className="bankSelectGrid" role="group" aria-label="Wybór banku A–X">
          {'ABCDEFGHIJKLMNOPQRSTUVWX'.split('').map((bank, index) => (
            <button key={bank} type="button"
              className={`bankSelectButton ${selectedC64Bank === bank ? 'selected' : ''} ${index >= 12 ? 'editorBank' : 'gameBank'}`}
              aria-pressed={selectedC64Bank === bank} aria-label={`${index < 12 ? 'Gra' : 'Edytor'} bank ${bank}`}
              onClick={() => selectBank(bank)}>{bank}</button>
          ))}
        </div>
        <div className="wbar">
          <button
            className={`wbtn ${save.settings.musicOn ? 'on-cyan' : 'muted'} menuMusic`}
            onClick={() => setSettings({ musicOn: !save.settings.musicOn })}
          >
            MUZYKA {save.settings.musicOn ? 'ON' : 'OFF'}
          </button>
          <div className="wsep" />
          <button
            className={`wbtn ${save.settings.sfxOn ? 'on-green' : 'muted'} menuSfx`}
            onClick={() => setSettings({ sfxOn: !save.settings.sfxOn })}
          >
            EFEKTY {save.settings.sfxOn ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="wgrid3">
          <button className="wbtn" onClick={() => setScreen('settings')}>USTAWIENIA</button>
          <button className="wbtn" onClick={() => setScreen('help')}>INSTRUKCJA</button>
          <button className="wbtn" onClick={() => { setScoresFromC64(false); setScreen('scores') }}>WYNIKI</button>
        </div>

        <div className="wgrid2 c64ClassicEntryRow">
          <button className="wbtn" onClick={() => setScreen('intro')}>INTRO C64</button>
          <button className="wbtn" onClick={() => setScreen('c64-menu')}>ORIGINAL MENU C64</button>
        </div>

        {trainer && (
          <div className="wbanner">
            TRAINER: NIESKOŃCZONY CZAS
          </div>
        )}

        <button className="wbtn big" onClick={start}>
          {isGameBank ? 'START' : 'OTWÓRZ EDYTOR'}
        </button>
      </>
    ), isGameBank, true)
  }

  if (screen === 'settings') {
    const t = (key: keyof Settings, label: string, disabled = false) => (
      <button disabled={disabled} className={`wbtn ${!disabled && save.settings[key] ? 'on-green' : 'muted'}`} onClick={() => setSettings({ [key]: !save.settings[key] })}>
        {label} {!disabled && save.settings[key] ? 'ON' : 'OFF'}
      </button>
    )
    return card('USTAWIENIA', null, onCloseSettings, (
      <>
        {/* sound controls GROUPED in a titled container (wozzle pattern) */}
        <div className="wgroup">
          <div className="wgroupTitle">DŹWIĘK</div>
          <div className="wgrid2">
            {t('musicOn', 'MUZYKA')}
            {t('sfxOn', 'EFEKTY')}
          </div>
        </div>
        <div className="wgroup graphicsSettingsGroup">
          <div className="wgroupTitle">GRAFIKA</div>
          <div className="wgrid2">
            <button className={`wbtn ${save.settings.graphicsMode === 'c64' ? 'on-green' : 'muted'}`} onClick={() => setSettings({ graphicsMode: 'c64', crtEnabled: true })}>
              C64 AUTHENTIC {save.settings.graphicsMode === 'c64' ? 'ON' : ''}
            </button>
            <button className={`wbtn ${save.settings.graphicsMode === 'hd' ? 'on-green' : 'muted'}`} onClick={() => setSettings({ graphicsMode: 'hd', crtEnabled: false })}>
              HD {save.settings.graphicsMode === 'hd' ? 'ON' : ''}
            </button>
          </div>
          <label className="crtSettingToggle">
            <span>CRT RASTER SHADER</span>
            <input type="checkbox" checked={save.settings.crtEnabled} onChange={(e) => setSettings({ crtEnabled: e.target.checked })} />
          </label>
          {save.settings.crtEnabled && <div className="crtSettingsPanel">
            <label className="crtSettingToggle">
              <span>ANTIALIASING</span>
              <input type="checkbox" checked={save.settings.crtAntialiasing} onChange={(e) => setSettings({ crtAntialiasing: e.target.checked })} />
            </label>
            <label className="crtRangeSetting">
              <span>RASTER WIDTH <b>{save.settings.crtRasterWidth.toFixed(1)}×</b></span>
              <input type="range" min="0.5" max="2.5" step="0.1" value={save.settings.crtRasterWidth} onChange={(e) => setSettings({ crtRasterWidth: Number(e.target.value) })} />
            </label>
            <label className="crtRangeSetting">
              <span>CRT INTENSITY <b>{Math.round(save.settings.crtIntensity * 100)}%</b></span>
              <input type="range" min="0" max="1" step="0.05" value={save.settings.crtIntensity} onChange={(e) => setSettings({ crtIntensity: Number(e.target.value) })} />
            </label>
            <div className="wgrid3 crtColorModes" role="group" aria-label="CRT display color">
              {(['color', 'bw', 'mono'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={save.settings.crtColorMode === mode}
                  className={`wbtn ${save.settings.crtColorMode === mode ? 'on-green' : 'muted'}`}
                  onClick={() => setSettings({ crtColorMode: mode, ...CRT_MODE_DEFAULTS[mode] })}
                >
                  {mode === 'bw' ? 'B/W' : mode === 'mono' ? 'GREEN' : 'COLOR'}
                </button>
              ))}
            </div>
          </div>}
        </div>
        <div className="wgrid2 trainerRow">
          {t('trainerTime', 'INF CZAS', settingsScoredRun && !ALLOW_INFINITE_TIME_IN_SCORED_GAME)}
          <button disabled={settingsScoredRun && !ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME}
            className={`wbtn ${save.settings.trainerNoCollisions && !(settingsScoredRun && !ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME) ? 'muted' : 'on-green'}`}
            onClick={() => setSettings({ trainerNoCollisions: !save.settings.trainerNoCollisions })}>
            KOLIZJE {save.settings.trainerNoCollisions && !(settingsScoredRun && !ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME) ? 'OFF' : 'ON'}
          </button>
        </div>
        <div className="wgrid2">
          {t('showFps', 'FPS')}
          {t('showDpad', 'DPAD')}
        </div>
        <div className="settingsEditorRow">
          <div className="wsel menuSel codeSel" ref={codeRef}>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={codeOpen}
              className={`wselBtn ${codeOpen ? 'open' : ''}`}
              onClick={() => setCodeOpen((v) => !v)}
            >
              <span>KOD — WYBIERZ GRĘ</span>
              <span aria-hidden="true">{codeOpen ? '▲' : '▼'}</span>
            </button>
            {codeOpen && (
              <div className="wlist" role="listbox" aria-label="Kody">
                {PASSWORDS.map((pw, i) => (
                  <button
                    key={pw}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className="wopt"
                    onClick={() => { setCodeOpen(false); selectBank(String.fromCharCode(66 + i)); onStartBankLevel(String.fromCharCode(66 + i), 1) }}
                  >
                    <span>GRA {String.fromCharCode(65 + i + 1)} — {pw}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className="wbtn" onClick={() => openEditorForBank(selectedEditorBank)}>EDYTOR BANKU {selectedEditorBank}</button>
        </div>
        {/* the plan library lives ONLY in the editor — no duplicate here */}
        <div className="wgrid2">
          <button className="wbtn" onClick={() => onUnlockBank(selectedC64Bank)} disabled={!isGameBank}>ODBLOKUJ BANK {selectedC64Bank}</button>
          <button className={`wbtn ${confirmProgress ? 'on-cyan' : ''}`}
            onClick={() => {
              if (confirmProgress) { setConfirmProgress(false); onResetBankProgress(selectedC64Bank) }
              else { setConfirmLevels(false); setConfirmProgress(true) }
            }}
            aria-label={confirmProgress ? 'Potwierdź reset progresu' : 'Reset progresu'}
          >{confirmProgress ? 'POTWIERDŹ RESET' : `RESET PROGRESU ${selectedC64Bank}`}</button>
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
          {confirmLevels ? 'NA PEWNO? KLIKNIJ ZNOWU' : `RESET LEVELI ${selectedC64Bank}`}
        </button>
        <div className="buildStamp">BUILD {BUILD_ID}</div>
      </>
    ))
  }

  if (screen === 'help') {
    return card('INSTRUKCJA', null, () => setScreen('menu'), (
      <>
        <ul className="whelp">
          <li>Robot wjeżdża sam — doprowadź go do stacji z <b>jego literą</b>.</li>
          <li>Zwrotnica (3 odnogi): klik cykluje. Zamknięta odnoga = przerwa w szynach.</li>
          <li>Lewy przycisk myszy zmienia zwrotnice. Prawy przycisk to wyłącznie turbo: przytrzymaj go, aby przyspieszyć; puszczenie przywraca normalne tempo. Turbo ma tempo C64 zależne od poziomu; przycisk TURBO działa także na ekranie dotykowym.</li>
          <li>Licznik na planszy pokazuje pozostałe dostawy, pulę kolizji i pozostały czas.</li>
          <li>Skrzyżowanie (4 odnogi): klik przełącza kierunek poziomy lub pionowy.</li>
          <li>Zderzenie usuwa oba roboty i zmniejsza pulę kolizji.</li>
          <li>Dostarcz wymagane roboty, zanim CZAS się skończy.</li>
        </ul>
      </>
    ))
  }

  if (screen === 'scores') {
    const bankScores = scoresFromC64
      ? save.scoresByBank[selectedC64Bank] ?? []
      : save.ownScoresByBank[selectedC64Bank] ?? []
    return card(`${scoresFromC64 ? 'WYNIKI C64' : 'WYNIKI'} — BANK ${selectedC64Bank}`, null, () => {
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
    ))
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
      />
    )
  }

  return null
}


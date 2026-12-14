import { useEffect, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react'
import { MenuBoard } from './menu/MenuBoard'
import { BoardEditor } from './menu/BoardEditor'
import { C64IntroPlayer } from './menu/C64IntroPlayer'
import { C64OriginalMenu } from './menu/C64OriginalMenu'
import { Engine, type EngineEvents } from '../game/engine'
import { gfxUrl } from '../game/render'
import { LEVEL_COUNT, PASSWORDS, gameStartLevel, gameLetterOf, levelMeta, levelName, CELL, registerCustomLevel, buildGraph, type LevelGraph } from '../game/level'
import { loadEditorDraft, saveEditorDraft, clearEditorDraft } from '../game/storage'
import { CRT_MODE_DEFAULTS, DEFAULT_CUSTOM_PARAMS, type SaveData, type Settings, type CustomBoard } from '../game/storage'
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
  onPlayerName: (n: string) => void
  onStart: (level: number) => void
  onContinue: () => void
  onStartC64Bank: (bank: string) => void
  selectedC64Bank: string
  onC64BankChange: (bank: string) => void
  onResetProgress: () => void
  onResetLevels: () => void
  onCloseSettings: () => void
  onUnlockAll: () => void
  onSaveBoard: (b: CustomBoard) => void
  onDeleteBoard: (name: string) => void
  onImportBoards: (bs: CustomBoard[]) => void
  showToast: (msg: string) => void
}

export function Menus({ screen, setScreen, save, settingsScoredRun, setSettings, onPlayerName, onStart, onContinue, onStartC64Bank, selectedC64Bank, onC64BankChange, onResetProgress, onResetLevels, onUnlockAll, onSaveBoard, onDeleteBoard, onImportBoards, showToast, onCloseSettings }: Props) {
  // the SELECT opens on the CURRENT frontier board, not A1
  const [levelSel, setLevelSel] = useState(save.progress.level)
  const [codeOpen, setCodeOpen] = useState(false)
  const [confirmLevels, setConfirmLevels] = useState(false)
  const [confirmProgress, setConfirmProgress] = useState(false)
  const codeRef = useRef<HTMLDivElement | null>(null)
  const [dropOpen, setDropOpen] = useState(false)
  const dropRef = useRef<HTMLDivElement | null>(null)
  const selOptRef = useRef<HTMLButtonElement | null>(null)
  const [editBoard, setEditBoard] = useState<CustomBoard | null>(null)
  const editorReturnScreen = useRef<Screen>('menu')
  const onPlayCustom = (b: CustomBoard) => onStart(registerCustomLevel(customRaw(b), { ...DEFAULT_CUSTOM_PARAMS, ...b.params }))

  // Confirmations expire and cannot survive leaving/reopening settings.
  useEffect(() => {
    if (screen !== 'settings') { setConfirmLevels(false); setConfirmProgress(false); return }
    if (!confirmLevels && !confirmProgress) return
    const timer = window.setTimeout(() => { setConfirmLevels(false); setConfirmProgress(false) }, 3500)
    return () => window.clearTimeout(timer)
  }, [screen, confirmLevels, confirmProgress])

  // the selection follows the campaign FRONTIER whenever it moves: a reset
  // (progress/levels) visibly returns the select, the highlight and the
  // preview to A1; a cleared level re-selects the next one
  useEffect(() => {
    setLevelSel(save.progress.level)
  }, [save.progress.level])
  // A level reset can lower maxLevel without moving the campaign frontier.
  // Never leave the menu pointing at a row that has just become locked.
  useEffect(() => {
    setLevelSel((current) => Math.min(current, save.maxLevel))
  }, [save.maxLevel])
  // RESET LEVELI keeps progress, so the post-reset selection is exactly the
  // frontier (the last level reached by the player), even when the old
  // selection was a code/unlock-all level far beyond it.
  const resetLevels = () => {
    onResetLevels()
    setLevelSel(save.progress.level)
  }
  // exiting a run re-selects the frontier too (START = KONTYNUUJ with the
  // carried score); browsing inside the menu keeps the selection
  const prevScreen = useRef<string>(screen)
  useEffect(() => {
    if (screen === 'menu' && prevScreen.current === 'game') setLevelSel(save.progress.level)
    prevScreen.current = screen
  }, [screen])

  // a screen change starts from the top of the page container (the board
  // preview is absolutely positioned against it)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    wrapRef.current?.scrollTo(0, 0)
  }, [screen])

  // dropdown: close on outside click / Escape; scroll the selected row into view
  useEffect(() => {
    if (!dropOpen) return
    // scroll the selected row INSIDE THE LIST only: scrollIntoView would also
    // scroll the .wwrap page container and shove the board preview off-screen
    const list = dropRef.current?.querySelector('.wlist') as HTMLElement | null
    const opt = selOptRef.current
    if (list && opt) list.scrollTop = opt.offsetTop + opt.offsetHeight / 2 - list.clientHeight / 2
    const onDown = (ev: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(ev.target as Node)) setDropOpen(false)
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setDropOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [dropOpen])

  // BANK LETTER + n/108, then the level's real contract in the same row:
  // available time (mm:ss) and how many deliveries it takes
  const fmt = (idx: number) => {
    const m = levelMeta(idx)
    const t = String(m.time)
    return `${gameLetterOf(idx)} ${String(idx).padStart(3, '0')}/${LEVEL_COUNT} · ${t} · ${m.orders} dostaw`
  }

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
    // preview is free (any row shows its board), starting is NOT: beyond the
    // unlocked range you need a CODE or the previous levels
    if (levelSel > save.maxLevel) {
      showToast('POZIOM ZABLOKOWANY')
      return
    }
    // starting exactly AT the frontier = campaign continue (carried score);
    // anything else is a direct level start (App decides campaign scoring)
    if (levelSel === save.progress.level) onContinue()
    else onStart(levelSel)
  }

  // the wozzle-style card: menu at the TOP, board preview behind.
  // showBoard=false for the EDITOR: the preview engine re-fit itself to the
  // (much taller) editor page every render and its canvas — absolutely
  // positioned inset:0 with NO max-width — spilled past the narrow editor
  // card as full-width dirt strips ("the tape"); the editor has its own
  // draft canvas and needs no campaign preview behind it
  const card = (title: ReactNode, sub: ReactNode, close: (() => void) | null, inner: ReactNode, showBoard = true, titleFullWidth = false) => (
    <div className="wwrap" ref={wrapRef}>
      {showBoard && <MenuBoard key={levelSel} levelIdx1={levelSel} graphicsMode={save.settings.graphicsMode} crt={{ enabled: save.settings.crtEnabled, antialiasing: save.settings.crtAntialiasing, rasterWidth: save.settings.crtRasterWidth, intensity: save.settings.crtIntensity, colorMode: save.settings.crtColorMode }} />}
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
    return <C64IntroPlayer onExit={() => setScreen('menu')} onMenu={() => setScreen('c64-menu')} crt={{ enabled: save.settings.crtEnabled, antialiasing: save.settings.crtAntialiasing, rasterWidth: save.settings.crtRasterWidth, intensity: save.settings.crtIntensity, colorMode: save.settings.crtColorMode }} />
  }

  if (screen === 'c64-menu') {
    return (
      <C64OriginalMenu
        onExit={() => setScreen('menu')}
        onStartBank={onStartC64Bank}
        initialBank={selectedC64Bank}
        onBankChange={onC64BankChange}
        scoresByBank={save.scoresByBank}
        crt={{ enabled: save.settings.crtEnabled, antialiasing: save.settings.crtAntialiasing, rasterWidth: save.settings.crtRasterWidth, intensity: save.settings.crtIntensity, colorMode: save.settings.crtColorMode }}
        onEditor={() => {
          editorReturnScreen.current = 'c64-menu'
          setEditBoard(null)
          setScreen('editor')
        }}
      />
    )
  }

  if (screen === 'menu') {
    const trainer = save.settings.trainerTime || save.settings.trainerShowTargets
    return card(
      <img className="menuTitleLogo" src={gfxUrl('gfx/c64/menu-title-logo.png')} alt="LOCOMOTION" />,
      <a className="wsubLink" href="https://loleus.github.io/" target="_blank" rel="noreferrer">Ported by LUKAMI (c)2026</a>, null, (
      <>
        <div className="menuTopRow">
          <input
            id="nickInput"
            className="winput nickInput"
            value={save.playerName}
            maxLength={12}
            placeholder="Player"
            aria-label="Nick gracza"
            onChange={(e) => onPlayerName(e.target.value)}
          />
          <div className="wsel menuSel" ref={dropRef}>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={dropOpen}
            className={`wselBtn ${dropOpen ? 'open' : ''}`}
            onClick={() => setDropOpen((v) => !v)}
          >
            <span>{fmt(levelSel)}</span>
            <span aria-hidden="true">{dropOpen ? '▲' : '▼'}</span>
          </button>
          {dropOpen && (
            <div className="wlist" role="listbox" aria-label="Poziomy">
              {Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1).map((idx) => {
                const unlocked = idx <= save.maxLevel
                const sel = idx === levelSel
                return (
                  <button
                    key={idx}
                    ref={sel ? selOptRef : undefined}
                    type="button"
                    role="option"
                    aria-selected={sel}
                    disabled={!unlocked}
                    className={`wopt ${sel ? 'sel' : ''} ${unlocked ? '' : 'lock'}`}
                    onClick={() => {
                      setLevelSel(idx)
                      setDropOpen(false)
                    }}
                  >
                    <span>{fmt(idx)}</span>
                    {!unlocked && <span aria-hidden="true">🔒</span>}
                  </button>
                )
              })}
            </div>
          )}
          </div>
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
          <button className="wbtn" onClick={() => setScreen('scores')}>WYNIKI</button>
        </div>

        <div className="wgrid2 c64ClassicEntryRow">
          <button className="wbtn" onClick={() => setScreen('intro')}>INTRO C64</button>
          <button className="wbtn" onClick={() => setScreen('c64-menu')}>ORIGINAL MENU C64</button>
        </div>

        {trainer && (
          <div className="wbanner">
            TRAINER: {[save.settings.trainerTime ? 'INF CZAS' : '', save.settings.trainerShowTargets ? 'CEL' : ''].filter(Boolean).join(' + ')}
          </div>
        )}

        <button className="wbtn big" onClick={start}>
          {levelSel === save.progress.level && save.progress.score > 0 ? 'KONTYNUUJ' : 'START'}
        </button>

        <div className="wnote wnoteCenter">
          Postęp: poziom {save.progress.level}, wynik {save.progress.score}
        </div>
      </>
    ), true, true)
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
        <div className="wgrid3 trainerRow">
          {t('trainerTime', 'INF CZAS', settingsScoredRun && !ALLOW_INFINITE_TIME_IN_SCORED_GAME)}
          <button disabled={settingsScoredRun && !ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME}
            className={`wbtn ${save.settings.trainerNoCollisions && !(settingsScoredRun && !ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME) ? 'muted' : 'on-green'}`}
            onClick={() => setSettings({ trainerNoCollisions: !save.settings.trainerNoCollisions })}>
            KOLIZJE {save.settings.trainerNoCollisions && !(settingsScoredRun && !ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME) ? 'OFF' : 'ON'}
          </button>
          {t('trainerShowTargets', 'CEL ROBOTA')}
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
                    onClick={() => { setCodeOpen(false); onStart(gameStartLevel(i + 1)) }}
                  >
                    <span>GRA {String.fromCharCode(65 + i + 1)} — {pw}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className="wbtn" onClick={() => { editorReturnScreen.current = 'menu'; setEditBoard(null); setScreen('editor') }}>EDYTOR POZIOMÓW</button>
        </div>
        {/* the plan library lives ONLY in the editor — no duplicate here */}
        <div className="wgrid2">
          <button className="wbtn" onClick={onUnlockAll}>ODBLOKUJ WSZYSTKIE</button>
          <button className={`wbtn ${confirmProgress ? 'on-cyan' : ''}`}
            onClick={() => {
              if (confirmProgress) { setConfirmProgress(false); onResetProgress() }
              else { setConfirmLevels(false); setConfirmProgress(true) }
            }}
            aria-label={confirmProgress ? 'Potwierdź reset progresu' : 'Reset progresu'}
          >{confirmProgress ? 'POTWIERDŹ RESET' : 'RESET PROGRESU'}</button>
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
          {confirmLevels ? 'NA PEWNO? KLIKNIJ ZNOWU' : 'RESET LEVELI'}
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
    return card('WYNIKI', null, () => setScreen('menu'), (
      <>
        <div className="scoreScreen scoreScreenWithLogo">
          <img className="scoreMenuLogo" src={gfxUrl('gfx/c64/menu-title-logo.png')} alt="LOCOMOTION" aria-hidden="true" />
          <div className="scoreboard">
          {Array.from({ length: 10 }, (_, i) => {
            const e = save.scores[i]
            return (
              <div key={i} className={`scoreboard-row ${e ? '' : 'empty'}`}>
                <span className="rank">{i + 1}.</span>
                <span className="name">{e ? e.name : '---'}</span>
                <span className="value">{e ? e.score : 0}</span>
                <span className="lvl">{e ? `${gameLetterOf(e.level)} ${String(e.level).padStart(3, '0')}/${LEVEL_COUNT}` : '\u00A0'}</span>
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
        key={editBoard?.name ?? 'draft'}
        initial={editBoard}
        onPlay={(idx) => onStart(idx)}
        onSave={(b) => {
          onSaveBoard(b)
          showToast('Plan zapisany.')
        }}
        onExit={() => setScreen(editorReturnScreen.current)}
        showToast={showToast}
        boards={save.customBoards}
        onPlayCustom={(b) => {
          setEditBoard(b)
          onPlayCustom(b)
        }}
        onDeleteBoard={onDeleteBoard}
        onImportBoards={(bs) => {
          for (const b of bs) onSaveBoard(b)
        }}
        onResetLevels={resetLevels}
      />
    )
  }

  return null
}


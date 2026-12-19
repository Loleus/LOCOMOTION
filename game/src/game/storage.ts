import type { C64CrtPalette } from './render/crtPalette'

export interface Settings {
  language: 'pl' | 'en'
  musicOn: boolean
  sfxOn: boolean
  audioOn: boolean
  c64SoundOn: boolean
  sidProfile: '6581-r2' | '6581-r4' | '8580'
  showFps: boolean
  showDpad: boolean
  trainerTime: boolean // TRAINER: timer frozen
  trainerNoCollisions: boolean // TRAINER: trains cannot crash
  graphicsMode: 'hd' | 'c64'
  smoothC64Mouse: boolean
  /** Active CRT checkbox state for the selected graphics mode. */
  crtEnabled: boolean
  /** Persist independent CRT choices for C64 and HD modes. */
  crtEnabledC64: boolean
  crtEnabledHd: boolean
  crtAntialiasing: boolean
  crtRasterWidth: number
  crtIntensity: number
  crtColorMode: 'color' | 'bw' | 'mono'
  crtPalette: C64CrtPalette
}

export interface ScoreEntry {
  score: number
  level: number
  date: number
  name: string
}

/** Campaign frontier: the newest level being played and the carried score. */
export interface Progress {
  level: number // 1-based
  score: number
}

export interface BankProgress {
  furthestLevel: number // highest unlocked frontier within this bank (1–9); 0 = not started
  currentLevel: number // level to resume (1–9)
  score: number // carried bank score, preserved when changing selected levels
  completedLevels?: number[] // durable clears for this player and bank
}

export interface PlayerProfile {
  name: string
  bankProgress: Record<string, BankProgress>
  bankUnlocked: Record<string, boolean>
}

export interface ActiveBankLock {
  playerName: string
  bank: string
}

/** Parameters exposed by the original board editor, adapted to the browser engine. */
export interface CustomBoardParams {
  orders: number
  timePerOrder: number
  crashes: number
  maxRobots: number
  density: 'low' | 'medium' | 'high'
  speed: 'slow' | 'normal' | 'fast'
  destInfo: boolean
}

export const CRT_MODE_DEFAULTS = {
  color: { crtAntialiasing: false, crtRasterWidth: 1.4, crtIntensity: 0.75 },
  bw: { crtAntialiasing: true, crtRasterWidth: 1.9, crtIntensity: 0.95 },
  mono: { crtAntialiasing: false, crtRasterWidth: 1, crtIntensity: 0.45 },
} as const

export const DEFAULT_CUSTOM_PARAMS: CustomBoardParams = {
  orders: 5,
  timePerOrder: 25,
  crashes: 10,
  maxRobots: 3,
  density: 'high',
  speed: 'fast',
  destInfo: true,
}

/** a user-made board from the plan editor */
export interface CustomBoard {
  name: string
  bank?: string // M–X editor-bank slot; old imported boards default to M
  edges: number[][] // polylines in tile-center coords, same units as RawLevel.edges
  stations: [number, number][]
  params?: CustomBoardParams // absent on older saved/imported boards
}

export interface SaveData {
  /** One-time defaults migration for the smooth C64 mouse setting. */
  cursorDefaultsVersion?: number
  /** One-time CRT preset defaults migration; version 2 normalizes old max-width defaults. */
  crtPresetDefaultsVersion?: number
  playerName: string // currently selected profile name
  players: PlayerProfile[] // each player owns independent per-bank resume data
  activeBankLock: ActiveBankLock | null // current bank run, retargeted when a player starts another bank
  settings: Settings
  maxLevel: number // highest unlocked level (1-based)
  progress: Progress // campaign frontier (level + carried score)
  levelBest: Record<string, number> // legacy global per-level bests
  selectedBank: string // active menu bank A–X
  bankProgress: Record<string, BankProgress>
  bankUnlocked: Record<string, boolean> // all nine levels unlocked for completed/cheated game banks
  scores: ScoreEntry[]
  /** Original C64 HIGHSCORES remain isolated from the browser-menu bank tables. */
  scoresByBank: Record<string, ScoreEntry[]>
  ownScoresByBank: Record<string, ScoreEntry[]>
  lastScore: number
  customBoards: CustomBoard[] // editor plans (played as U:... levels, no campaign scoring)
}

const KEY = 'locobots-save-v2'

const DEFAULTS: SaveData = {
  cursorDefaultsVersion: 1,
  crtPresetDefaultsVersion: 2,
  playerName: 'PLAYER',
  players: [{ name: 'PLAYER', bankProgress: {}, bankUnlocked: {} }],
  activeBankLock: null,
  settings: { language: 'pl', musicOn: false, sfxOn: false, audioOn: false, c64SoundOn: true, sidProfile: '6581-r2', showFps: false, showDpad: false, trainerTime: false, trainerNoCollisions: false, graphicsMode: 'c64', smoothC64Mouse: true, crtEnabled: true, crtEnabledC64: true, crtEnabledHd: false, crtAntialiasing: false, crtRasterWidth: 1.4, crtIntensity: 0.75, crtColorMode: 'color', crtPalette: 'current' },
  maxLevel: 1,
  progress: { level: 1, score: 0 },
  levelBest: {},
  selectedBank: 'A',
  bankProgress: {},
  bankUnlocked: {},
  scores: [],
  scoresByBank: {},
  ownScoresByBank: {},
  lastScore: 0,
  customBoards: [],
}

/** total levels — keep in sync with LEVEL_COUNT (engine data) */
const MAX_LEVELS = 108

function clampSettingNumber(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) {
      const fresh = structuredClone(DEFAULTS)
      wipeJunkScoresOnce(fresh)
      wipeHighScores50h84(fresh)
      return fresh
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>
    // migrate v1 (no progress/levelBest)
    const legacyKey = 'locobots-save-v1'
    let legacy: Partial<SaveData> | null = null
    try {
      const raw1 = localStorage.getItem(legacyKey)
      if (raw1 && (!parsed.progress || !parsed.progress.level)) legacy = JSON.parse(raw1)
    } catch {
      /* ignore */
    }
    const src = { ...legacy, ...parsed }
    const storedSettings = { ...(src.settings ?? {}) } as Partial<Settings> & {
      graphicsPalette?: unknown
    }
    // Drop obsolete UI-only settings instead of restoring them from old saves.
    delete storedSettings.graphicsPalette
    delete (storedSettings as Partial<Settings> & { trainerShowTargets?: unknown }).trainerShowTargets
    const playerName = normalizePlayerName(src.playerName) || 'PLAYER'
    const legacyUnlocked = sanitizeBankUnlocked(src.bankUnlocked)
    const legacyProgress = sanitizeBankProgress(src.bankProgress, legacyUnlocked)
    const players = sanitizePlayers(src.players)
    const activeBankLock = sanitizeActiveBankLock(src.activeBankLock)
    let active = players.find((player) => player.name === playerName)
    if (!active) {
      active = { name: playerName, bankProgress: legacyProgress, bankUnlocked: legacyUnlocked }
      players.push(active)
    }
    const crtColorMode = src.settings?.crtColorMode === 'bw' || src.settings?.crtColorMode === 'mono'
      ? src.settings.crtColorMode : 'color'
    const crtDefaultsVersion = typeof src.crtPresetDefaultsVersion === 'number' ? src.crtPresetDefaultsVersion : 0
    const migrateCrtPreset = crtDefaultsVersion < 1
    const migrateCrtMaxRasterWidth = crtDefaultsVersion < 2 && src.settings?.crtRasterWidth === 2.5
    const crtPreset = CRT_MODE_DEFAULTS[crtColorMode]
    const graphicsMode = src.settings?.graphicsMode === 'hd' ? 'hd' : 'c64'
    const legacyCrtEnabled = src.settings?.crtEnabled === true
    // Older saves had one shared checkbox. Keep a legacy explicit ON choice in
    // HD, while old OFF/missing values migrate to the requested C64-on / HD-off
    // defaults. Newer saves retain each mode's independent preference.
    const crtEnabledC64 = typeof src.settings?.crtEnabledC64 === 'boolean'
      ? src.settings.crtEnabledC64 : true
    const crtEnabledHd = typeof src.settings?.crtEnabledHd === 'boolean'
      ? src.settings.crtEnabledHd : legacyCrtEnabled
    return {
      cursorDefaultsVersion: 1,
      crtPresetDefaultsVersion: 2,
      // Preserve selected sound modes and graphics across reloads. The session
      // loader below keeps the master audio output off until a user enables it.
      settings: {
        ...DEFAULTS.settings,
        ...storedSettings,
        language: src.settings?.language === 'en' ? 'en' : 'pl',
        graphicsMode,
        smoothC64Mouse: (src.cursorDefaultsVersion ?? 0) >= 1
          ? src.settings?.smoothC64Mouse !== false
          : true,
        crtColorMode,
        crtPalette: src.settings?.crtPalette === 'pepto' || src.settings?.crtPalette === 'colodore' || src.settings?.crtPalette === 'vice'
          ? src.settings.crtPalette : 'current',
        crtEnabledC64,
        crtEnabledHd,
        crtEnabled: graphicsMode === 'c64' ? crtEnabledC64 : crtEnabledHd,
        crtAntialiasing: migrateCrtPreset ? crtPreset.crtAntialiasing : src.settings?.crtAntialiasing === true,
        crtRasterWidth: migrateCrtPreset || migrateCrtMaxRasterWidth
          ? crtPreset.crtRasterWidth
          : clampSettingNumber(src.settings?.crtRasterWidth, 0.5, 2.5, crtPreset.crtRasterWidth),
        crtIntensity: migrateCrtPreset ? crtPreset.crtIntensity : clampSettingNumber(src.settings?.crtIntensity, 0, 1, crtPreset.crtIntensity),
        // Music and effects are independent channels and may be enabled together.
        musicOn: src.settings?.musicOn === true,
        sfxOn: src.settings?.sfxOn === true,
        audioOn: src.settings?.audioOn === undefined
          ? src.settings?.musicOn === true || src.settings?.sfxOn === true
          : src.settings.audioOn === true,
        c64SoundOn: src.settings?.c64SoundOn !== false,
        sidProfile: src.settings?.sidProfile === '6581-r4' || src.settings?.sidProfile === '8580'
          ? src.settings.sidProfile : '6581-r2',
      },
      maxLevel: Math.max(1, Math.min(MAX_LEVELS, (src as { maxLevel?: number }).maxLevel ?? 1)),
      progress: {
        level: Math.max(1, Math.min(MAX_LEVELS, src.progress?.level ?? 1)),
        score: Math.max(0, src.progress?.score ?? 0),
      },
      levelBest: src.levelBest && typeof src.levelBest === 'object' ? src.levelBest : {},
      selectedBank: sanitizeBankLetter(src.selectedBank) ?? 'A',
      players,
      activeBankLock,
      bankProgress: active.bankProgress,
      bankUnlocked: active.bankUnlocked,
      scores: sanitizeScores(src.scores),
      scoresByBank: sanitizeScoresByBank((src as Partial<SaveData>).scoresByBank),
      ownScoresByBank: sanitizeOwnScoresByBank((src as Partial<SaveData>).ownScoresByBank),
      lastScore: src.lastScore ?? 0,
      customBoards: Array.isArray(src.customBoards) ? src.customBoards.slice(0, 20) : [],
      playerName,
    }
  } catch {
    return structuredClone(DEFAULTS)
  }
}

export function loadSaveChecked(): SaveData {
  const data = loadSave()
  wipeJunkScoresOnce(data)
  wipeHighScores50h84(data)
  return data
}

/** New app sessions always start with the master audio output disabled. */
export function loadSessionSave(): SaveData {
  const data = loadSaveChecked()
  return { ...data, settings: { ...data.settings, audioOn: false, musicOn: false, sfxOn: false } }
}

function sanitizeBankLetter(value: unknown): string | null {
  return typeof value === 'string' && /^[A-X]$/.test(value) ? value : null
}
function sanitizeBankProgress(raw: unknown, unlockedRaw?: unknown): Record<string, BankProgress> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const unlocked = sanitizeBankUnlocked(unlockedRaw)
  const out: Record<string, BankProgress> = {}
  for (const [bank, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[A-X]$/.test(bank) || !value || typeof value !== 'object') continue
    const row = value as Partial<BankProgress>
    const furthestLevel = typeof row.furthestLevel === 'number' && Number.isFinite(row.furthestLevel)
      ? Math.max(0, Math.min(9, Math.floor(row.furthestLevel))) : 0
    const normalizeLevels = (value: unknown): number[] => Array.isArray(value)
      ? [...new Set(value.map((level) => Math.floor(Number(level))).filter((level) => Number.isFinite(level) && level >= 1 && level <= 9))].sort((a, b) => a - b)
      : []
    out[bank] = {
      furthestLevel,
      currentLevel: typeof row.currentLevel === 'number' && Number.isFinite(row.currentLevel)
        ? Math.max(1, Math.min(9, Math.floor(row.currentLevel)))
        : Math.max(1, Math.min(9, furthestLevel + 1)),
      score: typeof row.score === 'number' && Number.isFinite(row.score)
        ? Math.max(0, Math.floor(row.score)) : 0,
      // Before per-level storage existed, progress was strictly sequential.
      completedLevels: row.completedLevels === undefined
        ? unlocked[bank]
          ? furthestLevel === 9 && row.currentLevel === 1 && row.score === 0
            ? Array.from({ length: 9 }, (_, index) => index + 1)
            : furthestLevel > 0 ? [furthestLevel] : []
          : Array.from({ length: furthestLevel }, (_, index) => index + 1)
        : normalizeLevels(row.completedLevels),
    }
  }
  return out
}
function sanitizeBankUnlocked(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, boolean> = {}
  for (const [bank, unlocked] of Object.entries(raw as Record<string, unknown>)) {
    if (/^[A-X]$/.test(bank) && unlocked === true) out[bank] = true
  }
  return out
}

export function normalizePlayerName(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 12) : ''
}

function sanitizeActiveBankLock(raw: unknown): ActiveBankLock | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Partial<ActiveBankLock>
  const playerName = normalizePlayerName(row.playerName)
  return playerName && typeof row.bank === 'string' && /^[A-L]$/.test(row.bank)
    ? { playerName, bank: row.bank } : null
}

function sanitizePlayers(raw: unknown): PlayerProfile[] {
  if (!Array.isArray(raw)) return []
  const players = new Map<string, PlayerProfile>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Partial<PlayerProfile>
    const name = normalizePlayerName(row.name)
    if (!name) continue
    const bankUnlocked = sanitizeBankUnlocked(row.bankUnlocked)
    players.set(name, {
      name,
      bankProgress: sanitizeBankProgress(row.bankProgress, bankUnlocked),
      bankUnlocked,
    })
  }
  return [...players.values()]
}

function syncActivePlayer(data: SaveData): void {
  const name = normalizePlayerName(data.playerName)
  const active = data.players.find((player) => player.name === name)
  if (active) {
    active.bankProgress = data.bankProgress
    active.bankUnlocked = data.bankUnlocked
  }
}

export function selectPlayer(data: SaveData, name: string): SaveData {
  const normalized = normalizePlayerName(name)
  const selected = data.players.find((player) => player.name === normalized)
  if (!selected) return data
  syncActivePlayer(data)
  if (normalized !== data.playerName) data.activeBankLock = null
  data.playerName = selected.name
  data.bankProgress = structuredClone(selected.bankProgress)
  data.bankUnlocked = structuredClone(selected.bankUnlocked)
  persist(data)
  return data
}

export function addPlayer(data: SaveData, name: string): SaveData {
  const normalized = normalizePlayerName(name)
  if (!normalized) return data
  const existing = data.players.find((player) => player.name === normalized)
  if (existing) return selectPlayer(data, normalized)
  syncActivePlayer(data)
  // PLAYER is only a starter placeholder. Replace it with the first real nick
  // while it has no bank progress, instead of keeping a phantom profile forever.
  const placeholder = data.players.find((player) => player.name === 'PLAYER')
  if (normalized !== 'PLAYER' && placeholder &&
      Object.keys(placeholder.bankProgress).length === 0 && Object.keys(placeholder.bankUnlocked).length === 0) {
    data.players = data.players.filter((player) => player !== placeholder)
  }
  const profile: PlayerProfile = { name: normalized, bankProgress: {}, bankUnlocked: {} }
  data.players = [...data.players, profile]
  return selectPlayer(data, normalized)
}

/** Last stage and carried points to restore after a reload or game-over. */
export function lockBankPlayer(data: SaveData, bank: string): SaveData {
  if (!/^[A-L]$/.test(bank)) throw new Error(`Invalid game bank: ${bank}`)
  data.activeBankLock = { playerName: data.playerName, bank }
  persist(data)
  return data
}

export function isBankLevelCompleted(data: SaveData, bank: string, localLevel: number): boolean {
  return /^[A-L]$/.test(bank) && (data.bankProgress[bank]?.completedLevels ?? []).includes(localLevel)
}

export function shouldScoreBankLevel(data: SaveData, bank: string, localLevel: number): boolean {
  return /^[A-L]$/.test(bank) && localLevel >= 1 && localLevel <= 9 &&
    !isBankLevelCompleted(data, bank, localLevel)
}

export function isBankComplete(data: SaveData, bank: string): boolean {
  return /^[A-L]$/.test(bank) && (data.bankProgress[bank]?.completedLevels ?? []).length === 9
}

/** Hide row checks once the entire bank is complete; keep individual green checks beforehand. */
export function shouldShowLevelCompletionCheck(data: SaveData, bank: string, localLevel: number): boolean {
  return !isBankComplete(data, bank) && isBankLevelCompleted(data, bank, localLevel)
}

export function maxPlayableBankLevel(data: SaveData, bank: string): number {
  if (!/^[A-L]$/.test(bank)) return 0
  return data.bankUnlocked[bank]
    ? 9
    : Math.max(1, Math.min(9, (data.bankProgress[bank]?.furthestLevel ?? 0) + 1))
}

export function nextIncompleteBankLevel(data: SaveData, bank: string): number | null {
  const max = maxPlayableBankLevel(data, bank)
  if (max === 0) return null
  const completed = data.bankProgress[bank]?.completedLevels ?? []
  return Array.from({ length: max }, (_, index) => index + 1).find((level) => !completed.includes(level)) ?? null
}

/** Keep the carried score when the player selects a different stage. */
export function getBankScore(data: SaveData, bank: string): number {
  return Math.max(0, Math.floor(data.bankProgress[bank]?.score ?? 0))
}

export function checkpointBankProgress(data: SaveData, bank: string, localLevel: number, score: number): SaveData {
  if (!/^[A-L]$/.test(bank)) throw new Error(`Invalid game bank: ${bank}`)
  const previous = data.bankProgress[bank] ?? { furthestLevel: 0, currentLevel: 1, score: 0 }
  data.bankProgress[bank] = {
    ...previous,
    currentLevel: Math.max(1, Math.min(9, Math.floor(localLevel))),
    score: Math.max(0, Math.floor(score)),
  }
  persist(data)
  return data
}

/** Preserve each positive-score run as its own row, even when nicknames
 *  repeat; order by score and retain only the top ten entries. */
function sanitizeScores(raw: unknown): ScoreEntry[] {
  if (!Array.isArray(raw)) return []
  const entries: ScoreEntry[] = []
  for (const e of raw as ScoreEntry[]) {
    if (!e || typeof e.score !== 'number' || e.score <= 0) continue
    const name = String(e.name ?? '').slice(0, 12)
    entries.push({ ...e, name })
  }
  return entries.sort((a, b) => b.score - a.score).slice(0, 10)
}

function sanitizeScoresByBank(raw: unknown): Record<string, ScoreEntry[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, ScoreEntry[]> = {}
  for (const [bank, scores] of Object.entries(raw as Record<string, unknown>)) {
    if (/^[A-X]$/.test(bank)) out[bank] = sanitizeScores(scores)
  }
  return out
}
function sanitizeOwnScoresByBank(raw: unknown): Record<string, ScoreEntry[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, ScoreEntry[]> = {}
  for (const [bank, scores] of Object.entries(raw as Record<string, unknown>)) {
    if (/^[A-L]$/.test(bank)) out[bank] = sanitizeScores(scores)
  }
  return out
}

/** ONE-TIME wipe of the junk leaderboard (retry-exploit garbage + bot rows);
 *  the fresh list is rebuilt by submitScore from real runs */
const SCORES_WIPE_KEY = 'locobots-scores-wipe-50es'
function wipeJunkScoresOnce(data: SaveData): void {
  try {
    if (localStorage.getItem(SCORES_WIPE_KEY)) return
    localStorage.setItem(SCORES_WIPE_KEY, '1')
    if (data.scores.length) {
      data.scores = []
      persist(data)
    }
  } catch {
    /* ignore */
  }
}

/** One-time requested leaderboard reset; campaign and other saves remain intact. */
const HIGHSCORE_WIPE_KEY = 'locobots-highscore-wipe-50h84'
function wipeHighScores50h84(data: SaveData): void {
  try {
    if (localStorage.getItem(HIGHSCORE_WIPE_KEY)) return
    data.scores = []
    persist(data)
    localStorage.setItem(HIGHSCORE_WIPE_KEY, '1')
  } catch {
    /* storage unavailable */
  }
}

/** EDITOR DRAFT: the editor board lives in ITS OWN storage key and is
 *  rewritten on every change — the editor ALWAYS restores its last state
 *  (even unsaved work) after playing, navigating or a full page reload. */
const DRAFT_KEY = 'locobots-editor-draft'
function editorDraftKey(bank: string) { return `${DRAFT_KEY}-${bank}` }
export interface EditorDraft {
  name: string
  edges: number[][]
  stations: [number, number][]
  params?: CustomBoardParams
}
export function saveEditorDraft(d: EditorDraft, bank = 'M') {
  try {
    localStorage.setItem(editorDraftKey(bank), JSON.stringify(d))
  } catch {
    /* ignore */
  }
}
export function loadEditorDraft(bank = 'M'): EditorDraft | null {
  try {
    const raw = localStorage.getItem(editorDraftKey(bank)) ?? (bank === 'M' ? localStorage.getItem(DRAFT_KEY) : null)
    if (!raw) return null
    const j = JSON.parse(raw) as EditorDraft
    if (!Array.isArray(j.edges) || !Array.isArray(j.stations) || typeof j.name !== 'string') return null
    return j
  } catch {
    return null
  }
}
export function clearEditorDraft(bank = 'M') {
  try {
    localStorage.removeItem(editorDraftKey(bank))
    if (bank === 'M') localStorage.removeItem(DRAFT_KEY)
  } catch {
    /* ignore */
  }
}

export function persist(data: SaveData) {
  syncActivePlayer(data)
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    /* storage full/blocked — ignore */
  }
}

export function submitScore(data: SaveData, score: number, level: number, name: string): SaveData {
  data.lastScore = score
  if (score <= 0) {
    persist(data)
    return data
  }
  // Every scored run gets its own immutable row. A player may occupy multiple
  // places in the top ten with the same nick; later runs never rewrite a row.
  const nick = (name.trim() || 'GRACZ').toUpperCase().slice(0, 12)
  data.scores.push({ score, level, date: Date.now(), name: nick })
  data.scores.sort((a, b) => b.score - a.score)
  data.scores = data.scores.slice(0, 10)
  persist(data)
  return data
}

/** Store the C64 HIGHSCORE in its selected game bank, never in another bank's list. */
export function submitBankScore(
  data: SaveData, bank: string, score: number, level: number, name: string,
): SaveData {
  if (!/^[A-X]$/.test(bank)) throw new Error(`Invalid C64 game bank: ${bank}`)
  data.lastScore = score
  if (score <= 0) {
    persist(data)
    return data
  }
  const entries = data.scoresByBank[bank] ?? []
  const nick = (name.trim() || 'GRACZ').toUpperCase().slice(0, 12)
  entries.push({ score, level, date: Date.now(), name: nick })
  entries.sort((a, b) => b.score - a.score)
  data.scoresByBank[bank] = entries.slice(0, 10)
  persist(data)
  return data
}

/** Store browser-menu own-bank records separately; original C64 tables stay untouched. */
export function submitOwnBankScore(data: SaveData, bank: string, score: number, level: number, name: string): SaveData {
  if (!/^[A-L]$/.test(bank)) throw new Error(`Invalid own-menu game bank: ${bank}`)
  data.lastScore = score
  if (score <= 0) {
    persist(data)
    return data
  }
  const entries = data.ownScoresByBank[bank] ?? []
  const nick = (name.trim() || 'GRACZ').toUpperCase().slice(0, 12)
  entries.push({ score, level, date: Date.now(), name: nick })
  entries.sort((a, b) => b.score - a.score)
  data.ownScoresByBank[bank] = entries.slice(0, 10)
  persist(data)
  return data
}

/** Persist a cleared level without changing the carried score/frontier. */
export function markBankLevelCleared(data: SaveData, bank: string, localLevel: number): SaveData {
  if (!/^[A-L]$/.test(bank)) throw new Error(`Invalid game bank: ${bank}`)
  const previous = data.bankProgress[bank] ?? { furthestLevel: 0, currentLevel: 1, score: 0 }
  const cleared = Math.max(1, Math.min(9, Math.floor(localLevel)))
  data.bankProgress[bank] = {
    ...previous,
    completedLevels: [...new Set([...(previous.completedLevels ?? []), cleared])].sort((a, b) => a - b),
  }
  persist(data)
  return data
}

/** Persist level-clearing progress only in the selected bank. */
export function recordBankProgress(data: SaveData, bank: string, localLevel: number, score: number): SaveData {
  if (!/^[A-L]$/.test(bank)) throw new Error(`Invalid game bank: ${bank}`)
  const previous = data.bankProgress[bank] ?? { furthestLevel: 0, currentLevel: 1, score: 0 }
  const cleared = Math.max(0, Math.min(9, Math.floor(localLevel)))
  data.bankProgress[bank] = {
    furthestLevel: Math.max(previous.furthestLevel, cleared),
    currentLevel: Math.min(9, cleared + 1),
    score: Math.max(0, Math.floor(score)),
    completedLevels: [...new Set([...(previous.completedLevels ?? []), cleared])].sort((a, b) => a - b),
  }
  if (cleared >= 9) data.bankUnlocked[bank] = true
  persist(data)
  return data
}

export function unlockBankPlayer(data: SaveData): SaveData {
  data.activeBankLock = null
  persist(data)
  return data
}

export function completeBankProgress(data: SaveData, bank: string): SaveData {
  if (!/^[A-L]$/.test(bank)) throw new Error(`Invalid game bank: ${bank}`)
  const previous = data.bankProgress[bank] ?? { furthestLevel: 0, currentLevel: 1, score: 0 }
  data.bankProgress[bank] = { ...previous, currentLevel: 1, score: 0 }
  if (data.activeBankLock?.playerName === data.playerName && data.activeBankLock.bank === bank) data.activeBankLock = null
  persist(data)
  return data
}

/** Begin a fresh replay after a completed bank, keeping its unlocks and score rows. */
export function startBankReplay(data: SaveData, bank: string): SaveData {
  if (!/^[A-L]$/.test(bank)) throw new Error(`Invalid game bank: ${bank}`)
  if (!isBankComplete(data, bank)) return data
  const previous = data.bankProgress[bank] ?? { furthestLevel: 0, currentLevel: 1, score: 0 }
  data.bankProgress[bank] = { ...previous, currentLevel: 1, score: 0, completedLevels: [] }
  persist(data)
  return data
}

export function unlockBankLevels(data: SaveData, bank: string): SaveData {
  if (!/^[A-X]$/.test(bank)) throw new Error(`Invalid bank: ${bank}`)
  data.bankUnlocked[bank] = true
  persist(data)
  return data
}

export function resetBankProgress(data: SaveData, bank: string): SaveData {
  if (!/^[A-X]$/.test(bank)) throw new Error(`Invalid bank: ${bank}`)
  data.bankProgress[bank] = { furthestLevel: 0, currentLevel: 1, score: 0, completedLevels: [] }
  persist(data)
  return data
}

export function resetBankLevels(data: SaveData, bank: string): SaveData {
  if (!/^[A-X]$/.test(bank)) throw new Error(`Invalid bank: ${bank}`)
  delete data.bankUnlocked[bank]
  persist(data)
  return data
}

/** record the per-level best (ranking) — returns updated save (does not persist) */
export function recordLevelBest(data: SaveData, levelIdx1: number, score: number): SaveData {
  const key = String(levelIdx1)
  if (score > (data.levelBest[key] ?? 0)) {
    data.levelBest[key] = score
  }
  return data
}

/** SOFT player-progress reset: points + campaign position back to the start;
 *  unlocked LEVELS, best scores, settings and editor plans STAY */
export function resetProgress(): SaveData {
  const fresh: SaveData = structuredClone(loadSave())
  fresh.progress = { level: 1, score: 0 }
  persist(fresh)
  return fresh
}

/** Reset only the level unlocks that go beyond the player's current campaign
 *  frontier. Levels already reached/played, progress, points, best scores,
 *  settings and editor plans stay intact. RESET PROGRESU is the separate
 *  operation that rewinds the campaign position and carried score. */
export function resetLevels(): SaveData {
  const fresh: SaveData = structuredClone(loadSave())
  fresh.maxLevel = fresh.progress.level
  persist(fresh)
  return fresh
}

export interface Settings {
  musicOn: boolean
  sfxOn: boolean
  showFps: boolean
  showDpad: boolean
  trainerTime: boolean // TRAINER: timer frozen
  trainerNoCollisions: boolean // TRAINER: trains cannot crash
  trainerShowTargets: boolean // TRAINER: highlight each robot's destination station
  graphicsMode: 'hd' | 'c64'
  crtEnabled: boolean
  crtAntialiasing: boolean
  crtRasterWidth: number
  crtIntensity: number
  crtColorMode: 'color' | 'bw' | 'mono'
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
  furthestLevel: number // highest cleared level within this bank (1–9); 0 = not started
  score: number // most recently saved in-bank score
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
  color: { crtAntialiasing: false, crtRasterWidth: 1.4, crtIntensity: 0.7 },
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
  playerName: string // the nick typed on the menu screen (default Player)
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
  playerName: 'Player',
  settings: { musicOn: false, sfxOn: false, showFps: false, showDpad: false, trainerTime: false, trainerNoCollisions: false, trainerShowTargets: false, graphicsMode: 'c64', crtEnabled: true, crtAntialiasing: false, crtRasterWidth: 1.4, crtIntensity: 0.7, crtColorMode: 'color' },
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
    // Drop the unrelated C64-palette field introduced by the previous UI.
    delete storedSettings.graphicsPalette
    return {
      // SESSION AUDIO ALWAYS STARTS OFF: musicOn/sfxOn are session toggles —
      // only the press itself opens the audio context (iOS keeps it closed
      // until a gesture), so saved ON values are never restored on page open
      settings: {
        ...DEFAULTS.settings,
        ...storedSettings,
        graphicsMode: src.settings?.graphicsMode === 'hd' ? 'hd' : 'c64',
        crtColorMode: src.settings?.crtColorMode === 'bw' || src.settings?.crtColorMode === 'mono' ? src.settings.crtColorMode : 'color',
        crtEnabled: src.settings?.crtEnabled !== false,
        crtAntialiasing: src.settings?.crtAntialiasing === true,
        crtRasterWidth: clampSettingNumber(src.settings?.crtRasterWidth, 0.5, 2.5, 1.4),
        crtIntensity: clampSettingNumber(src.settings?.crtIntensity, 0, 1, 0.7),
        musicOn: false,
        sfxOn: false,
      },
      maxLevel: Math.max(1, Math.min(MAX_LEVELS, (src as { maxLevel?: number }).maxLevel ?? 1)),
      progress: {
        level: Math.max(1, Math.min(MAX_LEVELS, src.progress?.level ?? 1)),
        score: Math.max(0, src.progress?.score ?? 0),
      },
      levelBest: src.levelBest && typeof src.levelBest === 'object' ? src.levelBest : {},
      selectedBank: sanitizeBankLetter(src.selectedBank) ?? 'A',
      bankProgress: sanitizeBankProgress(src.bankProgress),
      bankUnlocked: sanitizeBankUnlocked(src.bankUnlocked),
      scores: sanitizeScores(src.scores),
      scoresByBank: sanitizeScoresByBank((src as Partial<SaveData>).scoresByBank),
      ownScoresByBank: sanitizeOwnScoresByBank((src as Partial<SaveData>).ownScoresByBank),
      lastScore: src.lastScore ?? 0,
      customBoards: Array.isArray(src.customBoards) ? src.customBoards.slice(0, 20) : [],
      playerName: typeof src.playerName === 'string' && src.playerName.trim() ? src.playerName.trim().slice(0, 12) : 'Player',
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

/** valid entries only (positive score), ONE best entry per nick — the old
 *  retry-exploit spammed duplicates/junk; the list stays clean */
function sanitizeBankLetter(value: unknown): string | null {
  return typeof value === 'string' && /^[A-X]$/.test(value) ? value : null
}
function sanitizeBankProgress(raw: unknown): Record<string, BankProgress> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, BankProgress> = {}
  for (const [bank, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[A-X]$/.test(bank) || !value || typeof value !== 'object') continue
    const row = value as Partial<BankProgress>
    out[bank] = {
      furthestLevel: typeof row.furthestLevel === 'number' && Number.isFinite(row.furthestLevel)
        ? Math.max(0, Math.min(9, Math.floor(row.furthestLevel))) : 0,
      score: typeof row.score === 'number' && Number.isFinite(row.score)
        ? Math.max(0, Math.floor(row.score)) : 0,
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

function sanitizeScores(raw: unknown): ScoreEntry[] {
  if (!Array.isArray(raw)) return []
  const byName = new Map<string, ScoreEntry>()
  for (const e of raw as ScoreEntry[]) {
    if (!e || typeof e.score !== 'number' || e.score <= 0) continue
    const name = String(e.name ?? '').slice(0, 12)
    const prev = byName.get(name)
    if (!prev || e.score > prev.score) byName.set(name, { ...e, name })
  }
  return [...byName.values()].sort((a, b) => b.score - a.score).slice(0, 10)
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
  // the nick comes from the MENU field (default Player): ONE best entry per
  // nick — a beaten record REPLACES the old one, never appends junk
  const nick = (name.trim() || 'GRACZ').toUpperCase().slice(0, 12)
  const existing = data.scores.find((e) => e.name === nick)
  if (existing) {
    if (score > existing.score) {
      existing.score = score
      existing.level = level
      existing.date = Date.now()
    }
  } else {
    data.scores.push({ score, level, date: Date.now(), name: nick })
  }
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
  const existing = entries.find((entry) => entry.name === nick)
  if (existing) {
    if (score > existing.score) {
      existing.score = score
      existing.level = level
      existing.date = Date.now()
    }
  } else {
    entries.push({ score, level, date: Date.now(), name: nick })
  }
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
  const existing = entries.find((entry) => entry.name === nick)
  if (existing) {
    if (score > existing.score) {
      existing.score = score
      existing.level = level
      existing.date = Date.now()
    }
  } else entries.push({ score, level, date: Date.now(), name: nick })
  entries.sort((a, b) => b.score - a.score)
  data.ownScoresByBank[bank] = entries.slice(0, 10)
  persist(data)
  return data
}

/** Persist level-clearing progress only in the selected bank. */
export function recordBankProgress(data: SaveData, bank: string, localLevel: number, score: number): SaveData {
  if (!/^[A-L]$/.test(bank)) throw new Error(`Invalid game bank: ${bank}`)
  const previous = data.bankProgress[bank] ?? { furthestLevel: 0, score: 0 }
  const cleared = Math.max(0, Math.min(9, Math.floor(localLevel)))
  data.bankProgress[bank] = {
    furthestLevel: Math.max(previous.furthestLevel, cleared),
    score: Math.max(0, Math.floor(score)),
  }
  if (cleared >= 9) data.bankUnlocked[bank] = true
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
  data.bankProgress[bank] = { furthestLevel: 0, score: 0 }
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

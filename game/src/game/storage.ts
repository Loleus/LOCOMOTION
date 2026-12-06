export interface Settings {
  musicOn: boolean
  sfxOn: boolean
  showFps: boolean
  showDpad: boolean
  trainerTime: boolean // TRAINER: timer frozen
  trainerShowTargets: boolean // TRAINER: highlight each robot's destination station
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

/** a user-made board from the plan editor (minimal editor state) */
export interface CustomBoard {
  name: string
  edges: number[][] // polylines in tile-center coords, same units as RawLevel.edges
  stations: [number, number][]
}

export interface SaveData {
  settings: Settings
  maxLevel: number // highest unlocked level (1-based)
  progress: Progress // campaign frontier (level + carried score)
  levelBest: Record<string, number> // per-level best score — ranking (key = 1-based level)
  scores: ScoreEntry[]
  lastScore: number
  customBoards: CustomBoard[] // editor plans (played as U:... levels, no campaign scoring)
}

const KEY = 'locobots-save-v2'

const DEFAULTS: SaveData = {
  settings: { musicOn: false, sfxOn: true, showFps: false, showDpad: false, trainerTime: false, trainerShowTargets: false },
  maxLevel: 1,
  progress: { level: 1, score: 0 },
  levelBest: {},
  scores: [],
  lastScore: 0,
  customBoards: [],
}

/** total levels — keep in sync with LEVEL_COUNT (engine data) */
const MAX_LEVELS = 108

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return structuredClone(DEFAULTS)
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
    return {
      settings: { ...DEFAULTS.settings, ...(src.settings ?? {}) },
      maxLevel: Math.max(1, Math.min(MAX_LEVELS, (src as { maxLevel?: number }).maxLevel ?? 1)),
      progress: {
        level: Math.max(1, Math.min(MAX_LEVELS, src.progress?.level ?? 1)),
        score: Math.max(0, src.progress?.score ?? 0),
      },
      levelBest: src.levelBest && typeof src.levelBest === 'object' ? src.levelBest : {},
      scores: Array.isArray(src.scores) ? src.scores.slice(0, 10) : [],
      lastScore: src.lastScore ?? 0,
      customBoards: Array.isArray(src.customBoards) ? src.customBoards.slice(0, 20) : [],
    }
  } catch {
    return structuredClone(DEFAULTS)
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
  const entry: ScoreEntry = { score, level, date: Date.now(), name: (name.trim() || 'GRACZ').toUpperCase().slice(0, 12) }
  data.scores.push(entry)
  data.scores.sort((a, b) => b.score - a.score)
  data.scores = data.scores.slice(0, 10)
  data.lastScore = score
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

/** FULL levels reset: everything back to the FIRST level (wozzle RESET ALL):
 *  points, unlocks, bests — the campaign starts from zero */
export function resetLevels(): SaveData {
  const fresh: SaveData = structuredClone(DEFAULTS)
  persist(fresh)
  return fresh
}

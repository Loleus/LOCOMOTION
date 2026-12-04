export interface Settings {
  musicOn: boolean
  sfxOn: boolean
  showFps: boolean
  tutorialOn: boolean
  trainerTime: boolean // TRAINER: timer frozen
  trainerShowTargets: boolean // TRAINER: highlight each robot's destination station
}

export interface ScoreEntry {
  score: number
  level: number
  date: number
  name: string
}

export interface SaveData {
  settings: Settings
  maxLevel: number // highest unlocked level (1-based)
  scores: ScoreEntry[]
  lastScore: number
}

const KEY = 'locobots-save-v1'

const DEFAULTS: SaveData = {
  settings: { musicOn: false, sfxOn: true, showFps: false, tutorialOn: true, trainerTime: false, trainerShowTargets: false },
  maxLevel: 1,
  scores: [],
  lastScore: 0,
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return structuredClone(DEFAULTS)
    const parsed = JSON.parse(raw) as Partial<SaveData>
    return {
      settings: { ...DEFAULTS.settings, ...(parsed.settings ?? {}) },
      maxLevel: Math.max(1, Math.min(12, parsed.maxLevel ?? 1)),
      scores: Array.isArray(parsed.scores) ? parsed.scores.slice(0, 10) : [],
      lastScore: parsed.lastScore ?? 0,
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

export function submitScore(data: SaveData, score: number, level: number): SaveData {
  const entry: ScoreEntry = { score, level, date: Date.now(), name: 'BOT' }
  data.scores.push(entry)
  data.scores.sort((a, b) => b.score - a.score)
  data.scores = data.scores.slice(0, 10)
  data.lastScore = score
  persist(data)
  return data
}

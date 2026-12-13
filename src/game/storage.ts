import { LeaderboardEntry, LevelDifficulty, LevelRecord, SavedProgress } from './types';
import {
  DEFAULT_UPGRADES,
  STARTER_SALVAGE_CREDITS,
  sanitizeCredits,
  sanitizeUpgrades,
} from './upgrades';

const STORAGE_KEY = 'buoyancy_quest_records_v2';
const LEGACY_KEY = 'buoyancy_quest_progress_v1';

export const DEFAULT_PILOT_NAME = 'Diver';

export function createEmptyProgress(): SavedProgress {
  return {
    pilotName: DEFAULT_PILOT_NAME,
    highestUnlockedLevel: 9,
    records: {},
    leaderboard: [],
    salvagedCredits: STARTER_SALVAGE_CREDITS,
    upgrades: { ...DEFAULT_UPGRADES },
  };
}

export function sanitizePilotName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 18);
  return cleaned.length > 0 ? cleaned : DEFAULT_PILOT_NAME;
}

export function sortLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.clearTime !== b.clearTime) return a.clearTime - b.clearTime;
    return a.timestamp - b.timestamp;
  });
}

export interface VictoryRunInput {
  levelIndex: number;
  levelNumber: number;
  levelName: string;
  difficulty: LevelDifficulty;
  score: number;
  clearTime: number;
  hullRemaining: number;
  airRemaining: number;
  totalLevels: number;
  timestamp?: number;
}

export interface RecordVictoryResult {
  progress: SavedProgress;
  isNewBestScore: boolean;
  isNewBestTime: boolean;
  entry: LeaderboardEntry;
}

export function recordLevelVictory(
  current: SavedProgress,
  run: VictoryRunInput
): RecordVictoryResult {
  const roundedScore = Math.max(0, Math.round(run.score));
  const roundedTime = Math.max(0.1, Math.round(run.clearTime * 10) / 10);
  const prev: LevelRecord = current.records[run.levelNumber] ?? {
    bestScore: 0,
    bestTime: null,
    clears: 0,
  };

  const isNewBestScore = roundedScore > prev.bestScore;
  const isNewBestTime = prev.bestTime === null || roundedTime < prev.bestTime;

  const updatedRecord: LevelRecord = {
    bestScore: Math.max(prev.bestScore, roundedScore),
    bestTime: prev.bestTime === null ? roundedTime : Math.min(prev.bestTime, roundedTime),
    clears: prev.clears + 1,
  };

  const ts = run.timestamp ?? Date.now();
  const entry: LeaderboardEntry = {
    id: `run-${run.levelNumber}-${ts}-${Math.floor(Math.random() * 10000)}`,
    playerName: sanitizePilotName(current.pilotName),
    levelNumber: run.levelNumber,
    levelName: run.levelName,
    difficulty: run.difficulty,
    score: roundedScore,
    clearTime: roundedTime,
    hullRemaining: run.hullRemaining,
    airRemaining: Math.round(run.airRemaining),
    timestamp: ts,
  };

  // Keep up to top 8 runs per level and top 60 overall
  const combined = sortLeaderboard([...current.leaderboard, entry]);
  const perLevelCounts = new Map<number, number>();
  const pruned: LeaderboardEntry[] = [];
  for (const item of combined) {
    const count = perLevelCounts.get(item.levelNumber) ?? 0;
    if (count < 8 && pruned.length < 60) {
      pruned.push(item);
      perLevelCounts.set(item.levelNumber, count + 1);
    }
  }

  const nextUnlocked = Math.min(
    run.totalLevels - 1,
    Math.max(current.highestUnlockedLevel, run.levelIndex + 1)
  );

  const nextProgress: SavedProgress = {
    pilotName: current.pilotName,
    highestUnlockedLevel: nextUnlocked,
    records: {
      ...current.records,
      [run.levelNumber]: updatedRecord,
    },
    leaderboard: pruned,
    salvagedCredits: sanitizeCredits(current.salvagedCredits),
    upgrades: sanitizeUpgrades(current.upgrades),
  };

  return {
    progress: nextProgress,
    isNewBestScore,
    isNewBestTime,
    entry,
  };
}

export function getLeaderboardForLevel(
  progress: SavedProgress,
  levelNumber: number | 'all'
): LeaderboardEntry[] {
  const filtered =
    levelNumber === 'all'
      ? progress.leaderboard
      : progress.leaderboard.filter((e) => e.levelNumber === levelNumber);
  return sortLeaderboard(filtered);
}

export function formatClearTime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '--';
  }
  return `${seconds.toFixed(1)}s`;
}

export function loadProgressFromStorage(totalLevels = 10): SavedProgress {
  if (typeof window === 'undefined') return createEmptyProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      const records: Record<number, LevelRecord> = {};
      if (parsed.records && typeof parsed.records === 'object') {
        for (const [k, v] of Object.entries(parsed.records)) {
          const num = Number(k);
          if (Number.isFinite(num) && v && typeof v === 'object') {
            records[num] = {
              bestScore: Number(v.bestScore) || 0,
              bestTime:
                v.bestTime === null || v.bestTime === undefined
                  ? null
                  : Number(v.bestTime),
              clears: Number(v.clears) || 0,
            };
          }
        }
      }
      const leaderboard = Array.isArray(parsed.leaderboard)
        ? sortLeaderboard(
            parsed.leaderboard.filter(
              (e): e is LeaderboardEntry =>
                Boolean(e && typeof e.levelNumber === 'number' && typeof e.score === 'number')
            )
          )
        : [];
      return {
        pilotName: sanitizePilotName(parsed.pilotName ?? DEFAULT_PILOT_NAME),
        highestUnlockedLevel: Math.max(
          0,
          Math.min(totalLevels - 1, Number(parsed.highestUnlockedLevel ?? totalLevels - 1))
        ),
        records,
        leaderboard,
        salvagedCredits: sanitizeCredits(parsed.salvagedCredits),
        upgrades: sanitizeUpgrades(parsed.upgrades),
      };
    }

    // Migrate legacy v1 bestScores if present
    const legacyRaw = window.localStorage.getItem(LEGACY_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as { bestScores?: Record<number, number> };
      const base = createEmptyProgress();
      if (legacy.bestScores) {
        const levelMap: Record<number, number> = { 0: 1, 1: 4, 2: 10 };
        for (const [idxStr, score] of Object.entries(legacy.bestScores)) {
          const lvlNum = levelMap[Number(idxStr)];
          if (lvlNum && Number(score) > 0) {
            base.records[lvlNum] = {
              bestScore: Number(score),
              bestTime: null,
              clears: 1,
            };
          }
        }
      }
      return base;
    }
  } catch {
    // Ignore storage read errors in restricted sandboxes
  }
  return createEmptyProgress();
}

export function saveProgressToStorage(progress: SavedProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota errors
  }
}

export function clearProgressInStorage(): SavedProgress {
  const fresh = createEmptyProgress();
  saveProgressToStorage(fresh);
  return fresh;
}

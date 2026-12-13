import { createSeededRng, DailyDiveMeta, hashSeedString, normalizeDiveSeed } from './dailyDive';
import { MedalTier } from './medals';
import { sanitizePilotName } from './storage';

export type DailyEntrySource = 'player' | 'community' | 'benchmark';

export interface DailyLeaderboardEntry {
  id: string;
  seed: string;
  playerName: string;
  score: number;
  clearTime: number;
  hullRemaining: number;
  maxHull: number;
  airConsumed: number;
  medal: MedalTier;
  source: DailyEntrySource;
  recordedAt: string;
}

export type DailyLeaderboardSort = 'score' | 'time';

const DAILY_LEADERBOARD_STORAGE_KEY = 'buoyancy-quest-daily-leaderboard-v1';
const MAX_ENTRIES_PER_SEED = 25;
const MAX_STORED_SEEDS = 30;

const BENCHMARK_CALLSIGNS = [
  'Nautilus-7',
  'Bathyscaphe-K',
  'Pelagic-V',
  'Hadal-Runner',
  'Sonar-Fox',
  'Trench-Echo',
  'Valkyrie-Sub',
  'Mariana-09',
  'Keel-Drift',
  'Abyssal-J',
  'Coral-Ghost',
  'Brine-Hawk',
];

function computeTokenChecksum(payload: string): string {
  return (hashSeedString(`BQD1-CHECK::${payload}`) >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

/**
 * Deterministically synthesizes 5 seed-specific benchmark diver records so every daily
 * or custom seed has an immediate competitive target ladder to race against.
 */
export function generateSeedBenchmarks(
  seedInput: string,
  meta: Pick<DailyDiveMeta, 'parTime' | 'parAir' | 'timeLimit' | 'maxAir'>
): DailyLeaderboardEntry[] {
  const seed = normalizeDiveSeed(seedInput);
  const rng = createSeededRng(`DAILY-BENCHMARKS-V1::${seed}`);

  // Pick 5 unique callsigns deterministically
  const pool = [...BENCHMARK_CALLSIGNS];
  const picked: string[] = [];
  for (let i = 0; i < 5 && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }

  const tiers: {
    scoreRange: [number, number];
    timeOffset: [number, number];
    hull: number;
    medal: MedalTier;
  }[] = [
    { scoreRange: [2920, 3260], timeOffset: [-9, -3], hull: 3, medal: 'gold' },
    { scoreRange: [2560, 2860], timeOffset: [-3, 3], hull: 3, medal: 'gold' },
    { scoreRange: [2220, 2500], timeOffset: [2, 9], hull: 2, medal: 'silver' },
    { scoreRange: [1880, 2150], timeOffset: [8, 16], hull: 2, medal: 'silver' },
    { scoreRange: [1520, 1810], timeOffset: [15, 25], hull: 1, medal: 'bronze' },
  ];

  return tiers.map((tier, idx) => {
    const score = Math.round(
      tier.scoreRange[0] + rng() * (tier.scoreRange[1] - tier.scoreRange[0])
    );
    const rawTime =
      meta.parTime + tier.timeOffset[0] + rng() * (tier.timeOffset[1] - tier.timeOffset[0]);
    const clearTime = Number(Math.max(16, Math.min(meta.timeLimit - 4, rawTime)).toFixed(2));
    const airConsumed = Math.round(
      Math.max(24, Math.min(meta.maxAir - 8, meta.parAir * (0.78 + idx * 0.11)))
    );

    return {
      id: `bench-${seed}-${idx + 1}`,
      seed,
      playerName: picked[idx] ?? `Diver-${idx + 1}`,
      score,
      clearTime,
      hullRemaining: tier.hull,
      maxHull: 3,
      airConsumed,
      medal: tier.medal,
      source: 'benchmark',
      recordedAt: 'Seed Target',
    };
  });
}

export function sortDailyEntries(
  entries: DailyLeaderboardEntry[],
  sortBy: DailyLeaderboardSort
): DailyLeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (sortBy === 'time') {
      if (a.clearTime !== b.clearTime) return a.clearTime - b.clearTime;
      return b.score - a.score;
    }
    if (b.score !== a.score) return b.score - a.score;
    return a.clearTime - b.clearTime;
  });
}

function isValidMedal(val: unknown): val is MedalTier {
  return val === 'gold' || val === 'silver' || val === 'bronze' || val === 'none';
}

function sanitizeStoredEntry(raw: unknown): DailyLeaderboardEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.seed !== 'string' || typeof r.playerName !== 'string') return null;
  const score = Number(r.score);
  const clearTime = Number(r.clearTime);
  if (!Number.isFinite(score) || score <= 0 || !Number.isFinite(clearTime) || clearTime <= 0) {
    return null;
  }
  const source: DailyEntrySource =
    r.source === 'community' ? 'community' : r.source === 'benchmark' ? 'benchmark' : 'player';
  return {
    id: typeof r.id === 'string' && r.id.length > 0 ? r.id : `${r.seed}-${Date.now()}`,
    seed: normalizeDiveSeed(r.seed),
    playerName: sanitizePilotName(r.playerName),
    score: Math.round(score),
    clearTime: Number(clearTime.toFixed(2)),
    hullRemaining: Math.max(0, Math.min(6, Math.round(Number(r.hullRemaining) || 0))),
    maxHull: Math.max(1, Math.min(6, Math.round(Number(r.maxHull) || 3))),
    airConsumed: Math.max(0, Math.round(Number(r.airConsumed) || 0)),
    medal: isValidMedal(r.medal) ? r.medal : 'bronze',
    source,
    recordedAt: typeof r.recordedAt === 'string' ? r.recordedAt : new Date().toISOString(),
  };
}

export function loadDailyLeaderboardsFromStorage(): Record<string, DailyLeaderboardEntry[]> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(DAILY_LEADERBOARD_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};

    const clean: Record<string, DailyLeaderboardEntry[]> = {};
    for (const [key, list] of Object.entries(parsed)) {
      if (!Array.isArray(list)) continue;
      const seed = normalizeDiveSeed(key);
      const valid = list
        .map(sanitizeStoredEntry)
        .filter((e): e is DailyLeaderboardEntry => e !== null && e.source !== 'benchmark');
      if (valid.length > 0) {
        clean[seed] = sortDailyEntries(valid, 'score').slice(0, MAX_ENTRIES_PER_SEED);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveDailyLeaderboardsToStorage(
  store: Record<string, DailyLeaderboardEntry[]>
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    // Prune to MAX_STORED_SEEDS most recently active seeds
    const keys = Object.keys(store);
    const trimmed: Record<string, DailyLeaderboardEntry[]> = {};
    for (const key of keys.slice(-MAX_STORED_SEEDS)) {
      trimmed[key] = store[key].slice(0, MAX_ENTRIES_PER_SEED);
    }
    window.localStorage.setItem(DAILY_LEADERBOARD_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function recordDailyDiveRun(
  store: Record<string, DailyLeaderboardEntry[]>,
  entryInput: Omit<DailyLeaderboardEntry, 'id' | 'recordedAt'>
): {
  nextStore: Record<string, DailyLeaderboardEntry[]>;
  entry: DailyLeaderboardEntry;
  isNewPersonalBest: boolean;
} {
  const seed = normalizeDiveSeed(entryInput.seed);
  const existing = store[seed] ?? [];
  const prevBestScore = existing
    .filter((e) => e.source === 'player')
    .reduce((max, e) => Math.max(max, e.score), 0);

  const entry: DailyLeaderboardEntry = {
    ...entryInput,
    seed,
    playerName: sanitizePilotName(entryInput.playerName),
    score: Math.round(entryInput.score),
    clearTime: Number(Math.max(0.5, entryInput.clearTime).toFixed(2)),
    id: `${seed}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    recordedAt: new Date().toISOString(),
  };

  const nextList = sortDailyEntries([...existing, entry], 'score').slice(0, MAX_ENTRIES_PER_SEED);
  const nextStore: Record<string, DailyLeaderboardEntry[]> = {
    ...store,
    [seed]: nextList,
  };

  return {
    nextStore,
    entry,
    isNewPersonalBest: entry.source === 'player' && entry.score > prevBestScore,
  };
}

/**
 * Returns the merged, sorted leaderboard for a specific seed combining
 * player runs, imported community runs, and deterministic seed benchmarks.
 */
export function getSeedLeaderboard(
  store: Record<string, DailyLeaderboardEntry[]>,
  meta: DailyDiveMeta,
  sortBy: DailyLeaderboardSort = 'score',
  includeBenchmarks = true
): DailyLeaderboardEntry[] {
  const seed = normalizeDiveSeed(meta.seed);
  const stored = store[seed] ?? [];
  const benchmarks = includeBenchmarks ? generateSeedBenchmarks(seed, meta) : [];
  return sortDailyEntries([...stored, ...benchmarks], sortBy);
}

/**
 * Computes 1-based rank of a given entry id inside a sorted seed leaderboard.
 */
export function getEntryRank(
  entries: DailyLeaderboardEntry[],
  entryId: string
): number | null {
  const idx = entries.findIndex((e) => e.id === entryId);
  return idx >= 0 ? idx + 1 : null;
}

/**
 * Encodes a player's completed Daily Dive run into a compact, checksummed
 * community share code (`BQD1-...`) that friends can paste into the same seed's leaderboard.
 */
export function encodeDailyRunToken(entry: DailyLeaderboardEntry): string {
  const safeName = sanitizePilotName(entry.playerName).replace(/\|/g, '');
  const medalChar =
    entry.medal === 'gold' ? 'G' : entry.medal === 'silver' ? 'S' : entry.medal === 'bronze' ? 'B' : 'N';
  const payload = [
    normalizeDiveSeed(entry.seed),
    safeName,
    String(Math.round(entry.score)),
    String(Math.round(entry.clearTime * 100)),
    String(entry.hullRemaining),
    String(entry.maxHull),
    String(Math.round(entry.airConsumed)),
    medalChar,
  ].join('|');
  const check = computeTokenChecksum(payload);
  return `BQD1-${check}-${payload}`;
}

export interface DecodeRunTokenResult {
  ok: true;
  entry: Omit<DailyLeaderboardEntry, 'id' | 'recordedAt'>;
}

export interface DecodeRunTokenError {
  ok: false;
  error: string;
}

/**
 * Decodes and validates a shared community run code (`BQD1-...`), rejecting
 * tampered checksums, malformed strings, or mismatched seeds (when expectedSeed is provided).
 */
export function decodeDailyRunToken(
  rawToken: string,
  expectedSeed?: string
): DecodeRunTokenResult | DecodeRunTokenError {
  const trimmed = rawToken.trim();
  if (!trimmed.startsWith('BQD1-')) {
    return { ok: false, error: 'Run code must start with BQD1-.' };
  }
  const afterPrefix = trimmed.slice(5);
  const dashIdx = afterPrefix.indexOf('-');
  if (dashIdx !== 6) {
    return { ok: false, error: 'Invalid run code format.' };
  }

  const check = afterPrefix.slice(0, 6).toUpperCase();
  const payload = afterPrefix.slice(7);
  if (computeTokenChecksum(payload) !== check) {
    return { ok: false, error: 'Run code checksum mismatch — verify you copied the full code.' };
  }

  const parts = payload.split('|');
  if (parts.length !== 8) {
    return { ok: false, error: 'Incomplete run code payload.' };
  }

  const [rawSeed, rawName, rawScore, rawCentis, rawHull, rawMaxHull, rawAir, medalChar] = parts;
  const seed = normalizeDiveSeed(rawSeed);
  if (expectedSeed && seed !== normalizeDiveSeed(expectedSeed)) {
    return {
      ok: false,
      error: `Run code is for seed ${seed}, not ${normalizeDiveSeed(expectedSeed)}.`,
    };
  }

  const score = Number(rawScore);
  const clearTime = Number(rawCentis) / 100;
  const hullRemaining = Number(rawHull);
  const maxHull = Number(rawMaxHull);
  const airConsumed = Number(rawAir);

  if (
    !Number.isFinite(score) ||
    score <= 0 ||
    score > 50000 ||
    !Number.isFinite(clearTime) ||
    clearTime < 1 ||
    clearTime > 600
  ) {
    return { ok: false, error: 'Run code contains out-of-range telemetry values.' };
  }

  const medal: MedalTier =
    medalChar === 'G' ? 'gold' : medalChar === 'S' ? 'silver' : medalChar === 'B' ? 'bronze' : 'none';

  return {
    ok: true,
    entry: {
      seed,
      playerName: sanitizePilotName(rawName),
      score: Math.round(score),
      clearTime: Number(clearTime.toFixed(2)),
      hullRemaining: Math.max(0, Math.min(6, Math.round(hullRemaining))),
      maxHull: Math.max(1, Math.min(6, Math.round(maxHull))),
      airConsumed: Math.max(0, Math.round(airConsumed)),
      medal,
      source: 'community',
    },
  };
}

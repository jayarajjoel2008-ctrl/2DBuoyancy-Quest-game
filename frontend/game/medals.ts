export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold';

export interface ParTargets {
  parTime: number; // seconds
  parAir: number; // air units consumed
}

export interface ParEvaluation {
  medal: MedalTier;
  metParTime: boolean;
  metParAir: boolean;
  timeDelta: number; // clearTime - parTime (<= 0 means under/on par)
  airDelta: number; // airConsumed - parAir (<= 0 means under/on par)
}

export interface ExpeditionMedalRecord {
  expeditionId: string;
  bestMedal: MedalTier;
  bestTime: number;
  lowestAirUsed: number;
  bestScore: number;
  clears: number;
  updatedAt: number;
}

const MEDAL_RANK: Record<MedalTier, number> = {
  none: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
};

const EXPEDITION_MEDALS_STORAGE_KEY = 'buoyancy_quest_expedition_medals_v1';

export function getMedalRank(tier: MedalTier): number {
  return MEDAL_RANK[tier];
}

export function getBetterMedal(a: MedalTier, b: MedalTier): MedalTier {
  return MEDAL_RANK[a] >= MEDAL_RANK[b] ? a : b;
}

export function getMedalLabel(tier: MedalTier): string {
  switch (tier) {
    case 'gold':
      return 'Gold';
    case 'silver':
      return 'Silver';
    case 'bronze':
      return 'Bronze';
    default:
      return 'None';
  }
}

export function clampParTime(parTime: number, timeLimit: number): number {
  const safeLimit = Math.max(10, Math.round(timeLimit));
  return Math.max(5, Math.min(safeLimit, Math.round(parTime)));
}

export function clampParAir(parAir: number, maxAir: number): number {
  const safeMax = Math.max(10, Math.round(maxAir));
  return Math.max(5, Math.min(safeMax, Math.round(parAir)));
}

/**
 * Evaluates a cleared stage or full expedition against author par time and par air targets.
 * - Gold: Beat BOTH Par Time (<= parTime) AND Par Air (<= parAir)
 * - Silver: Beat EITHER Par Time OR Par Air, OR finish within 25% of both targets
 * - Bronze: Completed the stage/expedition
 */
export function evaluateParMedal(
  clearTime: number,
  airConsumed: number,
  targets: ParTargets
): ParEvaluation {
  const safeParTime = Math.max(1, targets.parTime);
  const safeParAir = Math.max(1, targets.parAir);
  const roundedTime = Math.round(clearTime * 10) / 10;
  const roundedAir = Math.round(airConsumed);

  const metParTime = roundedTime <= safeParTime + 0.05;
  const metParAir = roundedAir <= safeParAir;
  const nearBoth =
    roundedTime <= safeParTime * 1.25 + 0.05 && roundedAir <= Math.ceil(safeParAir * 1.25);

  let medal: MedalTier = 'bronze';
  if (metParTime && metParAir) {
    medal = 'gold';
  } else if (metParTime || metParAir || nearBoth) {
    medal = 'silver';
  }

  return {
    medal,
    metParTime,
    metParAir,
    timeDelta: Math.round((roundedTime - safeParTime) * 10) / 10,
    airDelta: roundedAir - safeParAir,
  };
}

export function loadExpeditionMedalRecords(): Record<string, ExpeditionMedalRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(EXPEDITION_MEDALS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, ExpeditionMedalRecord>;
  } catch {
    return {};
  }
}

export function mergeExpeditionMedalRecord(
  records: Record<string, ExpeditionMedalRecord>,
  input: {
    expeditionId: string;
    medal: MedalTier;
    totalTime: number;
    totalAirUsed: number;
    totalScore: number;
  }
): {
  nextRecords: Record<string, ExpeditionMedalRecord>;
  record: ExpeditionMedalRecord;
  isNewBestMedal: boolean;
} {
  const prev = records[input.expeditionId];
  const roundedTime = Math.max(0.1, Math.round(input.totalTime * 10) / 10);
  const roundedAir = Math.max(0, Math.round(input.totalAirUsed));
  const roundedScore = Math.max(0, Math.round(input.totalScore));

  const bestMedal = prev ? getBetterMedal(prev.bestMedal, input.medal) : input.medal;
  const isNewBestMedal = !prev || getMedalRank(input.medal) > getMedalRank(prev.bestMedal);

  const record: ExpeditionMedalRecord = {
    expeditionId: input.expeditionId,
    bestMedal,
    bestTime: prev ? Math.min(prev.bestTime, roundedTime) : roundedTime,
    lowestAirUsed: prev ? Math.min(prev.lowestAirUsed, roundedAir) : roundedAir,
    bestScore: prev ? Math.max(prev.bestScore, roundedScore) : roundedScore,
    clears: (prev?.clears ?? 0) + 1,
    updatedAt: Date.now(),
  };

  return {
    nextRecords: {
      ...records,
      [input.expeditionId]: record,
    },
    record,
    isNewBestMedal,
  };
}

export function saveExpeditionMedalRecord(input: {
  expeditionId: string;
  medal: MedalTier;
  totalTime: number;
  totalAirUsed: number;
  totalScore: number;
}): {
  records: Record<string, ExpeditionMedalRecord>;
  record: ExpeditionMedalRecord;
  isNewBestMedal: boolean;
} {
  const existing = loadExpeditionMedalRecords();
  const merged = mergeExpeditionMedalRecord(existing, input);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        EXPEDITION_MEDALS_STORAGE_KEY,
        JSON.stringify(merged.nextRecords)
      );
    } catch {
      // Ignore quota errors
    }
  }
  return {
    records: merged.nextRecords,
    record: merged.record,
    isNewBestMedal: merged.isNewBestMedal,
  };
}

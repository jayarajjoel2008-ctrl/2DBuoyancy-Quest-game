import type { DailyLeaderboardEntry } from './dailyLeaderboard';
import type { LevelRecord, UpgradeState } from './types';

export type TrophyTier = 'bronze' | 'silver' | 'gold' | 'abyssal';

export type AchievementCategory = 'navigation' | 'sonar' | 'salvage' | 'mastery';

export type PilotInsigniaKind =
  | 'compass'
  | 'scholar'
  | 'lockmaster'
  | 'cipher'
  | 'valve'
  | 'commander'
  | 'seedrunner'
  | 'sovereign';

export interface AchievementDefinition {
  id: string;
  code: string;
  name: string;
  description: string;
  category: AchievementCategory;
  tier: TrophyTier;
  points: number;
  target: number;
  unitLabel: string;
  rewardCredits: number;
  unlocksBadgeId?: string;
}

export interface PilotBadgeDefinition {
  id: string;
  name: string;
  insignia: PilotInsigniaKind;
  tier: TrophyTier;
  description: string;
  unlockAchievementId: string | null; // null = unlocked by default
}

export interface AchievementTelemetryStats {
  sonarPings: number;
  beaconsDecrypted: number;
  salvageItemsRecovered: number;
  emergencyPurges: number;
  maxDepthMeters: number;
  dailyDiveClears: number;
}

export interface AchievementsStore {
  stats: AchievementTelemetryStats;
  claimedAchievementIds: string[];
  equippedBadgeId: string;
}

export interface AchievementLiveContext {
  records: Record<number, LevelRecord>;
  upgrades: UpgradeState;
  codexDiscoveredCount: number;
  dailyLeaderboardStore: Record<string, DailyLeaderboardEntry[]>;
}

export interface EvaluatedAchievement {
  definition: AchievementDefinition;
  current: number;
  target: number;
  progressRatio: number;
  isUnlocked: boolean;
  isClaimed: boolean;
  isClaimable: boolean;
  unlockedBadge: PilotBadgeDefinition | null;
}

export interface EvaluatedAchievementsSummary {
  items: EvaluatedAchievement[];
  unlockedCount: number;
  totalCount: number;
  claimedCount: number;
  unclaimedCount: number;
  unclaimedCredits: number;
  earnedPoints: number;
  totalPoints: number;
  unlockedBadgeIds: string[];
  equippedBadge: PilotBadgeDefinition;
}

const ACHIEVEMENTS_STORAGE_KEY = 'buoyancy_quest_achievements_v1';

export const ACHIEVEMENT_CATEGORY_LABELS: Record<AchievementCategory, string> = {
  navigation: 'Navigation',
  sonar: 'Sonar & Recon',
  salvage: 'Salvage & Gear',
  mastery: 'Trench Mastery',
};

export const TROPHY_TIER_LABELS: Record<TrophyTier, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  abyssal: 'Abyssal',
};

export const PILOT_BADGES: PilotBadgeDefinition[] = [
  {
    id: 'badge-cadet',
    name: 'Cadet Diver',
    insignia: 'compass',
    tier: 'bronze',
    description: 'Standard-issue brass bathymetry wings awarded upon submarine commissioning.',
    unlockAchievementId: null,
  },
  {
    id: 'badge-scholar',
    name: 'Pelagic Scholar',
    insignia: 'scholar',
    tier: 'bronze',
    description: 'Awarded to oceanographers cataloging abyssal flora, vents, and relics.',
    unlockAchievementId: 'ach-codex-scholar',
  },
  {
    id: 'badge-lockmaster',
    name: 'Lockmaster',
    insignia: 'lockmaster',
    tier: 'bronze',
    description: 'Earned after completing your first deep-basin salvage docking operation.',
    unlockAchievementId: 'ach-first-clear',
  },
  {
    id: 'badge-cipher',
    name: 'Signal Cryptographer',
    insignia: 'cipher',
    tier: 'silver',
    description: 'Issued to sonar specialists who crack dual-frequency abyssal cipher beacons.',
    unlockAchievementId: 'ach-beacon-cipher',
  },
  {
    id: 'badge-valve-ace',
    name: 'Blow-Valve Ace',
    insignia: 'valve',
    tier: 'silver',
    description: 'Commendation for executing a high-stakes emergency ballast purge ascent.',
    unlockAchievementId: 'ach-emergency-blow',
  },
  {
    id: 'badge-commander',
    name: 'Abyssal Commander',
    insignia: 'commander',
    tier: 'gold',
    description: 'Senior pilot crest honoring five cleared deep-sea campaign stages.',
    unlockAchievementId: 'ach-campaign-veteran',
  },
  {
    id: 'badge-seed-runner',
    name: 'Seed Runner',
    insignia: 'seedrunner',
    tier: 'gold',
    description: 'Awarded for conquering a randomized Daily Deep Dive procedural trench.',
    unlockAchievementId: 'ach-daily-challenger',
  },
  {
    id: 'badge-sovereign',
    name: 'Hadal Sovereign',
    insignia: 'sovereign',
    tier: 'abyssal',
    description: 'Highest maritime distinction for mastering all 10 oceanic stages.',
    unlockAchievementId: 'ach-abyssal-legend',
  },
];

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'ach-commissioning',
    code: 'T-01',
    name: 'Commissioned Pilot',
    description: 'Complete pre-dive drydock commissioning and report to the salvage helm.',
    category: 'navigation',
    tier: 'bronze',
    points: 15,
    target: 1,
    unitLabel: 'commissioned',
    rewardCredits: 75,
  },
  {
    id: 'ach-codex-scholar',
    code: 'T-02',
    name: 'Marine Archivist',
    description: 'Catalog at least 6 specimens in the Marine Encyclopedia field codex.',
    category: 'sonar',
    tier: 'bronze',
    points: 20,
    target: 6,
    unitLabel: 'specimens',
    rewardCredits: 100,
    unlocksBadgeId: 'badge-scholar',
  },
  {
    id: 'ach-first-clear',
    code: 'T-03',
    name: 'Maiden Docking',
    description: 'Successfully dock your salvage capsule to clear any oceanic stage.',
    category: 'navigation',
    tier: 'bronze',
    points: 25,
    target: 1,
    unitLabel: 'stage cleared',
    rewardCredits: 120,
    unlocksBadgeId: 'badge-lockmaster',
  },
  {
    id: 'ach-sonar-pulse',
    code: 'T-04',
    name: 'Acoustic Cartographer',
    description: 'Emit 5 active sonar frequency pulses to sweep dark trench zones.',
    category: 'sonar',
    tier: 'bronze',
    points: 20,
    target: 5,
    unitLabel: 'sonar pulses',
    rewardCredits: 100,
  },
  {
    id: 'ach-beacon-cipher',
    code: 'T-05',
    name: 'Cipher Breaker',
    description: 'Decrypt 2 encrypted salvage beacons using matching directional sonar bands.',
    category: 'sonar',
    tier: 'silver',
    points: 40,
    target: 2,
    unitLabel: 'beacons decrypted',
    rewardCredits: 180,
    unlocksBadgeId: 'badge-cipher',
  },
  {
    id: 'ach-deep-pressure',
    code: 'T-06',
    name: 'Hadal Hull Stress',
    description: 'Descend to 40m depth or deeper under crushing hydrostatic pressure.',
    category: 'navigation',
    tier: 'silver',
    points: 35,
    target: 40,
    unitLabel: 'm max depth',
    rewardCredits: 160,
  },
  {
    id: 'ach-emergency-blow',
    code: 'T-07',
    name: 'Emergency Blow Protocol',
    description: 'Trigger an emergency ballast purge to launch a rapid survival ascent.',
    category: 'salvage',
    tier: 'silver',
    points: 35,
    target: 1,
    unitLabel: 'emergency purge',
    rewardCredits: 140,
    unlocksBadgeId: 'badge-valve-ace',
  },
  {
    id: 'ach-drydock-refit',
    code: 'T-08',
    name: 'Drydock Outfitter',
    description: 'Install 3 total upgrades across hull plating, pressure shield, or air tanks.',
    category: 'salvage',
    tier: 'silver',
    points: 40,
    target: 3,
    unitLabel: 'upgrade tiers',
    rewardCredits: 175,
  },
  {
    id: 'ach-salvage-collector',
    code: 'T-09',
    name: 'Deep Salvage Hauler',
    description: 'Recover 8 salvage buoys, secret caches, or decrypted beacons across dives.',
    category: 'salvage',
    tier: 'silver',
    points: 45,
    target: 8,
    unitLabel: 'items salvaged',
    rewardCredits: 200,
  },
  {
    id: 'ach-campaign-veteran',
    code: 'T-10',
    name: 'Trench Veteran',
    description: 'Clear 5 distinct campaign stages across moderate and hard waters.',
    category: 'mastery',
    tier: 'gold',
    points: 75,
    target: 5,
    unitLabel: 'stages cleared',
    rewardCredits: 300,
    unlocksBadgeId: 'badge-commander',
  },
  {
    id: 'ach-daily-challenger',
    code: 'T-11',
    name: 'Daily Trench Diver',
    description: 'Complete and log a victory on any Daily Deep Dive procedural seed.',
    category: 'mastery',
    tier: 'gold',
    points: 75,
    target: 1,
    unitLabel: 'daily clear',
    rewardCredits: 250,
    unlocksBadgeId: 'badge-seed-runner',
  },
  {
    id: 'ach-abyssal-legend',
    code: 'T-12',
    name: 'Sovereign of the Hadal Rift',
    description: 'Clear all 10 campaign stages from Tidal Conduit through Abyssal Maelstrom.',
    category: 'mastery',
    tier: 'abyssal',
    points: 120,
    target: 10,
    unitLabel: 'stages cleared',
    rewardCredits: 500,
    unlocksBadgeId: 'badge-sovereign',
  },
];

export function createInitialAchievementsStore(): AchievementsStore {
  return {
    stats: {
      sonarPings: 0,
      beaconsDecrypted: 0,
      salvageItemsRecovered: 0,
      emergencyPurges: 0,
      maxDepthMeters: 0,
      dailyDiveClears: 0,
    },
    claimedAchievementIds: [],
    equippedBadgeId: PILOT_BADGES[0].id,
  };
}

export function sanitizeAchievementsStore(
  raw: Partial<AchievementsStore> | null | undefined
): AchievementsStore {
  const base = createInitialAchievementsStore();
  if (!raw || typeof raw !== 'object') return base;

  const validAchIds = new Set(ACHIEVEMENTS.map((a) => a.id));
  const validBadgeIds = new Set(PILOT_BADGES.map((b) => b.id));
  const rawStats = raw.stats ?? ({} as Partial<AchievementTelemetryStats>);

  const num = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

  const claimed = Array.isArray(raw.claimedAchievementIds)
    ? Array.from(
        new Set(
          raw.claimedAchievementIds.filter(
            (id): id is string => typeof id === 'string' && validAchIds.has(id)
          )
        )
      )
    : [];

  const equippedBadgeId =
    typeof raw.equippedBadgeId === 'string' && validBadgeIds.has(raw.equippedBadgeId)
      ? raw.equippedBadgeId
      : base.equippedBadgeId;

  return {
    stats: {
      sonarPings: num(rawStats.sonarPings),
      beaconsDecrypted: num(rawStats.beaconsDecrypted),
      salvageItemsRecovered: num(rawStats.salvageItemsRecovered),
      emergencyPurges: num(rawStats.emergencyPurges),
      maxDepthMeters: num(rawStats.maxDepthMeters),
      dailyDiveClears: num(rawStats.dailyDiveClears),
    },
    claimedAchievementIds: claimed,
    equippedBadgeId,
  };
}

function getBadgeById(id: string | undefined): PilotBadgeDefinition | null {
  if (!id) return null;
  return PILOT_BADGES.find((b) => b.id === id) ?? null;
}

function computeRawProgress(
  def: AchievementDefinition,
  store: AchievementsStore,
  ctx: AchievementLiveContext
): number {
  const clearedStages = Object.values(ctx.records).filter((r) => (r?.clears ?? 0) > 0).length;
  const totalUpgradeTiers =
    (ctx.upgrades.hullPlating || 0) +
    (ctx.upgrades.pressureShield || 0) +
    (ctx.upgrades.airCapacity || 0);
  const playerDailyRuns = Object.values(ctx.dailyLeaderboardStore).reduce(
    (sum, list) => sum + list.filter((e) => e.source === 'player').length,
    0
  );

  switch (def.id) {
    case 'ach-commissioning':
      return 1;
    case 'ach-codex-scholar':
      return ctx.codexDiscoveredCount;
    case 'ach-first-clear':
    case 'ach-campaign-veteran':
    case 'ach-abyssal-legend':
      return clearedStages;
    case 'ach-sonar-pulse':
      return store.stats.sonarPings;
    case 'ach-beacon-cipher':
      return store.stats.beaconsDecrypted;
    case 'ach-deep-pressure':
      return store.stats.maxDepthMeters;
    case 'ach-emergency-blow':
      return store.stats.emergencyPurges;
    case 'ach-drydock-refit':
      return totalUpgradeTiers;
    case 'ach-salvage-collector':
      return store.stats.salvageItemsRecovered;
    case 'ach-daily-challenger':
      return Math.max(store.stats.dailyDiveClears, playerDailyRuns);
    default:
      return 0;
  }
}

export function evaluateAchievements(
  store: AchievementsStore,
  ctx: AchievementLiveContext
): EvaluatedAchievementsSummary {
  const claimedSet = new Set(store.claimedAchievementIds);
  const unlockedAchievementIds = new Set<string>();
  const items: EvaluatedAchievement[] = [];

  let unlockedCount = 0;
  let claimedCount = 0;
  let unclaimedCount = 0;
  let unclaimedCredits = 0;
  let earnedPoints = 0;
  let totalPoints = 0;

  for (const def of ACHIEVEMENTS) {
    totalPoints += def.points;
    const raw = Math.max(0, computeRawProgress(def, store, ctx));
    const current = Math.min(def.target, raw);
    const progressRatio = def.target > 0 ? Math.min(1, raw / def.target) : 1;
    const isUnlocked = raw >= def.target;
    const isClaimed = claimedSet.has(def.id);
    const isClaimable = isUnlocked && !isClaimed;

    if (isUnlocked) {
      unlockedCount += 1;
      earnedPoints += def.points;
      unlockedAchievementIds.add(def.id);
    }
    if (isClaimed) {
      claimedCount += 1;
    }
    if (isClaimable) {
      unclaimedCount += 1;
      unclaimedCredits += def.rewardCredits;
    }

    items.push({
      definition: def,
      current,
      target: def.target,
      progressRatio,
      isUnlocked,
      isClaimed,
      isClaimable,
      unlockedBadge: getBadgeById(def.unlocksBadgeId),
    });
  }

  const unlockedBadgeIds = PILOT_BADGES.filter(
    (b) => b.unlockAchievementId === null || unlockedAchievementIds.has(b.unlockAchievementId)
  ).map((b) => b.id);

  const unlockedBadgeSet = new Set(unlockedBadgeIds);
  const equippedBadge =
    PILOT_BADGES.find((b) => b.id === store.equippedBadgeId && unlockedBadgeSet.has(b.id)) ??
    PILOT_BADGES[0];

  return {
    items,
    unlockedCount,
    totalCount: ACHIEVEMENTS.length,
    claimedCount,
    unclaimedCount,
    unclaimedCredits,
    earnedPoints,
    totalPoints,
    unlockedBadgeIds,
    equippedBadge,
  };
}

export function claimAchievementReward(
  store: AchievementsStore,
  achievementId: string,
  ctx: AchievementLiveContext
): { nextStore: AchievementsStore; creditsAwarded: number; claimed: boolean } {
  const summary = evaluateAchievements(store, ctx);
  const target = summary.items.find((item) => item.definition.id === achievementId);
  if (!target || !target.isClaimable) {
    return { nextStore: store, creditsAwarded: 0, claimed: false };
  }
  const nextStore: AchievementsStore = {
    ...store,
    claimedAchievementIds: [...store.claimedAchievementIds, achievementId],
  };
  return {
    nextStore,
    creditsAwarded: target.definition.rewardCredits,
    claimed: true,
  };
}

export function claimAllAchievementRewards(
  store: AchievementsStore,
  ctx: AchievementLiveContext
): { nextStore: AchievementsStore; creditsAwarded: number; claimedIds: string[] } {
  const summary = evaluateAchievements(store, ctx);
  const claimable = summary.items.filter((item) => item.isClaimable);
  if (claimable.length === 0) {
    return { nextStore: store, creditsAwarded: 0, claimedIds: [] };
  }
  const claimedIds = claimable.map((item) => item.definition.id);
  const creditsAwarded = claimable.reduce((sum, item) => sum + item.definition.rewardCredits, 0);
  const nextStore: AchievementsStore = {
    ...store,
    claimedAchievementIds: Array.from(new Set([...store.claimedAchievementIds, ...claimedIds])),
  };
  return {
    nextStore,
    creditsAwarded,
    claimedIds,
  };
}

export function equipPilotBadge(
  store: AchievementsStore,
  badgeId: string,
  ctx: AchievementLiveContext
): { nextStore: AchievementsStore; equipped: boolean } {
  const summary = evaluateAchievements(store, ctx);
  if (!summary.unlockedBadgeIds.includes(badgeId)) {
    return { nextStore: store, equipped: false };
  }
  if (store.equippedBadgeId === badgeId) {
    return { nextStore: store, equipped: true };
  }
  return {
    nextStore: {
      ...store,
      equippedBadgeId: badgeId,
    },
    equipped: true,
  };
}

export function recordAchievementTelemetry(
  store: AchievementsStore,
  delta: Partial<AchievementTelemetryStats>
): AchievementsStore {
  const s = store.stats;
  return {
    ...store,
    stats: {
      sonarPings: s.sonarPings + Math.max(0, Math.floor(delta.sonarPings ?? 0)),
      beaconsDecrypted: s.beaconsDecrypted + Math.max(0, Math.floor(delta.beaconsDecrypted ?? 0)),
      salvageItemsRecovered:
        s.salvageItemsRecovered + Math.max(0, Math.floor(delta.salvageItemsRecovered ?? 0)),
      emergencyPurges: s.emergencyPurges + Math.max(0, Math.floor(delta.emergencyPurges ?? 0)),
      maxDepthMeters: Math.max(s.maxDepthMeters, Math.floor(delta.maxDepthMeters ?? 0)),
      dailyDiveClears: s.dailyDiveClears + Math.max(0, Math.floor(delta.dailyDiveClears ?? 0)),
    },
  };
}

export function loadAchievementsFromStorage(): AchievementsStore {
  if (typeof window === 'undefined') return createInitialAchievementsStore();
  try {
    const raw = window.localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return createInitialAchievementsStore();
    return sanitizeAchievementsStore(JSON.parse(raw) as Partial<AchievementsStore>);
  } catch {
    return createInitialAchievementsStore();
  }
}

export function saveAchievementsToStorage(store: AchievementsStore): AchievementsStore {
  const clean = sanitizeAchievementsStore(store);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage quota errors in sandboxed iframes
    }
  }
  return clean;
}

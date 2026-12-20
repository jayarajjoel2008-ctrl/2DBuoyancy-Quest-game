import { createSeededRng, getDailyDiveSeedForDate } from './dailyDive.js';
import { LEVELS } from './levels.js';

const DAILY_MISSIONS_STORAGE_KEY = 'buoyancy_quest_daily_missions_v1';

const HARD_CAMPAIGN_LEVELS = LEVELS.filter((lvl) => lvl.difficulty === 'hard');

const MASTERY_CONTRACTS = [
    {
        id: 'hard-ironclad',
        title: 'Ironclad Abyssal Hull',
        description: 'Clear any Hard dive (L4–10 or Daily) with at least 3 Hull remaining.',
        difficultyTag: 'HARD MASTERY',
        rewardCredits: 175,
        target: 1,
        unitLabel: 'clear',
        matches: (run) => run.hull >= 3,
    },
    {
        id: 'hard-salvage-sweep',
        title: 'Deep Salvage Sweep',
        description: 'Collect all salvage buoys on any Hard dive (L4–10 or Daily).',
        difficultyTag: 'HARD MASTERY',
        rewardCredits: 165,
        target: 1,
        unitLabel: 'sweep',
        matches: (run) => run.totalBuoys <= 0 || run.buoysCollected >= run.totalBuoys,
    },
    {
        id: 'hard-no-purge',
        title: 'Pure Ballast Discipline',
        description: 'Clear any Hard dive (L4–10 or Daily) without jettisoning cargo.',
        difficultyTag: 'HARD MASTERY',
        rewardCredits: 150,
        target: 1,
        unitLabel: 'clean clear',
        matches: (run) => (run.cargoCreditsJettisoned ?? 0) === 0,
    },
    {
        id: 'hard-speed-run',
        title: 'Rapid Trench Extraction',
        description: 'Complete any Hard dive (L4–10 or Daily) in 55.0s or faster.',
        difficultyTag: 'HARD MASTERY',
        rewardCredits: 190,
        target: 1,
        unitLabel: 'fast clear',
        matches: (run) => run.elapsed <= 55.0,
    },
];

function rngInt(rng, min, max) {
    return Math.floor(min + rng() * (max - min + 0.9999));
}

export function getDailyMissionDateKey(referenceDate = new Date()) {
    const y = referenceDate.getFullYear();
    const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
    const d = String(referenceDate.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/**
 * Generates today's deterministic 3-mission high-difficulty bonus board.
 * Every mission focuses on Hard campaign dives (Levels 4-10) or Daily Deep Dives.
 */
export function getDailyMissionBoard(referenceDate = new Date()) {
    const dateKey = getDailyMissionDateKey(referenceDate);
    const dailySeed = getDailyDiveSeedForDate(referenceDate);
    const rng = createSeededRng(`BUOYANCY-DAILY-MISSIONS-V1::${dateKey}`);

    // 1. Targeted Hard Campaign Stage Contract (Levels 4-10)
    const featuredStage =
        HARD_CAMPAIGN_LEVELS[rngInt(rng, 0, HARD_CAMPAIGN_LEVELS.length - 1)] ?? HARD_CAMPAIGN_LEVELS[0];
    const stageReward = featuredStage.levelNumber >= 8 ? 220 : 180;
    const stageBasePayout = 180 + featuredStage.levelNumber * 35;

    const contractMission = {
        id: `contract-l${featuredStage.levelNumber}`,
        slot: 'contract',
        title: `Clear L${featuredStage.levelNumber} · ${featuredStage.shortName}`,
        description: `Dock on ${featuredStage.name} under strict air cap (${featuredStage.maxAir} Air).`,
        difficultyTag: `HARD · L${featuredStage.levelNumber}`,
        rewardCredits: stageReward,
        bonusNote: `Stage base: ${stageBasePayout} CR`,
        target: 1,
        unitLabel: 'clear',
        actionKind: 'stage',
        targetLevelIndex: featuredStage.index,
        targetLevelNumber: featuredStage.levelNumber,
        matches: (run) => !run.isDailyDive && run.levelNumber === featuredStage.levelNumber,
    };

    // 2. High-Difficulty Mastery Contract (any Hard campaign stage or Daily Deep Dive)
    const masteryTemplate =
        MASTERY_CONTRACTS[rngInt(rng, 0, MASTERY_CONTRACTS.length - 1)] ?? MASTERY_CONTRACTS[0];

    const masteryMission = {
        id: masteryTemplate.id,
        slot: 'mastery',
        title: masteryTemplate.title,
        description: masteryTemplate.description,
        difficultyTag: masteryTemplate.difficultyTag,
        rewardCredits: masteryTemplate.rewardCredits,
        bonusNote: 'Any Hard dive (L4–10 or Daily)',
        target: masteryTemplate.target,
        unitLabel: masteryTemplate.unitLabel,
        actionKind: 'hard-any',
        targetLevelIndex: null,
        targetLevelNumber: null,
        matches: masteryTemplate.matches,
    };

    // 3. Daily Trench / Hard-Water Endurance Contract
    const useDailyTrench = rng() < 0.65;
    const enduranceMission = useDailyTrench
        ? {
              id: 'daily-trench-clear',
              slot: 'endurance',
              title: 'Daily Trench Clearance',
              description: `Conquer today's Daily Deep Dive (${dailySeed}) under Hard mutator rules.`,
              difficultyTag: 'HARD · DAILY',
              rewardCredits: 220,
              bonusNote: 'Procedural Hard seed + leaderboard',
              target: 1,
              unitLabel: 'daily clear',
              actionKind: 'daily',
              targetLevelIndex: null,
              targetLevelNumber: null,
              matches: (run) => Boolean(run.isDailyDive),
          }
        : {
              id: 'hard-double-dive',
              slot: 'endurance',
              title: 'Hard-Water Double',
              description: 'Complete 2 Hard-difficulty dives (L4–10 or Daily Deep Dive) today.',
              difficultyTag: 'HARD ×2',
              rewardCredits: 250,
              bonusNote: 'Stacks with stage salvage payouts',
              target: 2,
              unitLabel: 'hard clears',
              actionKind: 'hard-any',
              targetLevelIndex: null,
              targetLevelNumber: null,
              matches: () => true,
          };

    return {
        dateKey,
        dailySeed,
        missions: [contractMission, masteryMission, enduranceMission],
    };
}

export function createInitialDailyMissionsStore(referenceDate = new Date()) {
    return {
        dateKey: getDailyMissionDateKey(referenceDate),
        progressByMissionId: {},
        claimedMissionIds: [],
    };
}

export function sanitizeDailyMissionsStore(raw, referenceDate = new Date()) {
    const expectedDateKey = getDailyMissionDateKey(referenceDate);
    if (!raw || typeof raw !== 'object' || raw.dateKey !== expectedDateKey) {
        return createInitialDailyMissionsStore(referenceDate);
    }

    const board = getDailyMissionBoard(referenceDate);
    const validIds = new Set(board.missions.map((m) => m.id));
    const progressByMissionId = {};

    if (raw.progressByMissionId && typeof raw.progressByMissionId === 'object') {
        for (const [id, value] of Object.entries(raw.progressByMissionId)) {
            if (!validIds.has(id)) continue;
            const mission = board.missions.find((m) => m.id === id);
            if (!mission) continue;
            const num = typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
            progressByMissionId[id] = Math.min(mission.target, num);
        }
    }

    const claimedMissionIds = Array.isArray(raw.claimedMissionIds)
        ? Array.from(
              new Set(
                  raw.claimedMissionIds.filter(
                      (id) => typeof id === 'string' && validIds.has(id) && (progressByMissionId[id] ?? 0) >= (board.missions.find((m) => m.id === id)?.target ?? 1)
                  )
              )
          )
        : [];

    return {
        dateKey: expectedDateKey,
        progressByMissionId,
        claimedMissionIds,
    };
}

/**
 * Evaluates today's mission progress and reward totals from the current store.
 */
export function evaluateDailyMissions(store, referenceDate = new Date()) {
    const cleanStore = sanitizeDailyMissionsStore(store, referenceDate);
    const board = getDailyMissionBoard(referenceDate);
    const claimedSet = new Set(cleanStore.claimedMissionIds);

    let completedCount = 0;
    let claimedCount = 0;
    let claimableCount = 0;
    let claimableCredits = 0;
    let totalAvailableCredits = 0;
    let earnedCredits = 0;

    const missions = board.missions.map((def) => {
        const rawProgress = cleanStore.progressByMissionId[def.id] ?? 0;
        const current = Math.min(def.target, Math.max(0, rawProgress));
        const isCompleted = current >= def.target;
        const isClaimed = isCompleted && claimedSet.has(def.id);
        const isClaimable = isCompleted && !isClaimed;

        totalAvailableCredits += def.rewardCredits;
        if (isCompleted) {
            completedCount += 1;
        }
        if (isClaimed) {
            claimedCount += 1;
            earnedCredits += def.rewardCredits;
        }
        if (isClaimable) {
            claimableCount += 1;
            claimableCredits += def.rewardCredits;
        }

        return {
            id: def.id,
            slot: def.slot,
            title: def.title,
            description: def.description,
            difficultyTag: def.difficultyTag,
            rewardCredits: def.rewardCredits,
            bonusNote: def.bonusNote,
            target: def.target,
            current,
            progressRatio: def.target > 0 ? Math.min(1, current / def.target) : 1,
            unitLabel: def.unitLabel,
            actionKind: def.actionKind,
            targetLevelIndex: def.targetLevelIndex,
            targetLevelNumber: def.targetLevelNumber,
            isCompleted,
            isClaimed,
            isClaimable,
        };
    });

    return {
        dateKey: board.dateKey,
        dailySeed: board.dailySeed,
        missions,
        completedCount,
        totalCount: missions.length,
        claimedCount,
        claimableCount,
        claimableCredits,
        totalAvailableCredits,
        earnedCredits,
    };
}

/**
 * Records a completed dive victory into today's Daily Mission Log.
 * Only high-difficulty dives (official Hard campaign stages L4-L10 or Daily Deep Dive)
 * advance Daily Mission objectives.
 */
export function recordDailyMissionVictory(store, run, referenceDate = new Date()) {
    const cleanStore = sanitizeDailyMissionsStore(store, referenceDate);
    if (!run || run.difficulty !== 'hard') {
        return { nextStore: cleanStore, newlyCompletedIds: [] };
    }
    if (run.isCustomLevel && !run.isDailyDive) {
        return { nextStore: cleanStore, newlyCompletedIds: [] };
    }

    const board = getDailyMissionBoard(referenceDate);
    const nextProgress = { ...cleanStore.progressByMissionId };
    const newlyCompletedIds = [];

    for (const mission of board.missions) {
        const prev = nextProgress[mission.id] ?? 0;
        if (prev >= mission.target) continue;
        if (!mission.matches(run)) continue;
        const updated = Math.min(mission.target, prev + 1);
        nextProgress[mission.id] = updated;
        if (updated >= mission.target) {
            newlyCompletedIds.push(mission.id);
        }
    }

    return {
        nextStore: {
            ...cleanStore,
            progressByMissionId: nextProgress,
        },
        newlyCompletedIds,
    };
}

export function claimDailyMissionReward(store, missionId, referenceDate = new Date()) {
    const cleanStore = sanitizeDailyMissionsStore(store, referenceDate);
    const summary = evaluateDailyMissions(cleanStore, referenceDate);
    const target = summary.missions.find((m) => m.id === missionId);
    if (!target || !target.isClaimable) {
        return { nextStore: cleanStore, creditsAwarded: 0, claimed: false };
    }

    return {
        nextStore: {
            ...cleanStore,
            claimedMissionIds: [...cleanStore.claimedMissionIds, missionId],
        },
        creditsAwarded: target.rewardCredits,
        claimed: true,
    };
}

export function claimAllDailyMissionRewards(store, referenceDate = new Date()) {
    const cleanStore = sanitizeDailyMissionsStore(store, referenceDate);
    const summary = evaluateDailyMissions(cleanStore, referenceDate);
    const claimable = summary.missions.filter((m) => m.isClaimable);
    if (claimable.length === 0) {
        return { nextStore: cleanStore, creditsAwarded: 0, claimedIds: [] };
    }

    const claimedIds = claimable.map((m) => m.id);
    const creditsAwarded = claimable.reduce((sum, m) => sum + m.rewardCredits, 0);

    return {
        nextStore: {
            ...cleanStore,
            claimedMissionIds: Array.from(new Set([...cleanStore.claimedMissionIds, ...claimedIds])),
        },
        creditsAwarded,
        claimedIds,
    };
}

export function loadDailyMissionsFromStorage(referenceDate = new Date()) {
    if (typeof window === 'undefined') {
        return createInitialDailyMissionsStore(referenceDate);
    }
    try {
        const raw = window.localStorage.getItem(DAILY_MISSIONS_STORAGE_KEY);
        if (!raw) return createInitialDailyMissionsStore(referenceDate);
        return sanitizeDailyMissionsStore(JSON.parse(raw), referenceDate);
    }
    catch {
        return createInitialDailyMissionsStore(referenceDate);
    }
}

export function saveDailyMissionsToStorage(store, referenceDate = new Date()) {
    const clean = sanitizeDailyMissionsStore(store, referenceDate);
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(DAILY_MISSIONS_STORAGE_KEY, JSON.stringify(clean));
        }
        catch {
            // Ignore storage quota errors
        }
    }
    return clean;
}

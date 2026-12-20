import { getDailyMissionDateKey } from './dailyMissions.js';

const DAILY_STREAK_STORAGE_KEY = 'buoyancy_quest_daily_streak_v1';

export const PILOT_BADGE_SKINS = [
    {
        id: 'skin-standard',
        name: 'Standard Naval Foil',
        rarity: 'Standard',
        description: 'Default issue bathymetric alloy matching your equipped badge tier.',
        streakDaysRequired: 0,
        accentHex: '#94B8CC',
    },
    {
        id: 'skin-chronometer',
        name: 'Chronometer Gilded',
        rarity: 'Rare',
        description: 'Antique brass & deep cobalt foil awarded for a 2-day consecutive dive streak.',
        streakDaysRequired: 2,
        accentHex: '#FFD166',
    },
    {
        id: 'skin-biolum',
        name: 'Bioluminescent Reef',
        rarity: 'Rare',
        description: 'Phosphor teal & abyssal mint radiance awarded for a 3-day consecutive streak.',
        streakDaysRequired: 3,
        accentHex: '#2EE6A6',
    },
    {
        id: 'skin-crimson',
        name: 'Crimson Trench',
        rarity: 'Epic',
        description: 'Thermal magma crimson & gilded trim awarded for a 5-day consecutive streak.',
        streakDaysRequired: 5,
        accentHex: '#FF5C8A',
    },
    {
        id: 'skin-prismatic',
        name: 'Prismatic Hadal',
        rarity: 'Mythic',
        description: 'Iridescent diamond-refraction finish awarded for a 7-day consecutive streak.',
        streakDaysRequired: 7,
        accentHex: '#67E8F9',
    },
];

export const DAILY_STREAK_MILESTONES = [
    {
        id: 'streak-day-2',
        daysRequired: 2,
        title: 'Twin-Tide Watch',
        description: 'Log in and clear at least 1 Daily Mission on 2 consecutive days.',
        rewardCredits: 120,
        unlocksSkinId: 'skin-chronometer',
    },
    {
        id: 'streak-day-3',
        daysRequired: 3,
        title: 'Abyssal Vanguard',
        description: 'Log in and clear at least 1 Daily Mission on 3 consecutive days.',
        rewardCredits: 220,
        unlocksSkinId: 'skin-biolum',
    },
    {
        id: 'streak-day-5',
        daysRequired: 5,
        title: 'Pressure-Core Ace',
        description: 'Log in and clear at least 1 Daily Mission on 5 consecutive days.',
        rewardCredits: 380,
        unlocksSkinId: 'skin-crimson',
    },
    {
        id: 'streak-day-7',
        daysRequired: 7,
        title: 'Hadal Sovereign',
        description: 'Log in and clear at least 1 Daily Mission on 7 consecutive days.',
        rewardCredits: 600,
        unlocksSkinId: 'skin-prismatic',
    },
];

function parseDateKey(dateKey) {
    if (typeof dateKey !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
    if (!match) return null;
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
    return { y, m, d };
}

/**
 * Returns signed calendar day difference (later - earlier) using UTC date midpoints
 * so daylight saving transitions never skew consecutive-day checks.
 */
export function diffDateKeysInDays(earlierKey, laterKey) {
    const a = parseDateKey(earlierKey);
    const b = parseDateKey(laterKey);
    if (!a || !b) return null;
    const utcA = Date.UTC(a.y, a.m - 1, a.d);
    const utcB = Date.UTC(b.y, b.m - 1, b.d);
    return Math.round((utcB - utcA) / 86400000);
}

export function getPilotBadgeSkinById(skinId) {
    return PILOT_BADGE_SKINS.find((s) => s.id === skinId) ?? PILOT_BADGE_SKINS[0];
}

export function computeDailyLoginBonusCredits(loginStreak) {
    const safeStreak = Math.max(1, Math.floor(loginStreak || 1));
    return 50 + Math.min(safeStreak - 1, 6) * 25;
}

export function createInitialDailyStreakStore() {
    return {
        loginStreak: 0,
        bestLoginStreak: 0,
        lastLoginDateKey: null,
        missionClearStreak: 0,
        bestMissionStreak: 0,
        lastMissionClearDateKey: null,
        lastLoginBonusClaimedDateKey: null,
        claimedMilestoneIds: [],
        unlockedSkinIds: ['skin-standard'],
        equippedSkinId: 'skin-standard',
    };
}

export function sanitizeDailyStreakStore(raw) {
    const base = createInitialDailyStreakStore();
    if (!raw || typeof raw !== 'object') return base;

    const validMilestoneIds = new Set(DAILY_STREAK_MILESTONES.map((m) => m.id));
    const validSkinIds = new Set(PILOT_BADGE_SKINS.map((s) => s.id));
    const nonNegInt = (v) =>
        typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

    const lastLoginDateKey = parseDateKey(raw.lastLoginDateKey) ? raw.lastLoginDateKey : null;
    const lastMissionClearDateKey = parseDateKey(raw.lastMissionClearDateKey)
        ? raw.lastMissionClearDateKey
        : null;
    const lastLoginBonusClaimedDateKey = parseDateKey(raw.lastLoginBonusClaimedDateKey)
        ? raw.lastLoginBonusClaimedDateKey
        : null;

    const claimedMilestoneIds = Array.isArray(raw.claimedMilestoneIds)
        ? Array.from(
              new Set(
                  raw.claimedMilestoneIds.filter(
                      (id) => typeof id === 'string' && validMilestoneIds.has(id)
                  )
              )
          )
        : [];

    const unlockedSkinIds = Array.from(
        new Set([
            'skin-standard',
            ...(Array.isArray(raw.unlockedSkinIds)
                ? raw.unlockedSkinIds.filter(
                      (id) => typeof id === 'string' && validSkinIds.has(id)
                  )
                : []),
        ])
    );

    const unlockedSet = new Set(unlockedSkinIds);
    const equippedSkinId =
        typeof raw.equippedSkinId === 'string' && unlockedSet.has(raw.equippedSkinId)
            ? raw.equippedSkinId
            : 'skin-standard';

    const loginStreak = nonNegInt(raw.loginStreak);
    const missionClearStreak = nonNegInt(raw.missionClearStreak);

    return {
        loginStreak,
        bestLoginStreak: Math.max(loginStreak, nonNegInt(raw.bestLoginStreak)),
        lastLoginDateKey,
        missionClearStreak,
        bestMissionStreak: Math.max(missionClearStreak, nonNegInt(raw.bestMissionStreak)),
        lastMissionClearDateKey,
        lastLoginBonusClaimedDateKey,
        claimedMilestoneIds,
        unlockedSkinIds,
        equippedSkinId,
    };
}

function getEffectiveStreakDays(streakCount, lastDateKey, todayKey) {
    if (!lastDateKey || streakCount <= 0) return 0;
    const diff = diffDateKeysInDays(lastDateKey, todayKey);
    if (diff === 0 || diff === 1) return streakCount;
    return 0;
}

function syncUnlockedSkinsForStreak(store, combinedStreak) {
    const unlockedSet = new Set(store.unlockedSkinIds);
    const newlyUnlockedSkinIds = [];
    for (const ms of DAILY_STREAK_MILESTONES) {
        if (combinedStreak >= ms.daysRequired && !unlockedSet.has(ms.unlocksSkinId)) {
            unlockedSet.add(ms.unlocksSkinId);
            newlyUnlockedSkinIds.push(ms.unlocksSkinId);
        }
    }
    return {
        unlockedSkinIds: Array.from(unlockedSet),
        newlyUnlockedSkinIds,
    };
}

/**
 * Records today's login check-in, advancing the consecutive login streak
 * if the previous login was yesterday (or starting at 1 if broken/new).
 */
export function recordDailyLogin(store, referenceDate = new Date()) {
    const clean = sanitizeDailyStreakStore(store);
    const todayKey = getDailyMissionDateKey(referenceDate);

    if (clean.lastLoginDateKey === todayKey) {
        return { nextStore: clean, isNewLoginDay: false };
    }

    const dayDiff = clean.lastLoginDateKey
        ? diffDateKeysInDays(clean.lastLoginDateKey, todayKey)
        : null;

    const nextLoginStreak = dayDiff === 1 ? clean.loginStreak + 1 : 1;
    const effectiveMissionStreak = getEffectiveStreakDays(
        clean.missionClearStreak,
        clean.lastMissionClearDateKey,
        todayKey
    );

    const nextStore = {
        ...clean,
        loginStreak: nextLoginStreak,
        bestLoginStreak: Math.max(clean.bestLoginStreak, nextLoginStreak),
        lastLoginDateKey: todayKey,
        missionClearStreak: effectiveMissionStreak,
    };

    return { nextStore, isNewLoginDay: true };
}

/**
 * Records a completed Daily Mission on today's date, advancing the consecutive
 * mission-clear streak and permanently unlocking any reached rare pilot badge skins.
 */
export function recordDailyStreakMissionClear(store, referenceDate = new Date()) {
    // Ensure today's login is recorded first
    const { nextStore: loggedInStore } = recordDailyLogin(store, referenceDate);
    const todayKey = getDailyMissionDateKey(referenceDate);

    let nextMissionStreak = loggedInStore.missionClearStreak;
    let isNewMissionDay = false;

    if (loggedInStore.lastMissionClearDateKey !== todayKey) {
        const diff = loggedInStore.lastMissionClearDateKey
            ? diffDateKeysInDays(loggedInStore.lastMissionClearDateKey, todayKey)
            : null;
        nextMissionStreak = diff === 1 ? loggedInStore.missionClearStreak + 1 : 1;
        isNewMissionDay = true;
    }

    const combinedStreak = Math.min(loggedInStore.loginStreak, nextMissionStreak);
    const skinSync = syncUnlockedSkinsForStreak(loggedInStore, combinedStreak);

    return {
        nextStore: {
            ...loggedInStore,
            missionClearStreak: nextMissionStreak,
            bestMissionStreak: Math.max(loggedInStore.bestMissionStreak, nextMissionStreak),
            lastMissionClearDateKey: todayKey,
            unlockedSkinIds: skinSync.unlockedSkinIds,
        },
        isNewMissionDay,
        newlyUnlockedSkinIds: skinSync.newlyUnlockedSkinIds,
    };
}

export function evaluateDailyStreak(store, referenceDate = new Date()) {
    const clean = sanitizeDailyStreakStore(store);
    const todayKey = getDailyMissionDateKey(referenceDate);

    const effectiveLoginStreak = getEffectiveStreakDays(
        clean.loginStreak,
        clean.lastLoginDateKey,
        todayKey
    );
    const effectiveMissionStreak = getEffectiveStreakDays(
        clean.missionClearStreak,
        clean.lastMissionClearDateKey,
        todayKey
    );
    const combinedStreak = Math.min(effectiveLoginStreak, effectiveMissionStreak);
    const clearedMissionToday = clean.lastMissionClearDateKey === todayKey;
    const loggedInToday = clean.lastLoginDateKey === todayKey;

    const dailyLoginBonusCredits = computeDailyLoginBonusCredits(
        Math.max(1, effectiveLoginStreak)
    );
    const isDailyLoginBonusClaimed = clean.lastLoginBonusClaimedDateKey === todayKey;
    const isDailyLoginBonusClaimable = loggedInToday && !isDailyLoginBonusClaimed;

    const claimedSet = new Set(clean.claimedMilestoneIds);
    const unlockedSkinSet = new Set(clean.unlockedSkinIds);

    let claimableMilestoneCredits = 0;
    let claimableMilestoneCount = 0;

    const milestones = DAILY_STREAK_MILESTONES.map((def) => {
        const skin = getPilotBadgeSkinById(def.unlocksSkinId);
        const isUnlocked =
            combinedStreak >= def.daysRequired || unlockedSkinSet.has(def.unlocksSkinId);
        const isClaimed = claimedSet.has(def.id);
        const isClaimable = isUnlocked && !isClaimed;
        if (isClaimable) {
            claimableMilestoneCredits += def.rewardCredits;
            claimableMilestoneCount += 1;
        }
        return {
            ...def,
            skin,
            isUnlocked,
            isClaimed,
            isClaimable,
            loginProgress: Math.min(def.daysRequired, effectiveLoginStreak),
            missionProgress: Math.min(def.daysRequired, effectiveMissionStreak),
        };
    });

    const nextMilestone = milestones.find((m) => !m.isUnlocked) ?? null;
    const totalClaimableCredits =
        (isDailyLoginBonusClaimable ? dailyLoginBonusCredits : 0) + claimableMilestoneCredits;

    const skins = PILOT_BADGE_SKINS.map((skin) => ({
        ...skin,
        isUnlocked: unlockedSkinSet.has(skin.id),
        isEquipped: clean.equippedSkinId === skin.id,
    }));

    return {
        todayKey,
        loginStreak: effectiveLoginStreak,
        bestLoginStreak: clean.bestLoginStreak,
        missionClearStreak: effectiveMissionStreak,
        bestMissionStreak: clean.bestMissionStreak,
        combinedStreak,
        loggedInToday,
        clearedMissionToday,
        dailyLoginBonusCredits,
        isDailyLoginBonusClaimed,
        isDailyLoginBonusClaimable,
        milestones,
        nextMilestone,
        claimableMilestoneCount,
        claimableMilestoneCredits,
        totalClaimableCredits,
        skins,
        unlockedSkinIds: clean.unlockedSkinIds,
        equippedSkin: getPilotBadgeSkinById(clean.equippedSkinId),
    };
}

export function claimDailyLoginBonus(store, referenceDate = new Date()) {
    const summary = evaluateDailyStreak(store, referenceDate);
    if (!summary.isDailyLoginBonusClaimable) {
        return { nextStore: sanitizeDailyStreakStore(store), creditsAwarded: 0, claimed: false };
    }
    const clean = sanitizeDailyStreakStore(store);
    return {
        nextStore: {
            ...clean,
            lastLoginBonusClaimedDateKey: summary.todayKey,
        },
        creditsAwarded: summary.dailyLoginBonusCredits,
        claimed: true,
    };
}

export function claimDailyStreakMilestone(store, milestoneId, referenceDate = new Date()) {
    const clean = sanitizeDailyStreakStore(store);
    const summary = evaluateDailyStreak(clean, referenceDate);
    const target = summary.milestones.find((m) => m.id === milestoneId);
    if (!target || !target.isClaimable) {
        return { nextStore: clean, creditsAwarded: 0, unlockedSkinId: null, claimed: false };
    }

    const unlockedSkinIds = Array.from(
        new Set([...clean.unlockedSkinIds, target.unlocksSkinId])
    );

    return {
        nextStore: {
            ...clean,
            claimedMilestoneIds: [...clean.claimedMilestoneIds, milestoneId],
            unlockedSkinIds,
        },
        creditsAwarded: target.rewardCredits,
        unlockedSkinId: target.unlocksSkinId,
        claimed: true,
    };
}

export function claimAllDailyStreakRewards(store, referenceDate = new Date()) {
    let working = sanitizeDailyStreakStore(store);
    let totalCredits = 0;
    const claimedMilestoneIds = [];
    const unlockedSkinIds = [];

    const loginRes = claimDailyLoginBonus(working, referenceDate);
    if (loginRes.claimed) {
        working = loginRes.nextStore;
        totalCredits += loginRes.creditsAwarded;
    }

    const summary = evaluateDailyStreak(working, referenceDate);
    for (const ms of summary.milestones) {
        if (!ms.isClaimable) continue;
        const res = claimDailyStreakMilestone(working, ms.id, referenceDate);
        if (res.claimed) {
            working = res.nextStore;
            totalCredits += res.creditsAwarded;
            claimedMilestoneIds.push(ms.id);
            if (res.unlockedSkinId) unlockedSkinIds.push(res.unlockedSkinId);
        }
    }

    return {
        nextStore: working,
        creditsAwarded: totalCredits,
        claimedLoginBonus: loginRes.claimed,
        claimedMilestoneIds,
        unlockedSkinIds,
    };
}

export function equipPilotBadgeSkin(store, skinId) {
    const clean = sanitizeDailyStreakStore(store);
    if (!clean.unlockedSkinIds.includes(skinId)) {
        return { nextStore: clean, equipped: false };
    }
    return {
        nextStore: {
            ...clean,
            equippedSkinId: skinId,
        },
        equipped: true,
    };
}

export function loadDailyStreakFromStorage() {
    if (typeof window === 'undefined') {
        return createInitialDailyStreakStore();
    }
    try {
        const raw = window.localStorage.getItem(DAILY_STREAK_STORAGE_KEY);
        if (!raw) return createInitialDailyStreakStore();
        return sanitizeDailyStreakStore(JSON.parse(raw));
    }
    catch {
        return createInitialDailyStreakStore();
    }
}

export function saveDailyStreakToStorage(store) {
    const clean = sanitizeDailyStreakStore(store);
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(DAILY_STREAK_STORAGE_KEY, JSON.stringify(clean));
        }
        catch {
            // Ignore storage quota errors
        }
    }
    return clean;
}

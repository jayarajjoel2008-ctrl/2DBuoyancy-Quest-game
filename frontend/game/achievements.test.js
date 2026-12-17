import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS, PILOT_BADGES, claimAchievementReward, claimAllAchievementRewards, createInitialAchievementsStore, equipPilotBadge, evaluateAchievements, recordAchievementTelemetry, sanitizeAchievementsStore, } from './achievements.js';
import { DEFAULT_UPGRADES } from './upgrades.js';
function makeContext(overrides) {
    return {
        records: {},
        upgrades: { ...DEFAULT_UPGRADES },
        codexDiscoveredCount: 6,
        dailyLeaderboardStore: {},
        ...overrides,
    };
}
test('Initial achievements evaluation pre-unlocks commissioning and codex starter milestones with claimable rewards', () => {
    const store = createInitialAchievementsStore();
    const summary = evaluateAchievements(store, makeContext());
    assert.equal(summary.totalCount, ACHIEVEMENTS.length);
    assert.equal(summary.unlockedCount, 2, 'Commissioning + Marine Archivist (6 starter codex entries) unlock immediately');
    assert.equal(summary.unclaimedCount, 2);
    assert.equal(summary.unclaimedCredits, 175, '75 CR + 100 CR should be claimable initially');
    assert.ok(summary.unlockedBadgeIds.includes('badge-cadet'));
    assert.ok(summary.unlockedBadgeIds.includes('badge-scholar'));
    assert.equal(summary.equippedBadge.id, 'badge-cadet');
});
test('claimAchievementReward and claimAllAchievementRewards award credits once and prevent double claiming', () => {
    const ctx = makeContext();
    const initial = createInitialAchievementsStore();
    const firstClaim = claimAchievementReward(initial, 'ach-commissioning', ctx);
    assert.equal(firstClaim.claimed, true);
    assert.equal(firstClaim.creditsAwarded, 75);
    const duplicate = claimAchievementReward(firstClaim.nextStore, 'ach-commissioning', ctx);
    assert.equal(duplicate.claimed, false);
    assert.equal(duplicate.creditsAwarded, 0);
    // Locked achievement cannot be claimed
    const lockedAttempt = claimAchievementReward(firstClaim.nextStore, 'ach-abyssal-legend', ctx);
    assert.equal(lockedAttempt.claimed, false);
    assert.equal(lockedAttempt.creditsAwarded, 0);
    // Claim remaining claimable reward via claimAll
    const bulk = claimAllAchievementRewards(firstClaim.nextStore, ctx);
    assert.deepEqual(bulk.claimedIds, ['ach-codex-scholar']);
    assert.equal(bulk.creditsAwarded, 100);
    const afterAll = evaluateAchievements(bulk.nextStore, ctx);
    assert.equal(afterAll.unclaimedCount, 0);
    assert.equal(afterAll.unclaimedCredits, 0);
});
test('Telemetry increments, campaign clears, and upgrades unlock trophies and pilot badges accurately', () => {
    let store = createInitialAchievementsStore();
    store = recordAchievementTelemetry(store, {
        sonarPings: 6,
        beaconsDecrypted: 2,
        salvageItemsRecovered: 9,
        emergencyPurges: 1,
        maxDepthMeters: 48,
        dailyDiveClears: 1,
    });
    const ctx = makeContext({
        records: {
            1: { bestScore: 1400, bestTime: 25, clears: 1 },
            2: { bestScore: 1500, bestTime: 30, clears: 1 },
            3: { bestScore: 1600, bestTime: 35, clears: 1 },
            4: { bestScore: 1700, bestTime: 40, clears: 1 },
            5: { bestScore: 1800, bestTime: 45, clears: 1 },
        },
        upgrades: { hullPlating: 1, pressureShield: 1, airCapacity: 1 },
    });
    const summary = evaluateAchievements(store, ctx);
    assert.equal(summary.unlockedCount, 11, 'All achievements except 10-stage Sovereign should unlock');
    assert.ok(summary.unlockedBadgeIds.includes('badge-cipher'));
    assert.ok(summary.unlockedBadgeIds.includes('badge-valve-ace'));
    assert.ok(summary.unlockedBadgeIds.includes('badge-commander'));
    assert.ok(summary.unlockedBadgeIds.includes('badge-seed-runner'));
    assert.ok(!summary.unlockedBadgeIds.includes('badge-sovereign'));
});
test('equipPilotBadge only allows equipping unlocked badges and falls back cleanly on invalid storage', () => {
    const ctx = makeContext();
    const store = createInitialAchievementsStore();
    const lockedEquip = equipPilotBadge(store, 'badge-sovereign', ctx);
    assert.equal(lockedEquip.equipped, false);
    assert.equal(lockedEquip.nextStore.equippedBadgeId, 'badge-cadet');
    const validEquip = equipPilotBadge(store, 'badge-scholar', ctx);
    assert.equal(validEquip.equipped, true);
    assert.equal(validEquip.nextStore.equippedBadgeId, 'badge-scholar');
    const sanitized = sanitizeAchievementsStore({
        claimedAchievementIds: ['ach-commissioning', 'not-real'],
        equippedBadgeId: 'bogus-badge',
        stats: {
            sonarPings: -5,
            beaconsDecrypted: 3.9,
            salvageItemsRecovered: 2,
            emergencyPurges: 1,
            maxDepthMeters: 33.4,
            dailyDiveClears: 0,
        },
    });
    assert.deepEqual(sanitized.claimedAchievementIds, ['ach-commissioning']);
    assert.equal(sanitized.equippedBadgeId, PILOT_BADGES[0].id);
    assert.equal(sanitized.stats.sonarPings, 0);
    assert.equal(sanitized.stats.beaconsDecrypted, 3);
    assert.equal(sanitized.stats.maxDepthMeters, 33);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
    claimAllDailyStreakRewards,
    claimDailyLoginBonus,
    claimDailyStreakMilestone,
    createInitialDailyStreakStore,
    diffDateKeysInDays,
    equipPilotBadgeSkin,
    evaluateDailyStreak,
    PILOT_BADGE_SKINS,
    recordDailyLogin,
    recordDailyStreakMissionClear,
    sanitizeDailyStreakStore,
} from './dailyStreak.js';

test('diffDateKeysInDays computes exact calendar day differences across month boundaries', () => {
    assert.equal(diffDateKeysInDays('2026-12-20', '2026-12-20'), 0);
    assert.equal(diffDateKeysInDays('2026-12-20', '2026-12-21'), 1);
    assert.equal(diffDateKeysInDays('2026-12-31', '2027-01-01'), 1);
    assert.equal(diffDateKeysInDays('2026-12-18', '2026-12-21'), 3);
});

test('Consecutive daily logins and mission clears advance streak, award credits, and unlock rare pilot badge skins', () => {
    const day1 = new Date(2026, 11, 20);
    const day2 = new Date(2026, 11, 21);
    const day3 = new Date(2026, 11, 22);

    let store = createInitialDailyStreakStore();

    // Day 1 login + mission clear
    store = recordDailyLogin(store, day1).nextStore;
    assert.equal(store.loginStreak, 1);
    const evalDay1 = evaluateDailyStreak(store, day1);
    assert.equal(evalDay1.isDailyLoginBonusClaimable, true);
    assert.equal(evalDay1.dailyLoginBonusCredits, 50);

    // Claim Day 1 login bonus once
    const claim1 = claimDailyLoginBonus(store, day1);
    assert.equal(claim1.claimed, true);
    assert.equal(claim1.creditsAwarded, 50);
    store = claim1.nextStore;
    assert.equal(claimDailyLoginBonus(store, day1).claimed, false);

    store = recordDailyStreakMissionClear(store, day1).nextStore;
    assert.equal(store.missionClearStreak, 1);

    // Day 2 consecutive login + mission clear -> unlocks Day 2 milestone & skin-chronometer
    store = recordDailyLogin(store, day2).nextStore;
    assert.equal(store.loginStreak, 2);
    assert.equal(evaluateDailyStreak(store, day2).dailyLoginBonusCredits, 75);

    const missionDay2 = recordDailyStreakMissionClear(store, day2);
    store = missionDay2.nextStore;
    assert.equal(store.missionClearStreak, 2);
    assert.ok(missionDay2.newlyUnlockedSkinIds.includes('skin-chronometer'));

    const evalDay2 = evaluateDailyStreak(store, day2);
    const day2Ms = evalDay2.milestones.find((m) => m.id === 'streak-day-2');
    assert.ok(day2Ms && day2Ms.isUnlocked && day2Ms.isClaimable);

    // Claim all Day 2 rewards (75 CR login + 120 CR milestone = 195 CR)
    const bulkDay2 = claimAllDailyStreakRewards(store, day2);
    assert.equal(bulkDay2.creditsAwarded, 195);
    assert.deepEqual(bulkDay2.claimedMilestoneIds, ['streak-day-2']);
    store = bulkDay2.nextStore;

    // Day 3 consecutive login + mission clear -> unlocks Day 3 milestone & skin-biolum
    store = recordDailyLogin(store, day3).nextStore;
    store = recordDailyStreakMissionClear(store, day3).nextStore;
    assert.equal(store.loginStreak, 3);
    assert.equal(store.missionClearStreak, 3);
    assert.ok(store.unlockedSkinIds.includes('skin-biolum'));

    const ms3Claim = claimDailyStreakMilestone(store, 'streak-day-3', day3);
    assert.equal(ms3Claim.claimed, true);
    assert.equal(ms3Claim.creditsAwarded, 220);
    store = ms3Claim.nextStore;

    // Equip unlocked rare pilot badge skin and reject locked mythic skin
    const equipOk = equipPilotBadgeSkin(store, 'skin-biolum');
    assert.equal(equipOk.equipped, true);
    assert.equal(equipOk.nextStore.equippedSkinId, 'skin-biolum');

    const equipLocked = equipPilotBadgeSkin(equipOk.nextStore, 'skin-prismatic');
    assert.equal(equipLocked.equipped, false);
    assert.equal(equipLocked.nextStore.equippedSkinId, 'skin-biolum');
});

test('Missing a day resets active streak while preserving permanently unlocked skins and best records', () => {
    const day1 = new Date(2026, 11, 20);
    const day2 = new Date(2026, 11, 21);
    const day4 = new Date(2026, 11, 23); // skipped day 3

    let store = createInitialDailyStreakStore();
    store = recordDailyLogin(store, day1).nextStore;
    store = recordDailyStreakMissionClear(store, day1).nextStore;
    store = recordDailyLogin(store, day2).nextStore;
    store = recordDailyStreakMissionClear(store, day2).nextStore;
    assert.ok(store.unlockedSkinIds.includes('skin-chronometer'));

    // Skip Day 3, log in on Day 4 -> streak resets to 1, best preserved, skin kept!
    store = recordDailyLogin(store, day4).nextStore;
    assert.equal(store.loginStreak, 1);
    assert.equal(store.bestLoginStreak, 2);
    assert.equal(store.missionClearStreak, 0);
    assert.equal(store.bestMissionStreak, 2);
    assert.ok(store.unlockedSkinIds.includes('skin-chronometer'));

    const sanitized = sanitizeDailyStreakStore({
        loginStreak: -3,
        unlockedSkinIds: ['bogus', 'skin-chronometer'],
        equippedSkinId: 'bogus',
        claimedMilestoneIds: ['streak-day-2', 'fake'],
    });
    assert.equal(sanitized.loginStreak, 0);
    assert.equal(sanitized.equippedSkinId, PILOT_BADGE_SKINS[0].id);
    assert.ok(sanitized.unlockedSkinIds.includes('skin-standard'));
    assert.ok(sanitized.unlockedSkinIds.includes('skin-chronometer'));
    assert.deepEqual(sanitized.claimedMilestoneIds, ['streak-day-2']);
});

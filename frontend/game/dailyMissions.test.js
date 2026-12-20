import test from 'node:test';
import assert from 'node:assert/strict';
import {
    claimAllDailyMissionRewards,
    claimDailyMissionReward,
    createInitialDailyMissionsStore,
    evaluateDailyMissions,
    getDailyMissionBoard,
    getDailyMissionDateKey,
    recordDailyMissionVictory,
    sanitizeDailyMissionsStore,
} from './dailyMissions.js';

test('getDailyMissionBoard generates deterministic 3-mission high-difficulty board per date', () => {
    const dateA = new Date(2026, 11, 20);
    const dateB = new Date(2026, 11, 21);

    const boardA1 = getDailyMissionBoard(dateA);
    const boardA2 = getDailyMissionBoard(dateA);
    const boardB = getDailyMissionBoard(dateB);

    assert.equal(getDailyMissionDateKey(dateA), '2026-12-20');
    assert.equal(boardA1.dailySeed, 'DD-2026-12-20');
    assert.equal(boardA1.missions.length, 3);
    assert.deepEqual(
        boardA1.missions.map((m) => m.id),
        boardA2.missions.map((m) => m.id)
    );

    // Featured stage contract must always target a Hard campaign stage (Levels 4-10)
    const contract = boardA1.missions.find((m) => m.slot === 'contract');
    assert.ok(contract);
    assert.ok(contract.targetLevelNumber >= 4 && contract.targetLevelNumber <= 10);
    assert.ok(contract.rewardCredits >= 180);

    // All missions must offer positive credit rewards and hard difficulty tags
    for (const mission of [...boardA1.missions, ...boardB.missions]) {
        assert.ok(mission.rewardCredits > 0);
        assert.ok(mission.difficultyTag.includes('HARD'));
        assert.ok(mission.target >= 1);
    }
});

test('Only official high-difficulty dives advance daily mission progress and rewards claim once', () => {
    const refDate = new Date(2026, 11, 20);
    const board = getDailyMissionBoard(refDate);
    const contract = board.missions.find((m) => m.slot === 'contract');
    assert.ok(contract);

    let store = createInitialDailyMissionsStore(refDate);

    // Moderate dive must NOT advance any Hard daily mission
    const modRes = recordDailyMissionVictory(
        store,
        {
            difficulty: 'moderate',
            levelNumber: 1,
            isCustomLevel: false,
            isDailyDive: false,
            elapsed: 25,
            hull: 3,
            maxHull: 3,
            buoysCollected: 2,
            totalBuoys: 2,
            cargoCreditsJettisoned: 0,
        },
        refDate
    );
    store = modRes.nextStore;
    assert.equal(modRes.newlyCompletedIds.length, 0);
    assert.equal(evaluateDailyMissions(store, refDate).completedCount, 0);

    // Custom sandbox hard dive (non-Daily) must NOT advance Daily Missions
    const sandboxRes = recordDailyMissionVictory(
        store,
        {
            difficulty: 'hard',
            levelNumber: 0,
            isCustomLevel: true,
            isDailyDive: false,
            elapsed: 20,
            hull: 3,
            maxHull: 3,
            buoysCollected: 3,
            totalBuoys: 3,
            cargoCreditsJettisoned: 0,
        },
        refDate
    );
    store = sandboxRes.nextStore;
    assert.equal(sandboxRes.newlyCompletedIds.length, 0);

    // Completing the featured Hard stage with ideal stats completes contract + mastery
    const hardRes = recordDailyMissionVictory(
        store,
        {
            difficulty: 'hard',
            levelNumber: contract.targetLevelNumber,
            isCustomLevel: false,
            isDailyDive: false,
            elapsed: 38.2,
            hull: 3,
            maxHull: 3,
            buoysCollected: 3,
            totalBuoys: 3,
            cargoCreditsJettisoned: 0,
        },
        refDate
    );
    store = hardRes.nextStore;
    assert.ok(hardRes.newlyCompletedIds.includes(contract.id));

    const summaryBeforeClaim = evaluateDailyMissions(store, refDate);
    assert.ok(summaryBeforeClaim.claimableCount >= 2);
    assert.ok(summaryBeforeClaim.claimableCredits >= contract.rewardCredits);

    // Claim individual contract reward once
    const singleClaim = claimDailyMissionReward(store, contract.id, refDate);
    assert.equal(singleClaim.claimed, true);
    assert.equal(singleClaim.creditsAwarded, contract.rewardCredits);
    store = singleClaim.nextStore;

    // Duplicate claim must fail
    const dupClaim = claimDailyMissionReward(store, contract.id, refDate);
    assert.equal(dupClaim.claimed, false);
    assert.equal(dupClaim.creditsAwarded, 0);

    // Claim remaining completed rewards via claimAllDailyMissionRewards
    const remainingBefore = evaluateDailyMissions(store, refDate).claimableCredits;
    const bulkClaim = claimAllDailyMissionRewards(store, refDate);
    assert.equal(bulkClaim.creditsAwarded, remainingBefore);
    store = bulkClaim.nextStore;

    const afterBulk = evaluateDailyMissions(store, refDate);
    assert.equal(afterBulk.claimableCount, 0);
    assert.equal(afterBulk.claimableCredits, 0);
});

test('Daily mission store resets cleanly when calendar date rolls over and rejects invalid data', () => {
    const day1 = new Date(2026, 11, 20);
    const day2 = new Date(2026, 11, 21);
    const board1 = getDailyMissionBoard(day1);
    const contract1 = board1.missions[0];

    let store = createInitialDailyMissionsStore(day1);
    store = recordDailyMissionVictory(
        store,
        {
            difficulty: 'hard',
            levelNumber: contract1.targetLevelNumber,
            isCustomLevel: false,
            isDailyDive: false,
            elapsed: 40,
            hull: 3,
            maxHull: 3,
            buoysCollected: 3,
            totalBuoys: 3,
            cargoCreditsJettisoned: 0,
        },
        day1
    ).nextStore;

    assert.ok(evaluateDailyMissions(store, day1).completedCount >= 1);

    // Rolling over to next day discards stale day1 progress
    const rolled = sanitizeDailyMissionsStore(store, day2);
    assert.equal(rolled.dateKey, '2026-12-21');
    assert.deepEqual(rolled.progressByMissionId, {});
    assert.deepEqual(rolled.claimedMissionIds, []);
    assert.equal(evaluateDailyMissions(rolled, day2).completedCount, 0);
});

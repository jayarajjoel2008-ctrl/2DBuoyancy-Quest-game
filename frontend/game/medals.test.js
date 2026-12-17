import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceExpeditionStage, createExpeditionRun, createStarterExpedition, getCombinedStageLibrary, recordExpeditionStageClear, } from './expedition.js';
import { clampParAir, clampParTime, evaluateParMedal, mergeExpeditionMedalRecord, } from './medals.js';
import { createWorldFromConfig, stepWorld } from './physics.js';
import { compileSandboxBlueprint, createBlankTemplate } from './sandbox.js';
test('evaluateParMedal awards Gold, Silver, and Bronze based on par time and par air targets', () => {
    const targets = { parTime: 40, parAir: 50 };
    const gold = evaluateParMedal(38.4, 46, targets);
    assert.equal(gold.medal, 'gold');
    assert.equal(gold.metParTime, true);
    assert.equal(gold.metParAir, true);
    const silverTimeOnly = evaluateParMedal(39.0, 80, targets);
    assert.equal(silverTimeOnly.medal, 'silver');
    assert.equal(silverTimeOnly.metParTime, true);
    assert.equal(silverTimeOnly.metParAir, false);
    const silverAirOnly = evaluateParMedal(75.0, 48, targets);
    assert.equal(silverAirOnly.medal, 'silver');
    assert.equal(silverAirOnly.metParTime, false);
    assert.equal(silverAirOnly.metParAir, true);
    const silverNearBoth = evaluateParMedal(48.0, 60, targets);
    assert.equal(silverNearBoth.medal, 'silver');
    assert.equal(silverNearBoth.metParTime, false);
    assert.equal(silverNearBoth.metParAir, false);
    const bronze = evaluateParMedal(65.0, 82, targets);
    assert.equal(bronze.medal, 'bronze');
    assert.equal(bronze.metParTime, false);
    assert.equal(bronze.metParAir, false);
});
test('clampParTime and clampParAir enforce valid author target bounds', () => {
    assert.equal(clampParTime(120, 90), 90);
    assert.equal(clampParTime(2, 90), 5);
    assert.equal(clampParAir(200, 110), 110);
    assert.equal(clampParAir(1, 110), 5);
});
test('mergeExpeditionMedalRecord upgrades medals without downgrading best records', () => {
    const r1 = mergeExpeditionMedalRecord({}, {
        expeditionId: 'exp-1',
        medal: 'silver',
        totalTime: 92.4,
        totalAirUsed: 112,
        totalScore: 2400,
    });
    assert.equal(r1.isNewBestMedal, true);
    assert.equal(r1.record.bestMedal, 'silver');
    assert.equal(r1.record.clears, 1);
    const r2 = mergeExpeditionMedalRecord(r1.nextRecords, {
        expeditionId: 'exp-1',
        medal: 'gold',
        totalTime: 78.2,
        totalAirUsed: 88,
        totalScore: 3100,
    });
    assert.equal(r2.isNewBestMedal, true);
    assert.equal(r2.record.bestMedal, 'gold');
    assert.equal(r2.record.bestTime, 78.2);
    assert.equal(r2.record.lowestAirUsed, 88);
    assert.equal(r2.record.clears, 2);
    // Subsequent slower bronze run must NOT downgrade Gold medal or best time/air
    const r3 = mergeExpeditionMedalRecord(r2.nextRecords, {
        expeditionId: 'exp-1',
        medal: 'bronze',
        totalTime: 130.5,
        totalAirUsed: 145,
        totalScore: 1800,
    });
    assert.equal(r3.isNewBestMedal, false);
    assert.equal(r3.record.bestMedal, 'gold');
    assert.equal(r3.record.bestTime, 78.2);
    assert.equal(r3.record.lowestAirUsed, 88);
    assert.equal(r3.record.bestScore, 3100);
    assert.equal(r3.record.clears, 3);
});
test('physics simulation tracks true airConsumed even when surface air regeneration occurs', () => {
    const bp = createBlankTemplate();
    bp.strictAirCap = false;
    bp.coreSpawn = { x: 200, y: 140, initialDensity: 1.0 }; // near surface for regen
    const cfg = compileSandboxBlueprint(bp);
    const world = createWorldFromConfig(cfg, -1);
    for (let i = 0; i < 60; i++) {
        stepWorld(world, {
            inflate: true,
            flood: false,
            trimLeft: false,
            trimRight: true,
            neutralize: false,
            switchPodPressed: false,
            selectSlot: 0,
        }, 1 / 60, false);
    }
    assert.ok(world.airConsumed > 5, 'airConsumed should accumulate actual air expended');
});
test('multi-stage expedition sums author par targets and awards stage + overall expedition medals', () => {
    const starter = createStarterExpedition();
    const library = getCombinedStageLibrary([]);
    const run0 = createExpeditionRun(starter, library);
    assert.ok(run0);
    // Brine Lock (42s, 55 air) + Dual-Basin (48s, 52 air)
    assert.equal(run0.totalParTime, 90);
    assert.equal(run0.totalParAir, 107);
    const c1 = recordExpeditionStageClear(run0, {
        score: 1600,
        clearTime: 38.0,
        airConsumed: 49,
        hullRemaining: 3,
        airRemaining: 61,
    });
    assert.equal(c1.stageMedal, 'gold');
    assert.equal(c1.nextRun.stageResults[0].metParTime, true);
    assert.equal(c1.nextRun.stageResults[0].metParAir, true);
    const run2 = advanceExpeditionStage(c1.nextRun);
    const c2 = recordExpeditionStageClear(run2, {
        score: 1900,
        clearTime: 44.5,
        airConsumed: 50,
        hullRemaining: 3,
        airRemaining: 45,
    });
    assert.equal(c2.stageMedal, 'gold');
    assert.equal(c2.nextRun.completed, true);
    assert.equal(c2.nextRun.cumulativeTime, 82.5);
    assert.equal(c2.nextRun.cumulativeAirConsumed, 99);
    assert.equal(c2.nextRun.overallMedal, 'gold');
    assert.equal(c2.nextRun.metTotalParTime, true);
    assert.equal(c2.nextRun.metTotalParAir, true);
});

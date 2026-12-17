import assert from 'node:assert/strict';
import test from 'node:test';
import { addStageToExpedition, advanceExpeditionStage, createExpeditionRun, createNewExpedition, createStarterExpedition, getCombinedStageLibrary, recordExpeditionStageClear, removeStageFromExpedition, reorderExpeditionStage, resolveExpeditionStages, toExpeditionHudSummary, } from './expedition.js';
import { createWorldFromConfig } from './physics.js';
import { createBrineLockTemplate, createDualBasinTemplate } from './sandbox.js';
test('starter expedition resolves 2 valid built-in stages and compiles playable physics worlds', () => {
    const starter = createStarterExpedition();
    const library = getCombinedStageLibrary([]);
    const resolved = resolveExpeditionStages(starter, library);
    assert.equal(resolved.length, 2);
    assert.ok(resolved[0].blueprint);
    assert.ok(resolved[1].blueprint);
    const run = createExpeditionRun(starter, library);
    assert.ok(run, 'Starter expedition should compile into a runnable expedition');
    assert.equal(run.stages.length, 2);
    assert.match(run.stages[0].name, /^Stage 1\/2/);
    assert.match(run.stages[1].name, /^Stage 2\/2/);
    for (const stage of run.stages) {
        const world = createWorldFromConfig(stage, 0);
        assert.ok(world.capsules.length >= 1);
        assert.ok((world.level.waterZones?.length ?? 0) >= 1);
    }
});
test('immutable stage editing helpers add, reorder, remove, and enforce bounds', () => {
    const exp0 = createNewExpedition(['tpl-brine-lock']);
    const exp1 = addStageToExpedition(exp0, 'tpl-dual-basin');
    assert.deepEqual(exp0.stageIds, ['tpl-brine-lock']);
    assert.deepEqual(exp1.stageIds, ['tpl-brine-lock', 'tpl-dual-basin']);
    const expReordered = reorderExpeditionStage(exp1, 1, 0);
    assert.deepEqual(expReordered.stageIds, ['tpl-dual-basin', 'tpl-brine-lock']);
    // Out-of-bounds reorder is a safe no-op
    const expNoop = reorderExpeditionStage(expReordered, 0, -1);
    assert.deepEqual(expNoop.stageIds, ['tpl-dual-basin', 'tpl-brine-lock']);
    const expRemoved = removeStageFromExpedition(expReordered, 0);
    assert.deepEqual(expRemoved.stageIds, ['tpl-brine-lock']);
    // 12-stage cap enforced
    let capped = createNewExpedition([]);
    for (let i = 0; i < 15; i++) {
        capped = addStageToExpedition(capped, 'tpl-brine-lock');
    }
    assert.equal(capped.stageIds.length, 12);
});
test('multi-stage expedition run accumulates score/time, handles replay without duplication, and completes cleanly', () => {
    const customA = { ...createBrineLockTemplate(), id: 'custom-a', name: 'Harbor Gate' };
    const customB = { ...createDualBasinTemplate(), id: 'custom-b', name: 'Trench Lock' };
    const library = getCombinedStageLibrary([customA, customB]);
    const exp = {
        ...createNewExpedition(['custom-a', 'custom-b']),
        name: 'Deep Salvage Relay',
    };
    const run0 = createExpeditionRun(exp, library);
    assert.ok(run0);
    assert.equal(toExpeditionHudSummary(run0)?.currentStageNumber, 1);
    assert.equal(toExpeditionHudSummary(run0)?.hasNextStage, true);
    assert.equal(toExpeditionHudSummary(run0)?.nextStageName, 'Trench Lock');
    // Clear Stage 1
    const clear1 = recordExpeditionStageClear(run0, {
        score: 1200,
        clearTime: 18.4,
        hullRemaining: 3,
        airRemaining: 62,
    });
    assert.equal(clear1.hasNextStage, true);
    assert.equal(clear1.nextRun.completed, false);
    assert.equal(clear1.nextRun.cumulativeScore, 1200);
    assert.equal(clear1.nextRun.cumulativeTime, 18.4);
    // Replaying Stage 1 replaces Stage 1 result instead of duplicating
    const replay1 = recordExpeditionStageClear(clear1.nextRun, {
        score: 1450,
        clearTime: 15.2,
        hullRemaining: 3,
        airRemaining: 74,
    });
    assert.equal(replay1.nextRun.stageResults.length, 1);
    assert.equal(replay1.nextRun.cumulativeScore, 1450);
    // Advance to Stage 2 and clear it
    const runStage2 = advanceExpeditionStage(replay1.nextRun);
    assert.equal(runStage2.currentStageIndex, 1);
    const summaryStage2 = toExpeditionHudSummary(runStage2);
    assert.equal(summaryStage2?.currentStageNumber, 2);
    assert.equal(summaryStage2?.hasNextStage, false);
    assert.equal(summaryStage2?.nextStageName, null);
    const clear2 = recordExpeditionStageClear(runStage2, {
        score: 1800,
        clearTime: 24.8,
        hullRemaining: 2,
        airRemaining: 40,
    });
    assert.equal(clear2.hasNextStage, false);
    assert.equal(clear2.nextRun.completed, true);
    assert.equal(clear2.nextRun.stageResults.length, 2);
    assert.equal(clear2.nextRun.cumulativeScore, 3250);
    assert.equal(clear2.nextRun.cumulativeTime, 40);
});
test('missing blueprint IDs are flagged by resolver and safely skipped when compiling a run', () => {
    const library = getCombinedStageLibrary([]);
    const exp = createNewExpedition(['deleted-bp-id', 'tpl-brine-lock']);
    const resolved = resolveExpeditionStages(exp, library);
    assert.equal(resolved[0].blueprint, null);
    assert.ok(resolved[1].blueprint);
    const run = createExpeditionRun(exp, library);
    assert.ok(run);
    assert.equal(run.stages.length, 1);
    assert.match(run.stages[0].name, /^Stage 1\/1/);
    const emptyExp = createNewExpedition(['missing-only']);
    assert.equal(createExpeditionRun(emptyExp, library), null);
});

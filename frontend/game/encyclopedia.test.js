import test from 'node:test';
import assert from 'node:assert/strict';
import { CODEX_ENTRIES, createInitialCodexState, filterCodexEntries, generateProceduralLore, getCodexStats, sanitizeCodexState, syncCodexWithRecords, unlockCodexByTrigger, } from './encyclopedia.js';
test('CODEX_ENTRIES covers deep-sea fauna, hydrothermal vents, and salvaged artifacts with balanced starter discoveries', () => {
    const initial = createInitialCodexState();
    const stats = getCodexStats(CODEX_ENTRIES, initial.discoveredIds);
    assert.equal(stats.total, 15, 'Encyclopedia should catalog 15 total marine specimens');
    assert.equal(stats.byCategory.fauna.total, 5);
    assert.equal(stats.byCategory.vents.total, 5);
    assert.equal(stats.byCategory.artifacts.total, 5);
    assert.equal(stats.discovered, 6, 'Initial vessel reconnaissance should pre-catalog 6 starter entries');
    assert.equal(stats.byCategory.fauna.discovered, 2);
    assert.equal(stats.byCategory.vents.discovered, 2);
    assert.equal(stats.byCategory.artifacts.discovered, 2);
});
test('generateProceduralLore is deterministic for a given specimen and variant, and varies cleanly across variants', () => {
    const angler = CODEX_ENTRIES[0];
    const logA1 = generateProceduralLore(angler, 0);
    const logA2 = generateProceduralLore(angler, 0);
    const logB = generateProceduralLore(angler, 1);
    const logC = generateProceduralLore(angler, 2);
    assert.deepEqual(logA1, logA2, 'Same specimen + variant index must yield identical procedural lore');
    assert.notEqual(logA1.logId, logB.logId, 'Different variant indices must produce distinct archival log IDs');
    assert.notEqual(logA1.fieldObservation, logB.fieldObservation, 'Variant field logs should rotate and recombine morphological observations');
    assert.ok(logA1.sampledDepthM >= angler.minDepthM && logA1.sampledDepthM <= angler.maxDepthM, 'Sampled depth must stay within specimen depth band');
    assert.ok(logC.sampledPressureAtm > 10, 'Deep-sea hydrostatic pressure should scale realistically with depth');
    assert.ok(logA1.expeditionExcerpt.includes('"'), 'Expedition excerpt should format as a quoted vessel field note');
});
test('unlockCodexByTrigger and syncCodexWithRecords unlock deep entries without duplicating IDs', () => {
    const initial = createInitialCodexState();
    const afterSonar = unlockCodexByTrigger(initial, 'sonar_scan', 'Active Sonar');
    assert.deepEqual(afterSonar.newlyUnlockedIds, ['vent-sulfur-fumarole']);
    assert.ok(afterSonar.nextState.discoveredIds.includes('vent-sulfur-fumarole'));
    // Re-triggering same milestone is idempotent
    const repeat = unlockCodexByTrigger(afterSonar.nextState, 'sonar_scan', 'Active Sonar');
    assert.equal(repeat.newlyUnlockedIds.length, 0);
    const afterVent = unlockCodexByTrigger(afterSonar.nextState, 'vent_encounter', 'Hydrothermal Plume');
    assert.ok(afterVent.newlyUnlockedIds.includes('fauna-rift-tubeworms'));
    const synced = syncCodexWithRecords(afterVent.nextState, {
        1: { bestScore: 1200, bestTime: 28, clears: 1 },
        2: { bestScore: 1400, bestTime: 31, clears: 1 },
        3: { bestScore: 1500, bestTime: 35, clears: 1 },
        4: { bestScore: 1800, bestTime: 40, clears: 1 },
        5: { bestScore: 1900, bestTime: 44, clears: 1 },
    });
    assert.ok(synced.discoveredIds.includes('vent-pillow-basalt'), '3 clears should unlock pillow-basalt fracture');
    assert.ok(synced.discoveredIds.includes('vent-methane-seep'), '5 clears should unlock clathrate methane seep');
    assert.ok(!synced.discoveredIds.includes('artifact-ballast-blackbox'), '8-clear artifact should remain locked at 5 clears');
});
test('filterCodexEntries filters accurately by category, search term, and discovered-only toggle', () => {
    const initial = createInitialCodexState();
    const ventsOnly = filterCodexEntries(CODEX_ENTRIES, initial.discoveredIds, 'vents', '', false);
    assert.equal(ventsOnly.length, 5);
    assert.ok(ventsOnly.every((e) => e.category === 'vents'));
    const discoveredVents = filterCodexEntries(CODEX_ENTRIES, initial.discoveredIds, 'vents', '', true);
    assert.equal(discoveredVents.length, 2);
    const searchAngler = filterCodexEntries(CODEX_ENTRIES, initial.discoveredIds, 'all', 'angler', false);
    assert.equal(searchAngler.length, 1);
    assert.equal(searchAngler[0].id, 'fauna-lantern-angler');
    // Uncharted entry names should not leak via search before discovery
    const searchLocked = filterCodexEntries(CODEX_ENTRIES, initial.discoveredIds, 'all', 'nautilus', false);
    assert.equal(searchLocked.length, 0, 'Uncharted specimen common names remain redacted until discovered');
});
test('sanitizeCodexState strips unknown IDs while preserving valid starter and unlocked specimens', () => {
    const clean = sanitizeCodexState({
        discoveredIds: ['invalid-id', 'artifact-acoustic-relay'],
        variantIndices: { 'fauna-lantern-angler': 3.8, 'fake-id': 2 },
    });
    assert.ok(clean.discoveredIds.includes('fauna-lantern-angler'), 'Starter specimens are always preserved');
    assert.ok(clean.discoveredIds.includes('artifact-acoustic-relay'), 'Valid unlocked IDs are retained');
    assert.ok(!clean.discoveredIds.includes('invalid-id'), 'Unknown IDs are stripped');
    assert.equal(clean.variantIndices['fauna-lantern-angler'], 3);
    assert.equal(clean.variantIndices['fake-id'], undefined);
});

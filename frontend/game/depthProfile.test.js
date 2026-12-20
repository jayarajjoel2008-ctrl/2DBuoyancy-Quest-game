import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildDepthProfileSnapshot,
    computeMaxLevelAtm,
    computePressureTierBands,
} from './depthProfile.js';
import { createWorld } from './physics.js';
import { computeDepthPressureState } from './pressureFx.js';

test('computePressureTierBands dynamically maps pressure zones by level depth and water density', () => {
    // Shallow Level 1 (45m max, fresh water): maxAtm ~ 5.5 ATM -> twilight reached, abyssal not reached
    const l1Bands = computePressureTierBands({ levelNumber: 1, waterDensity: 1.0 });
    const l1Surface = l1Bands.find((b) => b.id === 'surface');
    const l1Twilight = l1Bands.find((b) => b.id === 'twilight');
    const l1Abyssal = l1Bands.find((b) => b.id === 'abyssal');
    assert.ok(l1Surface && l1Surface.visible);
    assert.ok(l1Twilight && l1Twilight.visible);
    assert.ok(l1Abyssal && !l1Abyssal.visible, 'Level 1 should not reach >= 9.0 ATM abyssal tier');

    // Deep Level 10 (279m max): all 4 pressure tiers including Abyssal are visible
    const l10Bands = computePressureTierBands({ levelNumber: 10, waterDensity: 1.0 });
    const l10Abyssal = l10Bands.find((b) => b.id === 'abyssal');
    assert.ok(l10Abyssal && l10Abyssal.visible);
    assert.ok(l10Abyssal.startRatio > 0.25 && l10Abyssal.endRatio === 1);

    // Higher brine water density compresses tier thresholds shallower
    const brineMax = computeMaxLevelAtm(5, 1.16);
    const freshMax = computeMaxLevelAtm(5, 1.0);
    assert.ok(brineMax > freshMax);
});

test('buildDepthProfileSnapshot extracts normalized capsule, dock, pressure tiers, and live trench hazards', () => {
    const world = createWorld(9); // Level 10 Abyssal Maelstrom
    const cap = world.capsules[0];
    const pressure = computeDepthPressureState({
        capsuleY: cap.y,
        waterSurfaceY: world.level.waterSurfaceY,
        levelNumber: world.level.levelNumber,
        localWaterDensity: world.level.waterDensity,
    });

    const profile = buildDepthProfileSnapshot(world, pressure);
    assert.ok(profile.maxAtm >= 20);
    assert.equal(profile.tiers.length, 4);
    assert.ok(profile.capsuleXRatio >= 0 && profile.capsuleXRatio <= 1);
    assert.ok(profile.capsuleDepthRatio >= 0 && profile.capsuleDepthRatio <= 1);
    assert.ok(profile.dockXRatio > profile.capsuleXRatio);
    assert.ok(profile.mines.length === world.mines.length);
    assert.ok(profile.vents.length === world.vents.length);
    assert.ok(profile.siltZones.length >= 1);

    for (const m of profile.mines) {
        assert.ok(m.xRatio >= 0 && m.xRatio <= 1);
        assert.ok(m.depthRatio >= 0 && m.depthRatio <= 1);
    }
    for (const v of profile.vents) {
        assert.ok(v.topDepthRatio <= v.bottomDepthRatio);
    }
});

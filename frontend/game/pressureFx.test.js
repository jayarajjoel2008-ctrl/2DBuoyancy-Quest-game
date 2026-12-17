import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyPressureZone, computeDepthPressureState, computeImpactChromaticPulse, MAX_HULL_SHOCKWAVES, spawnHullStressShockwave, stepHullStressShockwaves, } from './pressureFx.js';
test('computeDepthPressureState yields 1.0 ATM and zero distortion at water surface', () => {
    const surface = computeDepthPressureState({
        capsuleY: 100,
        waterSurfaceY: 120,
        worldHeight: 720,
        levelNumber: 1,
        localWaterDensity: 1.0,
        userFxScale: 0.85,
    });
    assert.equal(surface.depthRatio, 0);
    assert.equal(surface.depthMeters, 0);
    assert.equal(surface.pressureAtm, 1);
    assert.equal(surface.pressureZone, 'surface');
    assert.equal(surface.distortionStrength, 0);
    assert.equal(surface.chromaticOffsetPx, 0);
    assert.equal(surface.barrelWarpPx, 0);
    assert.equal(surface.creakIntervalSec, Number.POSITIVE_INFINITY);
    assert.equal(surface.creakBaseGain, 0);
});
test('depth descent monotonically escalates atmospheric pressure, screen distortion, chromatic aberration, and hull creak filter compression', () => {
    const shallow = computeDepthPressureState({
        capsuleY: 220,
        waterSurfaceY: 120,
        worldHeight: 720,
        levelNumber: 5,
        userFxScale: 1.0,
    });
    const mid = computeDepthPressureState({
        capsuleY: 440,
        waterSurfaceY: 120,
        worldHeight: 720,
        levelNumber: 5,
        userFxScale: 1.0,
    });
    const abyss = computeDepthPressureState({
        capsuleY: 700,
        waterSurfaceY: 120,
        worldHeight: 720,
        levelNumber: 5,
        inLowVisibility: true,
        userFxScale: 1.0,
    });
    assert.ok(mid.pressureAtm > shallow.pressureAtm);
    assert.ok(abyss.pressureAtm > mid.pressureAtm);
    assert.equal(classifyPressureZone(abyss.pressureAtm), 'abyssal');
    assert.ok(mid.barrelWarpPx > shallow.barrelWarpPx);
    assert.ok(abyss.barrelWarpPx > mid.barrelWarpPx);
    assert.ok(mid.chromaticOffsetPx > shallow.chromaticOffsetPx);
    assert.ok(abyss.chromaticOffsetPx > mid.chromaticOffsetPx);
    // Audio filters compress darker and more resonant with higher pressure
    assert.ok(abyss.pressureMuffleHz < mid.pressureMuffleHz);
    assert.ok(mid.pressureMuffleHz < shallow.pressureMuffleHz);
    assert.ok(abyss.creakFilterHz < shallow.creakFilterHz);
    assert.ok(abyss.creakFilterQ > shallow.creakFilterQ);
    assert.ok(abyss.creakPitchHz < shallow.creakPitchHz);
    assert.ok(abyss.creakIntervalSec < mid.creakIntervalSec);
    assert.ok(abyss.creakBaseGain > shallow.creakBaseGain);
});
test('brine density increases pressure, reinforced hull plating dampens creak stress, and userFxScale=0 disables visual distortion', () => {
    const normal = computeDepthPressureState({
        capsuleY: 600,
        waterSurfaceY: 120,
        worldHeight: 720,
        levelNumber: 4,
        localWaterDensity: 1.0,
        hullPlatingTier: 0,
        hullRatio: 1.0,
        userFxScale: 0.9,
    });
    const brine = computeDepthPressureState({
        capsuleY: 600,
        waterSurfaceY: 120,
        worldHeight: 720,
        levelNumber: 4,
        localWaterDensity: 1.24,
        hullPlatingTier: 0,
        hullRatio: 1.0,
        userFxScale: 0.9,
    });
    const reinforced = computeDepthPressureState({
        capsuleY: 600,
        waterSurfaceY: 120,
        worldHeight: 720,
        levelNumber: 4,
        localWaterDensity: 1.0,
        hullPlatingTier: 3,
        hullRatio: 1.0,
        userFxScale: 0.9,
    });
    const damaged = computeDepthPressureState({
        capsuleY: 600,
        waterSurfaceY: 120,
        worldHeight: 720,
        levelNumber: 4,
        localWaterDensity: 1.0,
        hullPlatingTier: 0,
        hullRatio: 0.33,
        userFxScale: 0.9,
    });
    const visualOff = computeDepthPressureState({
        capsuleY: 600,
        waterSurfaceY: 120,
        worldHeight: 720,
        levelNumber: 4,
        userFxScale: 0,
    });
    assert.ok(brine.pressureAtm > normal.pressureAtm, 'Dense brine should increase hydrostatic ATM');
    assert.ok(reinforced.hullCreakStress < normal.hullCreakStress, 'Reinforced hull plating should reduce creak stress');
    assert.ok(damaged.hullCreakStress > normal.hullCreakStress, 'Damaged hull should amplify structural creak stress');
    assert.equal(visualOff.barrelWarpPx, 0);
    assert.equal(visualOff.chromaticOffsetPx, 0);
    assert.equal(visualOff.chromaticAlpha, 0);
    assert.ok(visualOff.creakBaseGain > 0, 'Disabling visual distortion must not disable depth audio filter math');
});
test('spawnHullStressShockwave and stepHullStressShockwaves expand, decay, prune, and enforce cap', () => {
    const waves = [];
    const sw = spawnHullStressShockwave(waves, {
        kind: 'hull_damage',
        x: 400,
        y: 350,
        intensity: 1.0,
    });
    assert.equal(waves.length, 1);
    assert.equal(sw.radius, sw.startRadius);
    stepHullStressShockwaves(waves, 0.12);
    assert.ok(sw.radius > sw.startRadius && sw.radius < sw.maxRadius);
    assert.ok(sw.alpha > 0 && sw.alpha < 1);
    for (let i = 0; i < 20; i++) {
        stepHullStressShockwaves(waves, 0.05);
    }
    assert.equal(waves.length, 0, 'Expired hull shockwaves must be pruned');
    for (let i = 0; i < MAX_HULL_SHOCKWAVES + 5; i++) {
        spawnHullStressShockwave(waves, {
            kind: 'pressure_impact',
            x: 200 + i * 10,
            y: 300,
            intensity: 0.7,
        });
    }
    assert.equal(waves.length, MAX_HULL_SHOCKWAVES);
});
test('computeImpactChromaticPulse escalates chromatic offset during hull impacts and honors userFxScale=0', () => {
    const pressure = computeDepthPressureState({
        capsuleY: 540,
        waterSurfaceY: 120,
        worldHeight: 720,
        levelNumber: 6,
        userFxScale: 1.0,
        impactChromaticPulse: 0.95,
        damageVignette: 0.85,
    });
    const waves = [];
    spawnHullStressShockwave(waves, { kind: 'hull_damage', x: 500, y: 400, intensity: 1.0 });
    const pulse = computeImpactChromaticPulse(pressure, waves, 1.0, 0.04);
    assert.ok(pulse.offsetPx > 7, `Expected strong chromatic aberration burst, got ${pulse.offsetPx}`);
    assert.ok(pulse.alpha > 0.4);
    const disabled = computeImpactChromaticPulse(pressure, waves, 0, 0.04);
    assert.equal(disabled.offsetPx, 0);
    assert.equal(disabled.alpha, 0);
});
test('stepWorld spawns hull stress shockwaves and chromatic pulses on mine, shield, and high-pressure wall impacts', async () => {
    const { createWorld, stepWorld } = await import('./physics.js');
    const idleInput = {
        inflate: false,
        flood: false,
        trimLeft: false,
        trimRight: false,
        neutralize: false,
        switchPodPressed: false,
        selectSlot: 0,
    };
    // 1. Hull damage from mine impact
    const world = createWorld(0);
    const cap = world.capsules[0];
    const mine = world.mines[0];
    assert.ok(mine);
    cap.x = mine.x;
    cap.y = mine.y;
    stepWorld(world, idleInput, 1 / 60);
    assert.ok(world.impactChromaticPulse > 0.7, 'Mine hull damage should trigger chromatic pulse');
    assert.ok(world.hullShockwaves.some((w) => w.kind === 'hull_damage'), 'Mine hull damage should spawn hull_damage shockwave');
    // 2. Shield-absorbed impact
    const shieldedWorld = createWorld(0, { hullPlating: 0, pressureShield: 1, airCapacity: 0 });
    const sCap = shieldedWorld.capsules[0];
    const sMine = shieldedWorld.mines[0];
    sCap.x = sMine.x;
    sCap.y = sMine.y;
    stepWorld(shieldedWorld, idleInput, 1 / 60);
    assert.ok(shieldedWorld.impactChromaticPulse > 0.5, 'Shield hit should trigger chromatic pulse');
    assert.ok(shieldedWorld.hullShockwaves.some((w) => w.kind === 'shield_impact'), 'Shield hit should spawn shield_impact shockwave');
    // 3. High-speed wall collision under pressure
    const wallWorld = createWorld(0);
    const wCap = wallWorld.capsules[0];
    const wall = wallWorld.level.walls[4]; // interior submerged baffle wall
    assert.ok(wall);
    wCap.x = wall.x - wCap.radius + 2;
    wCap.y = wall.y + wall.h * 0.5;
    wCap.vx = 240;
    wCap.vy = 0;
    stepWorld(wallWorld, idleInput, 1 / 60);
    assert.ok(wallWorld.impactChromaticPulse > 0.25, 'High-speed wall impact should trigger chromatic pulse');
    assert.ok(wallWorld.hullShockwaves.some((w) => w.kind === 'pressure_impact'), 'High-speed wall impact should spawn pressure_impact shockwave');
});

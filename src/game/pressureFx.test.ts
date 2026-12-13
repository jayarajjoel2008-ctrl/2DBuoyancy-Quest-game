import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyPressureZone, computeDepthPressureState } from './pressureFx';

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
  assert.ok(
    reinforced.hullCreakStress < normal.hullCreakStress,
    'Reinforced hull plating should reduce creak stress'
  );
  assert.ok(
    damaged.hullCreakStress > normal.hullCreakStress,
    'Damaged hull should amplify structural creak stress'
  );
  assert.equal(visualOff.barrelWarpPx, 0);
  assert.equal(visualOff.chromaticOffsetPx, 0);
  assert.equal(visualOff.chromaticAlpha, 0);
  assert.ok(
    visualOff.creakBaseGain > 0,
    'Disabling visual distortion must not disable depth audio filter math'
  );
});

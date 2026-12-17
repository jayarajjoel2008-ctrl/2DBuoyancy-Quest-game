import assert from 'node:assert/strict';
import test from 'node:test';
import { EMERGENCY_PURGE_ASCENT_VY, EMERGENCY_PURGE_COOLDOWN, createWorld, resolveEmergencyPurgeMode, stepWorld, } from './physics.js';
import { calculateSalvageCredits } from './upgrades.js';
const IDLE_INPUT = {
    inflate: false,
    flood: false,
    trimLeft: false,
    trimRight: false,
    neutralize: false,
    switchPodPressed: false,
    selectSlot: 0,
    sonarPressed: false,
    emergencyPurgeMode: null,
};
test('Emergency Ballast Purge (CARGO) jettisons all onboard cargo credits, preserves air, and launches rapid ascent', () => {
    const world = createWorld(0);
    const cap = world.capsules[0];
    cap.y = 480;
    cap.density = 1.65;
    cap.vy = 110; // sinking fast
    const initialAir = world.air;
    const initialCargo = world.cargoCredits;
    assert.ok(initialCargo > 0, 'level should start with onboard cargo credits');
    stepWorld(world, { ...IDLE_INPUT, emergencyPurgeMode: 'cargo' }, 1 / 60);
    assert.equal(world.cargoCredits, 0, 'cargo purge must vent all onboard cargo credits');
    assert.equal(world.cargoCreditsJettisoned, initialCargo);
    assert.equal(world.air, initialAir, 'cargo purge must preserve compressed air reserve');
    assert.equal(cap.density, cap.minDensity, 'density must snap to minimum (maximum buoyancy)');
    assert.ok(cap.vy <= EMERGENCY_PURGE_ASCENT_VY * 0.9, 'capsule must receive strong upward ascent impulse');
    assert.equal(world.emergencyPurgeCount, 1);
    assert.ok(world.emergencyPurgeCooldown > EMERGENCY_PURGE_COOLDOWN - 0.1);
    assert.equal(world.events.some((e) => e.type === 'emergency_purge' &&
        e.purgeMode === 'cargo' &&
        e.purgeAmount === initialCargo), true);
});
test('Emergency Ballast Purge (AIR) vents all compressed air, preserves cargo credits, and launches rapid ascent', () => {
    const world = createWorld(3); // Level 4 Hard strict air cap
    const cap = world.capsules[0];
    cap.y = 500;
    cap.density = 1.6;
    const initialCargo = world.cargoCredits;
    const initialAir = world.air;
    assert.ok(initialAir > 50);
    stepWorld(world, { ...IDLE_INPUT, emergencyPurgeMode: 'air' }, 1 / 60);
    assert.equal(world.air, 0, 'air purge must vent all compressed air');
    assert.equal(world.airConsumed, initialAir, 'vented air counts toward airConsumed');
    assert.equal(world.cargoCredits, initialCargo, 'air purge must preserve onboard cargo credits');
    assert.equal(world.cargoCreditsJettisoned, 0);
    assert.equal(cap.density, cap.minDensity);
    assert.ok(cap.vy <= EMERGENCY_PURGE_ASCENT_VY * 0.9);
    assert.equal(world.events.some((e) => e.type === 'emergency_purge' && e.purgeMode === 'air'), true);
});
test('Emergency purge enforces cooldown, falls back to remaining resource, and blocks when both depleted', () => {
    assert.equal(resolveEmergencyPurgeMode('cargo', 0, 50), 'air');
    assert.equal(resolveEmergencyPurgeMode('air', 80, 0), 'cargo');
    assert.equal(resolveEmergencyPurgeMode('cargo', 0, 0), null);
    const world = createWorld(3);
    world.capsules[0].y = 520;
    // 1st purge dumps cargo
    stepWorld(world, { ...IDLE_INPUT, emergencyPurgeMode: 'cargo' }, 1 / 60);
    assert.equal(world.cargoCredits, 0);
    assert.equal(world.emergencyPurgeCount, 1);
    // Immediate 2nd attempt during cooldown is ignored
    stepWorld(world, { ...IDLE_INPUT, emergencyPurgeMode: 'air' }, 1 / 60);
    assert.equal(world.emergencyPurgeCount, 1);
    assert.ok(world.air > 0, 'cooldown must block immediate second purge');
    // Advance past cooldown (2.6s) and press purge in cargo mode -> falls back to air!
    for (let i = 0; i < 60; i++) {
        stepWorld(world, IDLE_INPUT, 0.05);
    }
    world.capsules[0].y = 500;
    stepWorld(world, { ...IDLE_INPUT, emergencyPurgeMode: 'cargo' }, 1 / 60);
    assert.equal(world.emergencyPurgeCount, 2);
    assert.equal(world.air, 0);
    // Advance past cooldown again -> now both cargo and air are 0 -> cannot purge again
    for (let i = 0; i < 60; i++) {
        stepWorld(world, IDLE_INPUT, 0.05);
    }
    stepWorld(world, { ...IDLE_INPUT, emergencyPurgeMode: 'air' }, 1 / 60);
    assert.equal(world.emergencyPurgeCount, 2, 'depleted capsule cannot trigger free purges');
});
test('calculateSalvageCredits deducts jettisoned cargo credits penalty cleanly', () => {
    const full = calculateSalvageCredits({
        outcome: 'victory',
        levelNumber: 4,
        difficulty: 'hard',
        buoysCollected: 2,
        cachesCollected: 0,
        hullRemaining: 3,
        cargoJettisoned: 0,
    });
    const jettisoned = calculateSalvageCredits({
        outcome: 'victory',
        levelNumber: 4,
        difficulty: 'hard',
        buoysCollected: 2,
        cachesCollected: 0,
        hullRemaining: 3,
        cargoJettisoned: 160,
    });
    assert.equal(jettisoned.cargoJettisonPenalty, 160);
    assert.equal(jettisoned.total, full.total - 160);
    // Excessive penalty floors cleanly at 0
    const floored = calculateSalvageCredits({
        outcome: 'defeat',
        levelNumber: 4,
        difficulty: 'hard',
        buoysCollected: 1,
        cachesCollected: 0,
        hullRemaining: 0,
        cargoJettisoned: 999,
    });
    assert.equal(floored.total, 0);
});

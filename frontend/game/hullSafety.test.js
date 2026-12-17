import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BULKHEAD_SEAL_DURATION,
    createHullSafetyState,
    EMERGENCY_BULKHEAD_PRESSURE_ATM,
    HULL_BREACH_LEAK_PRESSURE_ATM,
    recordHullBreach,
    stepHullSafety,
} from './hullSafety.js';
import { createWorld, stepWorld } from './physics.js';

const IDLE_INPUT = {
    inflate: false,
    flood: false,
    trimLeft: false,
    trimRight: false,
    neutralize: false,
    switchPodPressed: false,
    selectSlot: 0,
};

test('only unshielded hull damage creates a breach at the impact location', () => {
    const world = createWorld(0);
    const capsule = world.capsules[0];
    const mine = world.mines[0];
    capsule.x = mine.x;
    capsule.y = mine.y;
    stepWorld(world, IDLE_INPUT, 1 / 60);
    assert.equal(world.hullBreaches.length, 1);
    assert.equal(world.hullBreaches[0].x, mine.x);
    assert.equal(world.hullBreaches[0].y, mine.y);

    const shieldedWorld = createWorld(0, { hullPlating: 0, pressureShield: 1, airCapacity: 0 });
    const shieldedCapsule = shieldedWorld.capsules[0];
    const shieldedMine = shieldedWorld.mines[0];
    shieldedCapsule.x = shieldedMine.x;
    shieldedCapsule.y = shieldedMine.y;
    stepWorld(shieldedWorld, IDLE_INPUT, 1 / 60);
    assert.equal(shieldedWorld.hullBreaches.length, 0);
});

test('breaches stay dry below the twilight threshold and leak localized bursts above it', () => {
    const world = createHullSafetyState();
    const breach = recordHullBreach(world, 318, 472, 'pod-1');
    let result = stepHullSafety(world, HULL_BREACH_LEAK_PRESSURE_ATM - 0.01, 0.05);
    assert.equal(breach.leaking, false);
    assert.equal(result.leakBursts.length, 0);

    stepHullSafety(world, HULL_BREACH_LEAK_PRESSURE_ATM, 0.05);
    stepHullSafety(world, HULL_BREACH_LEAK_PRESSURE_ATM, 0.05);
    result = stepHullSafety(world, HULL_BREACH_LEAK_PRESSURE_ATM, 0.05);
    assert.equal(breach.leaking, true);
    assert.equal(result.leakBursts.length, 1);
    assert.deepEqual(
        { x: result.leakBursts[0].x, y: result.leakBursts[0].y },
        { x: breach.x, y: breach.y }
    );
});

test('abyssal pressure progressively seals all open breaches and stops their leaks', () => {
    const world = createHullSafetyState();
    const first = recordHullBreach(world, 240, 310, 'pod-1');
    const second = recordHullBreach(world, 640, 510, 'pod-2');
    let result = stepHullSafety(world, EMERGENCY_BULKHEAD_PRESSURE_ATM, 0.05);

    assert.equal(world.emergencyBulkhead.state, 'sealing');
    assert.equal(world.emergencyBulkhead.pressureAtTrigger, EMERGENCY_BULKHEAD_PRESSURE_ATM);
    assert.equal(result.events[0].type, 'bulkhead_sealing');
    assert.equal(first.sealing, true);
    assert.equal(second.sealing, true);
    assert.ok(first.sealProgress > 0);
    assert.ok(first.sealProgress < 1);

    for (let i = 1; i < BULKHEAD_SEAL_DURATION / 0.05; i++) {
        result = stepHullSafety(world, EMERGENCY_BULKHEAD_PRESSURE_ATM, 0.05);
    }

    assert.equal(world.emergencyBulkhead.state, 'sealed');
    assert.equal(first.sealed, true);
    assert.equal(second.sealed, true);
    assert.equal(first.leaking, false);
    assert.equal(second.leaking, false);
    assert.ok(result.events.some((event) => event.type === 'bulkhead_sealed'));
    assert.equal(stepHullSafety(world, EMERGENCY_BULKHEAD_PRESSURE_ATM, 0.05).leakBursts.length, 0);
});

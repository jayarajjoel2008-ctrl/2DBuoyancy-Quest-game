import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, getSonarBandSpec, isPointInSonarCone, SONAR_COOLDOWN, SONAR_REVEAL_DURATION, stepWorld, } from './physics.js';
function makeInput(overrides = {}) {
    return {
        inflate: false,
        flood: false,
        trimLeft: false,
        trimRight: false,
        neutralize: false,
        switchPodPressed: false,
        selectSlot: 0,
        sonarPressed: false,
        ...overrides,
    };
}
test('Active sonar pulse triggers cleanly, enforces cooldown, and emits sonar_ping event', () => {
    const world = createWorld(0); // Level 1
    assert.equal(world.sonar.active, false);
    assert.equal(world.sonarCooldown, 0);
    stepWorld(world, makeInput({ sonarPressed: true }), 1 / 60);
    assert.equal(world.sonar.active, true);
    assert.ok(world.sonarCooldown > SONAR_COOLDOWN - 0.1, 'Sonar cooldown should be armed');
    assert.ok(world.events.some((e) => e.type === 'sonar_ping'), 'Should emit sonar_ping event on trigger');
    // Attempting to re-trigger while cooling down must not emit another sonar_ping
    stepWorld(world, makeInput({ sonarPressed: true }), 1 / 60);
    assert.equal(world.events.some((e) => e.type === 'sonar_ping'), false, 'Sonar must ignore trigger while cooling down');
    // Advance past cooldown and verify it becomes ready again
    for (let i = 0; i < Math.ceil((SONAR_COOLDOWN + 0.2) * 60); i++) {
        stepWorld(world, makeInput(), 1 / 60);
    }
    assert.equal(world.sonarCooldown, 0);
    stepWorld(world, makeInput({ sonarPressed: true }), 1 / 60);
    assert.ok(world.events.some((e) => e.type === 'sonar_ping'));
});
test('Expanding sonar wave reveals hidden deep-sea current, hidden mine, and secret salvage cache on Level 1', () => {
    const world = createWorld(0); // Level 1 has hidden l1-deep-trench, l1-mine-2, and l1-cache-1
    const hiddenMine = world.mines.find((m) => m.id === 'l1-mine-2');
    const secretCache = world.secretCaches.find((c) => c.id === 'l1-cache-1');
    assert.ok(hiddenMine && hiddenMine.hidden, 'Level 1 should have hidden mine l1-mine-2');
    assert.ok(secretCache, 'Level 1 should have secret cache l1-cache-1');
    assert.equal(hiddenMine.revealTimer, 0);
    assert.equal(secretCache.revealed, false);
    assert.equal(world.currentRevealTimers['l1-deep-trench'], 0);
    // Fire active sonar from starting position
    const revealKinds = new Set();
    stepWorld(world, makeInput({ sonarPressed: true }), 1 / 60);
    for (const ev of world.events) {
        if (ev.type === 'sonar_reveal' && ev.revealKind)
            revealKinds.add(ev.revealKind);
    }
    // Step 1.5s so the 760px wave expands across the deep trench
    for (let i = 0; i < 90; i++) {
        stepWorld(world, makeInput(), 1 / 60);
        for (const ev of world.events) {
            if (ev.type === 'sonar_reveal' && ev.revealKind)
                revealKinds.add(ev.revealKind);
        }
    }
    assert.ok(revealKinds.has('current'), 'Sonar sweep should reveal hidden current');
    assert.ok(revealKinds.has('cache'), 'Sonar sweep should reveal secret salvage cache');
    assert.ok(revealKinds.has('hazard'), 'Sonar sweep should reveal hidden deep-sea mine');
    assert.ok(world.currentRevealTimers['l1-deep-trench'] > 0);
    assert.ok(hiddenMine.revealTimer > 0);
    assert.equal(secretCache.revealed, true);
    assert.ok(world.sonar.hitsCount >= 3);
});
test('Hidden hazard and current reveal timers fade back to zero after SONAR_REVEAL_DURATION', () => {
    const world = createWorld(0);
    const hiddenMine = world.mines.find((m) => m.id === 'l1-mine-2');
    stepWorld(world, makeInput({ sonarPressed: true }), 1 / 60);
    // Let wave sweep across the mine
    for (let i = 0; i < 85; i++) {
        stepWorld(world, makeInput(), 1 / 60);
    }
    assert.ok(hiddenMine.revealTimer > 0);
    // Advance past SONAR_REVEAL_DURATION
    for (let i = 0; i < Math.ceil((SONAR_REVEAL_DURATION + 0.5) * 60); i++) {
        stepWorld(world, makeInput(), 1 / 60);
    }
    assert.equal(hiddenMine.revealTimer, 0);
    assert.equal(world.currentRevealTimers['l1-deep-trench'], 0);
});
test('Secret salvage cache requires sonar reveal before collection and awards score + air bonus', () => {
    const world = createWorld(0);
    const cap = world.capsules[0];
    const cache = world.secretCaches[0];
    assert.ok(cache, 'Level 1 should have a secret cache');
    // Spend some air first so we can verify airBonus refill
    world.air = world.maxAir - 30;
    const airBefore = world.air;
    // Move capsule directly onto unrevealed cache -> should NOT collect yet
    cap.x = cache.x;
    cap.y = cache.y;
    stepWorld(world, makeInput(), 1 / 60);
    assert.equal(cache.collected, false, 'Unrevealed cache must not be collected without sonar');
    assert.equal(world.cachesCollected, 0);
    // Trigger sonar at the cache -> reveals and collects
    stepWorld(world, makeInput({ sonarPressed: true }), 1 / 60);
    stepWorld(world, makeInput(), 1 / 60);
    assert.equal(cache.revealed, true);
    assert.equal(cache.collected, true, 'Sonar-revealed cache should be collected on overlap');
    assert.equal(world.cachesCollected, 1);
    assert.equal(world.score, cache.points);
    assert.ok(world.air > airBefore, 'Collecting secret cache with airBonus should replenish air');
});
test('Level 10 Abyssal Maelstrom contains dual low-visibility zones, secret caches, and dual encrypted beacons', () => {
    const world = createWorld(9); // Level 10
    assert.equal(world.level.levelNumber, 10);
    assert.equal(world.level.lowVisibilityZones?.length, 2);
    assert.equal(world.totalCaches, 2);
    assert.equal(world.totalBeacons, 2);
    assert.ok(world.encryptedBeacons.some((b) => b.frequency === 'low'));
    assert.ok(world.encryptedBeacons.some((b) => b.frequency === 'high'));
    // Survives 4 seconds of zero input with no damage
    for (let i = 0; i < 240; i++) {
        stepWorld(world, makeInput(), 1 / 60);
    }
    assert.equal(world.hull, world.maxHull);
    assert.equal(world.outcome, 'ongoing');
});
test('Directional sonar cone geometry detects targets inside beam wedge and rejects targets outside', () => {
    const lowSpec = getSonarBandSpec('low');
    const highSpec = getSonarBandSpec('high');
    const wideSpec = getSonarBandSpec('wide');
    assert.equal(wideSpec.halfArc, Math.PI);
    assert.ok(lowSpec.halfArc > 0.4 && lowSpec.halfArc < 0.8);
    assert.ok(highSpec.halfArc > 0.35 && highSpec.halfArc < lowSpec.halfArc);
    // Target straight east (angle 0) from (100, 100)
    assert.equal(isPointInSonarCone(100, 100, 300, 100, 0, lowSpec.halfArc), true);
    // Target straight north (-PI/2) when aiming east -> outside cone
    assert.equal(isPointInSonarCone(100, 100, 100, -100, 0, lowSpec.halfArc), false);
    // Wrap-around check near ±PI (aiming west at PI, target slightly below west)
    assert.equal(isPointInSonarCone(400, 300, 200, 325, Math.PI, highSpec.halfArc), true);
    assert.equal(isPointInSonarCone(400, 300, 600, 300, Math.PI, highSpec.halfArc), false);
    // Omni wide always matches
    assert.equal(isPointInSonarCone(400, 300, 600, 300, Math.PI, wideSpec.halfArc), true);
});
test('Encrypted beacon emits static hint on Omni or wrong band and decrypts only on matching aimed directional beam', () => {
    const world = createWorld(0); // Level 1 has l1-beacon-1 (frequency: 'low')
    const cap = world.capsules[0];
    const beacon = world.encryptedBeacons.find((b) => b.id === 'l1-beacon-1');
    assert.ok(beacon, 'Level 1 should have encrypted beacon l1-beacon-1');
    assert.equal(beacon.decrypted, false);
    assert.equal(beacon.hintTimer, 0);
    // 1. Fire Omni ('wide') sonar -> sweeps across beacon, triggers static hint but does NOT decrypt
    let sawHint = false;
    let sawDecrypt = false;
    stepWorld(world, makeInput({ sonarPressed: true, sonarFrequency: 'wide' }), 1 / 60);
    for (let i = 0; i < 95; i++) {
        stepWorld(world, makeInput({ sonarFrequency: 'wide' }), 1 / 60);
        if (world.events.some((e) => e.type === 'beacon_hint'))
            sawHint = true;
        if (world.events.some((e) => e.type === 'beacon_decrypt'))
            sawDecrypt = true;
    }
    assert.equal(sawHint, true, 'Omni sonar should emit beacon_hint static ping');
    assert.equal(sawDecrypt, false, 'Omni sonar must not decrypt encrypted beacon');
    assert.equal(beacon.decrypted, false);
    assert.ok(beacon.hintTimer > 0);
    // Wait for sonar cooldown
    for (let i = 0; i < Math.ceil((SONAR_COOLDOWN + 0.2) * 60); i++) {
        stepWorld(world, makeInput(), 1 / 60);
    }
    // 2. Fire matching 'low' band aimed AWAY (opposite direction) -> must miss beacon
    const angleToBeacon = Math.atan2(beacon.y - cap.y, beacon.x - cap.x);
    const awayAngle = angleToBeacon + Math.PI;
    stepWorld(world, makeInput({ sonarPressed: true, sonarFrequency: 'low', sonarAimAngle: awayAngle }), 1 / 60);
    for (let i = 0; i < 100; i++) {
        stepWorld(world, makeInput({ sonarFrequency: 'low', sonarAimAngle: awayAngle }), 1 / 60);
    }
    assert.equal(beacon.decrypted, false, 'Directional beam aimed away must not decrypt beacon');
    // Wait for cooldown again
    for (let i = 0; i < Math.ceil((SONAR_COOLDOWN + 0.2) * 60); i++) {
        stepWorld(world, makeInput(), 1 / 60);
    }
    // 3. Fire matching 'low' band aimed directly AT the beacon -> decrypts!
    const aimedAngle = Math.atan2(beacon.y - cap.y, beacon.x - cap.x);
    stepWorld(world, makeInput({ sonarPressed: true, sonarFrequency: 'low', sonarAimAngle: aimedAngle }), 1 / 60);
    for (let i = 0; i < 100; i++) {
        stepWorld(world, makeInput({ sonarFrequency: 'low', sonarAimAngle: aimedAngle }), 1 / 60);
        if (world.events.some((e) => e.type === 'beacon_decrypt'))
            sawDecrypt = true;
    }
    assert.equal(sawDecrypt, true, 'Matching aimed directional beam should emit beacon_decrypt');
    assert.equal(beacon.decrypted, true);
    assert.ok(beacon.revealTimer > 0);
});
test('Encrypted salvage beacon requires decryption before pickup and awards score, cargo credits, and air bonus', () => {
    const world = createWorld(0);
    const cap = world.capsules[0];
    const beacon = world.encryptedBeacons[0];
    assert.ok(beacon);
    world.air = world.maxAir - 30;
    const airBefore = world.air;
    const cargoBefore = world.cargoCredits;
    // Overlap while still locked -> must NOT collect
    cap.x = beacon.x;
    cap.y = beacon.y;
    stepWorld(world, makeInput(), 1 / 60);
    assert.equal(beacon.collected, false);
    assert.equal(world.beaconsCollected, 0);
    // Decrypt with matching 'low' band right over the beacon, then step to collect
    stepWorld(world, makeInput({ sonarPressed: true, sonarFrequency: 'low', sonarAimAngle: 0 }), 1 / 60);
    stepWorld(world, makeInput(), 1 / 60);
    assert.equal(beacon.decrypted, true);
    assert.equal(beacon.collected, true);
    assert.equal(world.beaconsCollected, 1);
    assert.equal(world.score, beacon.points);
    assert.equal(world.cargoCredits, cargoBefore + beacon.creditBonus);
    assert.equal(world.beaconCreditsCollected, beacon.creditBonus);
    assert.ok(world.air > airBefore);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyBuoyancyState, computeBuoyancyAccel, computeSubmergedFraction, createWorld, getCurrentState, THERMAL_VENT_CONTACT_AIR_DRAIN, WHIRLPOOL_CONTACT_AIR_DRAIN, stepWorld, } from './physics.js';
import { LEVELS, resolveLevelIndexFromParam } from './levels.js';
import { ParticlePool } from './particles.js';
import { createEmptyProgress, formatClearTime, getLeaderboardForLevel, recordLevelVictory, sanitizePilotName, } from './storage.js';
const IDLE_INPUT = {
    inflate: false,
    flood: false,
    trimLeft: false,
    trimRight: false,
    neutralize: false,
    switchPodPressed: false,
    selectSlot: 0,
};
test('Campaign contains exactly 10 levels: Levels 1-3 Moderate and Levels 4-10 Hard with strict air caps', () => {
    assert.equal(LEVELS.length, 10);
    for (let i = 0; i < 10; i++) {
        const lvl = LEVELS[i];
        assert.equal(lvl.index, i);
        assert.equal(lvl.levelNumber, i + 1);
        assert.equal(resolveLevelIndexFromParam(String(i + 1)), i);
        if (lvl.levelNumber <= 3) {
            assert.equal(lvl.difficulty, 'moderate', `Level ${lvl.levelNumber} should be moderate`);
            assert.equal(lvl.strictAirCap, false, `Level ${lvl.levelNumber} should not enforce strict air cap`);
        }
        else {
            assert.equal(lvl.difficulty, 'hard', `Level ${lvl.levelNumber} should be hard`);
            assert.equal(lvl.strictAirCap, true, `Level ${lvl.levelNumber} should enforce strict air cap`);
        }
        // Verify every switch targets an existing gate
        for (const sw of lvl.switches) {
            const gate = lvl.gates.find((g) => g.id === sw.targetGateId);
            assert.ok(gate, `Switch ${sw.id} on Level ${lvl.levelNumber} must target a valid gate`);
        }
    }
});
test('All 10 levels survive opening 4 seconds with zero input without taking damage', () => {
    for (let i = 0; i < LEVELS.length; i++) {
        const world = createWorld(i);
        for (let step = 0; step < 80; step++) {
            stepWorld(world, IDLE_INPUT, 0.05);
        }
        assert.equal(world.outcome, 'ongoing', `Level ${world.level.levelNumber} (${world.level.name}) should remain ongoing after 4s idle`);
        assert.equal(world.hull, world.maxHull, `Level ${world.level.levelNumber} (${world.level.name}) should take zero hull damage while idle for 4s`);
    }
});
test('Archimedes buoyancy acceleration rises when density < 1 and sinks when density > 1', () => {
    const neutral = computeBuoyancyAccel(1.0, 1.0, 1.0);
    const buoyant = computeBuoyancyAccel(0.7, 1.0, 1.0);
    const heavy = computeBuoyancyAccel(1.35, 1.0, 1.0);
    assert.equal(Math.abs(neutral) < 0.001, true);
    assert.equal(buoyant < -100, true, 'Lighter-than-water object should accelerate upward');
    assert.equal(heavy > 80, true, 'Denser-than-water object should accelerate downward');
});
test('Partial submersion scales smoothly across water surface', () => {
    assert.equal(computeSubmergedFraction(50, 20, 100), 0);
    assert.equal(computeSubmergedFraction(100, 20, 100), 0.5);
    assert.equal(computeSubmergedFraction(140, 20, 100), 1);
});
test('Buoyancy state transitions emit buoyancy_state_change event', () => {
    const world = createWorld(0);
    assert.equal(world.capsules[0].buoyancyState, 'neutral');
    let sawChange = false;
    for (let i = 0; i < 20; i++) {
        stepWorld(world, { ...IDLE_INPUT, inflate: true }, 0.02);
        if (world.events.some((e) => e.type === 'buoyancy_state_change' && e.buoyancyState === 'floating')) {
            sawChange = true;
        }
    }
    assert.equal(sawChange, true, 'Inflating past threshold should emit buoyancy_state_change');
    assert.equal(classifyBuoyancyState(world.capsules[0].density), 'floating');
});
test('Crossing water surface emits splash event and spawns splash particles', () => {
    const world = createWorld(0);
    const cap = world.capsules[0];
    cap.x = 240;
    cap.y = world.level.waterSurfaceY - 26;
    cap.inWater = false;
    cap.vy = 140;
    cap.density = 1.4;
    let sawSplash = false;
    for (let i = 0; i < 25; i++) {
        stepWorld(world, IDLE_INPUT, 0.016);
        if (world.events.some((e) => e.type === 'splash')) {
            sawSplash = true;
            break;
        }
    }
    assert.equal(sawSplash, true, 'Plunging through water surface must emit a splash event');
    const pool = new ParticlePool(200);
    pool.emitWaterSplash(240, world.level.waterSurfaceY, 0.9);
    assert.equal(pool.activeCount() > 15, true);
    pool.update(0.1, world.level.waterSurfaceY);
    assert.equal(pool.activeCount() > 0, true);
});
test('active thermal vent contact drains air once per cooldown without draining during its dormant phase', () => {
    const world = createWorld(0);
    const vent = world.vents[0];
    const cap = world.capsules[0];
    cap.x = vent.x;
    cap.y = vent.y - vent.jetHeight * 0.5;

    stepWorld(world, IDLE_INPUT, 0.05);
    assert.equal(vent.phase, 'dormant');
    assert.equal(world.air, world.maxAir);

    vent.cycleTime = vent.dormantDuration + vent.telegraphDuration;
    stepWorld(world, IDLE_INPUT, 0.05);
    assert.equal(vent.phase, 'active');
    assert.equal(world.maxAir - world.air, THERMAL_VENT_CONTACT_AIR_DRAIN);
    assert.equal(world.airConsumed, THERMAL_VENT_CONTACT_AIR_DRAIN);
    assert.ok(world.events.some((event) => event.type === 'hazard_air_drain' && event.hazardKind === 'thermal_vent'));

    const airAfterContact = world.air;
    stepWorld(world, IDLE_INPUT, 0.05);
    assert.equal(world.air, airAfterContact, 'Continuous contact should respect the per-hazard drain cooldown');
});
test('whirlpool currents apply rotational flow and drain air reserves on contact', () => {
    const world = createWorld(8);
    const whirlpool = world.level.currents.find((current) => current.whirlpool);
    assert.ok(whirlpool);
    const cap = world.capsules[world.activeCapsuleIndex];
    cap.x = whirlpool.x + whirlpool.w * 0.68;
    cap.y = whirlpool.y + whirlpool.h * 0.5;

    stepWorld(world, IDLE_INPUT, 0.05);

    assert.equal(world.maxAir - world.air, WHIRLPOOL_CONTACT_AIR_DRAIN);
    assert.equal(world.airConsumed, WHIRLPOOL_CONTACT_AIR_DRAIN);
    assert.ok(cap.vy < 0, 'Counter-clockwise whirlpool flow should pull the capsule along its rotational current');
    assert.ok(world.events.some((event) => event.type === 'hazard_air_drain' && event.hazardKind === 'whirlpool'));
});
test('Level 4 (Pressure Locks) enforces strict compressed air resource cap and stall defeat', () => {
    const world = createWorld(resolveLevelIndexFromParam('4'));
    assert.equal(world.level.levelNumber, 4);
    assert.equal(world.strictAirCap, true);
    assert.equal(world.maxAir, 100);
    world.air = 0.2;
    stepWorld(world, { ...IDLE_INPUT, inflate: true }, 0.05);
    assert.equal(world.air, 0);
    const densityAtEmpty = world.capsules[0].density;
    stepWorld(world, { ...IDLE_INPUT, inflate: true }, 0.05);
    assert.equal(world.capsules[0].density, densityAtEmpty, 'No density adjustment allowed at 0 air');
    world.capsules[0].vx = 0;
    world.capsules[0].vy = 0;
    for (let i = 0; i < 95; i++) {
        stepWorld(world, IDLE_INPUT, 0.05);
        if (world.outcome === 'defeat')
            break;
    }
    assert.equal(world.outcome, 'defeat');
    assert.equal(world.defeatReason, 'air');
});
test('Level 4 Weight Plate A opens Gate A and Buoyancy Valve B latches Gate B', () => {
    const world = createWorld(resolveLevelIndexFromParam('4'));
    const weightSwitch = world.switches.find((s) => s.id === 'sw-weight-a');
    const valveSwitch = world.switches.find((s) => s.id === 'sw-valve-b');
    const gateA = world.gates.find((g) => g.id === 'gate-a');
    const gateB = world.gates.find((g) => g.id === 'gate-b');
    const pod2 = world.capsules[1];
    pod2.x = weightSwitch.x + weightSwitch.w * 0.5;
    pod2.y = weightSwitch.y - pod2.radius + 4;
    pod2.density = 1.4;
    const pod1 = world.capsules[0];
    pod1.x = valveSwitch.x + valveSwitch.w * 0.5;
    pod1.y = valveSwitch.y + pod1.radius - 2;
    pod1.density = 0.65;
    for (let i = 0; i < 20; i++) {
        stepWorld(world, IDLE_INPUT, 0.05);
    }
    assert.equal(weightSwitch.activated, true);
    assert.equal(gateA.isOpen, true);
    assert.equal(gateA.openProgress > 0.8, true);
    assert.equal(valveSwitch.activated, true);
    assert.equal(gateB.isOpen, true);
    pod1.x = 700;
    pod1.y = 500;
    stepWorld(world, IDLE_INPUT, 0.05);
    assert.equal(valveSwitch.activated, true, 'Buoyancy Valve B must stay latched open');
    assert.equal(gateB.isOpen, true);
});
test('Core pod docking triggers victory with full score breakdown and hull loss triggers defeat', () => {
    const world = createWorld(0);
    const core = world.capsules[0];
    core.x = world.level.dock.x + world.level.dock.w * 0.5;
    core.y = world.level.dock.y + world.level.dock.h * 0.5;
    for (let i = 0; i < 20; i++) {
        stepWorld(world, IDLE_INPUT, 0.05);
        if (world.outcome === 'victory')
            break;
    }
    assert.equal(world.outcome, 'victory');
    assert.ok(world.scoreBreakdown);
    assert.equal(world.scoreBreakdown.total > 1000, true);
    const world2 = createWorld(0);
    world2.hull = 1;
    const mine = world2.mines[0];
    world2.capsules[0].x = mine.baseX;
    world2.capsules[0].y = mine.baseY;
    stepWorld(world2, IDLE_INPUT, 0.016);
    assert.equal(world2.outcome, 'defeat');
    assert.equal(world2.defeatReason, 'hull');
});
test('Level 10 moving currents oscillate in position and reversing shear flips velocity direction', () => {
    const level10Idx = resolveLevelIndexFromParam('10');
    const world = createWorld(level10Idx);
    assert.equal(world.level.levelNumber, 10);
    assert.equal(world.strictAirCap, true);
    assert.equal(world.maxAir, 78);
    const movingUpper = world.level.currents.find((c) => c.id === 'l10-moving-upper');
    const s0 = getCurrentState(movingUpper, 0);
    const s1 = getCurrentState(movingUpper, 1.2);
    assert.equal(s0.isMoving, true);
    assert.notEqual(Math.round(s0.y), Math.round(s1.y), 'Moving current Y coordinate should oscillate over time');
    const shear = world.level.currents.find((c) => c.id === 'l10-reversing-shear');
    const forward = getCurrentState(shear, 0.5);
    const reversed = getCurrentState(shear, 5.2);
    assert.equal(forward.vx > 0, true);
    assert.equal(reversed.vx < 0, true, 'Reversing tidal shear must flip horizontal velocity sign');
});
test('Level 10 timed gate switch opens gate, counts down, emits timer ticks, and reseals gate on expiry', () => {
    const world = createWorld(resolveLevelIndexFromParam('10'));
    const valveB = world.switches.find((s) => s.id === 'sw-timed-b');
    const gateB = world.gates.find((g) => g.id === 'gate-10b');
    const core = world.capsules[0];
    core.x = valveB.x + valveB.w * 0.5;
    core.y = valveB.y + core.radius - 2;
    core.density = 0.65;
    stepWorld(world, IDLE_INPUT, 0.05);
    assert.equal(valveB.activated, true);
    assert.equal(gateB.isOpen, true);
    assert.equal(valveB.timeRemaining, valveB.timerDuration);
    core.x = 700;
    core.y = 480;
    core.density = 1.0;
    let sawTimerTick = false;
    let sawGateClose = false;
    for (let i = 0; i < 210; i++) {
        stepWorld(world, IDLE_INPUT, 0.05);
        if (world.events.some((e) => e.type === 'timer_tick'))
            sawTimerTick = true;
        if (world.events.some((e) => e.type === 'gate_close'))
            sawGateClose = true;
    }
    assert.equal(sawTimerTick, true, 'Timed switch should emit countdown warning ticks');
    assert.equal(sawGateClose, true, 'Gate should emit gate_close when switch timer expires');
    assert.equal(valveB.activated, false);
    assert.equal(gateB.isOpen, false);
});
test('Leaderboard and best-time tracking records high scores, fastest times, sorting, and filtering', () => {
    let state = { ...createEmptyProgress(), pilotName: sanitizePilotName('  Captain   Nemo ') };
    assert.equal(state.pilotName, 'Captain Nemo');
    assert.equal(formatClearTime(null), '--');
    assert.equal(formatClearTime(14.26), '14.3s');
    // First clear of Level 1
    const run1 = recordLevelVictory(state, {
        levelIndex: 0,
        levelNumber: 1,
        levelName: 'Tidal Conduit',
        difficulty: 'moderate',
        score: 2100,
        clearTime: 24.5,
        hullRemaining: 3,
        airRemaining: 140,
        totalLevels: 10,
        timestamp: 1000,
    });
    assert.equal(run1.isNewBestScore, true);
    assert.equal(run1.isNewBestTime, true);
    assert.equal(run1.progress.records[1].bestScore, 2100);
    assert.equal(run1.progress.records[1].bestTime, 24.5);
    assert.equal(run1.progress.records[1].clears, 1);
    // Faster clear of Level 1 with lower score: updates bestTime but preserves higher bestScore
    const run2 = recordLevelVictory(run1.progress, {
        levelIndex: 0,
        levelNumber: 1,
        levelName: 'Tidal Conduit',
        difficulty: 'moderate',
        score: 1950,
        clearTime: 18.2,
        hullRemaining: 2,
        airRemaining: 120,
        totalLevels: 10,
        timestamp: 2000,
    });
    assert.equal(run2.isNewBestScore, false);
    assert.equal(run2.isNewBestTime, true);
    assert.equal(run2.progress.records[1].bestScore, 2100);
    assert.equal(run2.progress.records[1].bestTime, 18.2);
    assert.equal(run2.progress.records[1].clears, 2);
    // High-scoring Level 10 Hard clear
    const run3 = recordLevelVictory(run2.progress, {
        levelIndex: 9,
        levelNumber: 10,
        levelName: 'Abyssal Maelstrom',
        difficulty: 'hard',
        score: 3650,
        clearTime: 52.4,
        hullRemaining: 3,
        airRemaining: 22,
        totalLevels: 10,
        timestamp: 3000,
    });
    const allRuns = getLeaderboardForLevel(run3.progress, 'all');
    assert.equal(allRuns.length, 3);
    assert.equal(allRuns[0].levelNumber, 10);
    assert.equal(allRuns[0].score, 3650);
    assert.equal(allRuns[1].score, 2100);
    assert.equal(allRuns[2].score, 1950);
    const level1Runs = getLeaderboardForLevel(run3.progress, 1);
    assert.equal(level1Runs.length, 2);
    assert.equal(level1Runs[0].score, 2100);
});

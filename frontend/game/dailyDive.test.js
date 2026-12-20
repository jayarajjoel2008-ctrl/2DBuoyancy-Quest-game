import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDailyDeepDive, getDailyDiveSeedForDate, getRecentDailySeeds, normalizeDiveSeed, } from './dailyDive.js';
import { decodeDailyRunToken, encodeDailyRunToken, getEntryRank, getSeedLeaderboard, recordDailyDiveRun, } from './dailyLeaderboard.js';
import { createWorldFromConfig, stepWorld } from './physics.js';
function makeIdleInput() {
    return {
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
}
test('Procedural Daily Deep Dive generator is strictly deterministic per seed and varies across seeds', () => {
    const refDate = new Date(2026, 11, 10);
    const todaySeed = getDailyDiveSeedForDate(refDate);
    assert.equal(todaySeed, 'DD-2026-12-10');
    const diveA = generateDailyDeepDive(todaySeed, refDate);
    const diveB = generateDailyDeepDive('dd-2026-12-10', refDate);
    const diveOther = generateDailyDeepDive('ABYSS-9042', refDate);
    assert.equal(diveA.meta.isTodayDaily, true);
    assert.deepEqual(diveA.level, diveB.level, 'Identical seeds must produce identical trench layouts');
    assert.notEqual(JSON.stringify(diveA.level.walls) + diveA.meta.title, JSON.stringify(diveOther.level.walls) + diveOther.meta.title, 'Different seeds must generate distinct procedural trenches');
    assert.equal(normalizeDiveSeed('  abyss 9042! '), 'ABYSS9042');
    assert.equal(getRecentDailySeeds(5, refDate).length, 5);
});
test('25 diverse procedural Daily Deep Dive seeds are valid, hazard-rich, and survive 4s zero-input safely', () => {
    const refDate = new Date(2026, 11, 10);
    const seeds = [
        'DD-2026-12-10',
        'DD-2026-12-09',
        'DD-2026-12-08',
        'DD-2026-12-07',
        'DD-2026-12-06',
        'ABYSS-1001',
        'ABYSS-2048',
        'TRENCH-3333',
        'RIFT-4444',
        'HADAL-5555',
        'PELAGIC-6666',
        'CHASM-7777',
        'VORTEX-8888',
        'MARIANA-9001',
        'THERMAL-4096',
        'RAZOR-1337',
        'BLACKOUT-2026',
        'SHEAR-7721',
        'MINES-5150',
        'SONAR-8080',
        'NAUTILUS-01',
        'KELP-2099',
        'BRINE-3141',
        'COBAL-9999',
        'DEEP-0042',
    ];
    const seenMutators = new Set();
    for (const seed of seeds) {
        const { meta, level } = generateDailyDeepDive(seed, refDate);
        seenMutators.add(meta.mutator.id);
        assert.ok(level.mines.length >= 3, `${seed} should generate multiple mines`);
        assert.ok(level.currents.length >= 4, `${seed} should generate hydro-currents`);
        assert.ok(level.switches.length === 1 && level.gates.length === 1, `${seed} needs switch + gate`);
        assert.ok((level.lowVisibilityZones?.length ?? 0) >= 1, `${seed} needs abyssal silt zone`);
        assert.ok((level.secretCaches?.length ?? 0) >= 1, `${seed} needs secret cache`);
        assert.ok((level.encryptedBeacons?.length ?? 0) >= 1, `${seed} needs encrypted beacon`);
        // Simulate 4 full seconds with zero input: capsule must take 0 hull damage
        const world = createWorldFromConfig(level, -1);
        const startHull = world.hull;
        for (let step = 0; step < 240; step++) {
            stepWorld(world, makeIdleInput(), 1 / 60);
        }
        assert.equal(world.hull, startHull, `Seed ${seed} must keep launch bay safe during opening 4s idle`);
        assert.equal(world.outcome, 'ongoing', `Seed ${seed} must remain ongoing after 4s idle`);
    }
    assert.ok(seenMutators.size >= 4, 'Diverse seeds should exercise multiple trench mutators');
});
test('Seed-based community leaderboard isolates seeds, ranks runs, and validates shareable run tokens', () => {
    const refDate = new Date(2026, 11, 10);
    const diveA = generateDailyDeepDive('DD-2026-12-10', refDate);
    const diveB = generateDailyDeepDive('ABYSS-9042', refDate);
    let store = {};
    const recorded = recordDailyDiveRun(store, {
        seed: diveA.meta.seed,
        playerName: 'Captain-Test',
        score: 3420,
        clearTime: 31.45,
        hullRemaining: 3,
        maxHull: 3,
        airConsumed: 58,
        medal: 'gold',
        source: 'player',
    });
    store = recorded.nextStore;
    assert.equal(recorded.isNewPersonalBest, true);
    const boardA = getSeedLeaderboard(store, diveA.meta, 'score', true);
    const boardB = getSeedLeaderboard(store, diveB.meta, 'score', true);
    assert.equal(getEntryRank(boardA, recorded.entry.id), 1, '3420 should rank #1 on seed A');
    assert.equal(boardB.some((e) => e.playerName === 'Captain-Test'), false, 'Seed A runs must not leak onto Seed B leaderboard');
    // Shareable community run token round-trip + tamper & seed-mismatch rejection
    const token = encodeDailyRunToken(recorded.entry);
    assert.ok(token.startsWith('BQD1-'));
    const decodedOk = decodeDailyRunToken(token, diveA.meta.seed);
    assert.equal(decodedOk.ok, true);
    if (decodedOk.ok) {
        assert.equal(decodedOk.entry.playerName, 'Captain-Test');
        assert.equal(decodedOk.entry.score, 3420);
        assert.equal(decodedOk.entry.clearTime, 31.45);
        assert.equal(decodedOk.entry.source, 'community');
    }
    const wrongSeed = decodeDailyRunToken(token, diveB.meta.seed);
    assert.equal(wrongSeed.ok, false, 'Must reject run code belonging to a different seed');
    const tampered = decodeDailyRunToken(token.replace('3420', '9999'), diveA.meta.seed);
    assert.equal(tampered.ok, false, 'Must reject tampered run code checksum');
});

test('Advanced Modifier toggle deterministically adds rogue currents, doubles pressure spikes, and stays 4s idle-safe', () => {
    const refDate = new Date(2026, 11, 20);
    const seeds = [
        'DD-2026-12-20',
        'DD-2026-12-19',
        'ABYSS-1001',
        'TRENCH-3333',
        'RIFT-4444',
        'HADAL-5555',
        'RAZOR-1337',
        'BLACKOUT-2026',
        'SHEAR-7721',
        'MINES-5150',
        'THERMAL-4096',
        'DEEP-0042',
    ];

    for (const seed of seeds) {
        const standard = generateDailyDeepDive(seed, refDate, { advancedModifier: false });
        const surgeA = generateDailyDeepDive(seed, refDate, { advancedModifier: true });
        const surgeB = generateDailyDeepDive(seed, refDate, { advancedModifier: true });

        assert.deepEqual(surgeA.level, surgeB.level, `Surge mode must be deterministic for ${seed}`);
        assert.equal(surgeA.meta.advancedModifier, true);
        assert.equal(surgeA.meta.rogueCurrents, true);
        assert.equal(surgeA.meta.doubledSpikes, true);

        // Rogue currents must add shear/vortex streams beyond base current count
        assert.ok(
            surgeA.level.currents.length >= standard.level.currents.length + 2,
            `${seed} should inject rogue currents`
        );
        assert.ok(
            surgeA.level.currents.some((c) => c.whirlpool),
            `${seed} should include a rogue whirlpool vortex`
        );

        // Doubled pressure spikes must double spike count and raise water density
        assert.equal(
            surgeA.level.spikes.length,
            standard.level.spikes.length * 2,
            `${seed} should double pressure spikes (${standard.level.spikes.length} -> ${surgeA.level.spikes.length})`
        );
        assert.ok(
            surgeA.level.waterDensity > standard.level.waterDensity,
            `${seed} should elevate brine pressure density`
        );

        // Must survive 4 full seconds with zero input without taking hull damage
        const world = createWorldFromConfig(surgeA.level, -1);
        const startHull = world.hull;
        for (let step = 0; step < 240; step++) {
            stepWorld(world, makeIdleInput(), 1 / 60);
        }
        assert.equal(world.hull, startHull, `Surge seed ${seed} must keep launch bay safe during 4s idle`);
        assert.equal(world.outcome, 'ongoing', `Surge seed ${seed} must remain ongoing after 4s idle`);
    }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSonarDistortionBands, MAX_HOLOGRAPHIC_ECHOES, MAX_RADAR_RIPPLES, sampleHarmonicRippleRadius, spawnHazardEchoFlash, spawnHolographicEcho, spawnSonarContactEcho, spawnSonarRadarBurst, stepHolographicEchoes, stepRadarRipples, } from './radarRipples.js';
test('Directional sonar burst spawns origin flash, 360° radar rings, and staggered directional ripple crests', () => {
    const ripples = [];
    spawnSonarRadarBurst(ripples, {
        x: 240,
        y: 360,
        frequency: 'low',
        angle: 0.45,
        halfArc: 0.56,
        maxRadius: 560,
        speed: 520,
    });
    const flashes = ripples.filter((r) => r.kind === 'origin_flash');
    const fullRings = ripples.filter((r) => r.kind === 'radar_ring');
    const sectorCrests = ripples.filter((r) => r.kind === 'directional_ripple');
    assert.equal(flashes.length, 1, 'Should spawn 1 origin transducer flash');
    assert.equal(fullRings.length, 2, 'Should spawn 2 full-360° expanding radar rings');
    assert.equal(sectorCrests.length, 3, 'Should spawn 3 staggered directional glowing ripple crests');
    assert.ok(fullRings.every((r) => r.halfArc === Math.PI && r.tone === 'low'));
    assert.ok(sectorCrests.every((r) => r.halfArc < Math.PI && r.angle === 0.45 && r.tone === 'low'));
    assert.ok(sectorCrests[0].delay < sectorCrests[1].delay && sectorCrests[1].delay < sectorCrests[2].delay, 'Directional ripple crests should be staggered in time');
});
test('Omni sonar burst spawns origin flash and 3 staggered 360° glowing radar rings', () => {
    const ripples = [];
    spawnSonarRadarBurst(ripples, {
        x: 400,
        y: 300,
        frequency: 'wide',
        angle: 0,
        halfArc: Math.PI,
        maxRadius: 430,
        speed: 450,
    });
    assert.equal(ripples.filter((r) => r.kind === 'origin_flash').length, 1);
    assert.equal(ripples.filter((r) => r.kind === 'radar_ring').length, 3);
    assert.equal(ripples.filter((r) => r.kind === 'directional_ripple').length, 0);
});
test('stepRadarRipples expands active rings monotonically, respects delays, fades alpha, and prunes expired rings', () => {
    const ripples = [];
    spawnSonarRadarBurst(ripples, {
        x: 100,
        y: 200,
        frequency: 'high',
        angle: -0.3,
        halfArc: 0.44,
        maxRadius: 620,
        speed: 620,
    });
    const leadCrest = ripples.find((r) => r.kind === 'directional_ripple' && r.ringIndex === 0);
    const delayedCrest = ripples.find((r) => r.kind === 'directional_ripple' && r.ringIndex === 2);
    // Step 0.05s: lead crest expands immediately while delayed crest is still waiting
    stepRadarRipples(ripples, 0.05);
    assert.ok(leadCrest.radius > leadCrest.startRadius, 'Lead crest must expand immediately');
    assert.ok(leadCrest.alpha > 0, 'Lead crest must be visible');
    assert.equal(delayedCrest.radius, delayedCrest.startRadius, 'Delayed crest waits for its stagger delay');
    assert.equal(delayedCrest.alpha, 0);
    const midRadius = leadCrest.radius;
    // Step another 0.25s: both crests expand, lead crest stays ahead
    stepRadarRipples(ripples, 0.25);
    assert.ok(leadCrest.radius > midRadius, 'Lead crest radius must increase monotonically');
    assert.ok(delayedCrest.radius > delayedCrest.startRadius, 'Delayed crest must launch once delay elapses');
    assert.ok(leadCrest.radius > delayedCrest.radius, 'Lead crest must stay ahead of trailing crest');
    // Step past all lifetimes -> all ripples expire cleanly
    for (let i = 0; i < 60; i++) {
        stepRadarRipples(ripples, 0.05);
    }
    assert.equal(ripples.length, 0, 'Expired ripples must be pruned cleanly');
});
test('Contact echo ripples spawn dual concentric rings and respect MAX_RADAR_RIPPLES cap', () => {
    const ripples = [];
    spawnSonarContactEcho(ripples, 512, 340, 'beacon', 'high');
    assert.equal(ripples.length, 2);
    assert.equal(ripples[0].tone, 'high');
    assert.equal(ripples[0].kind, 'contact_echo');
    assert.ok(ripples[1].delay > 0);
    for (let i = 0; i < 40; i++) {
        spawnSonarContactEcho(ripples, 100 + i, 200, 'hazard');
    }
    assert.ok(ripples.length <= MAX_RADAR_RIPPLES, 'Ripple pool must remain strictly bounded');
});
test('stepWorld directional sonar pulse populates WorldState.radarRipples and emits contact echoes on sweep', async () => {
    const { createWorld, stepWorld } = await import('./physics.js');
    const world = createWorld(0);
    const cap = world.capsules[0];
    const beacon = world.encryptedBeacons[0];
    const aimAngle = beacon ? Math.atan2(beacon.y - cap.y, beacon.x - cap.x) : 0.35;
    assert.equal(world.radarRipples.length, 0);
    stepWorld(world, {
        inflate: false,
        flood: false,
        trimLeft: false,
        trimRight: false,
        neutralize: false,
        switchPodPressed: false,
        selectSlot: 0,
        sonarPressed: true,
        sonarFrequency: 'low',
        sonarAimAngle: aimAngle,
    }, 1 / 60);
    assert.ok(world.radarRipples.some((r) => r.kind === 'origin_flash'), 'Triggering directional sonar must spawn origin_flash');
    assert.ok(world.radarRipples.some((r) => r.kind === 'radar_ring' && r.tone === 'low'), 'Triggering directional sonar must spawn 360° expanding radar rings');
    assert.ok(world.radarRipples.some((r) => r.kind === 'directional_ripple' && r.tone === 'low'), 'Triggering directional sonar must spawn glowing directional ripple crests');
    // Advance simulation as wave sweeps across Level 1 hidden contacts
    let sawContactEcho = false;
    for (let i = 0; i < 90; i++) {
        stepWorld(world, {
            inflate: false,
            flood: false,
            trimLeft: false,
            trimRight: false,
            neutralize: false,
            switchPodPressed: false,
            selectSlot: 0,
            sonarPressed: false,
            sonarFrequency: 'low',
            sonarAimAngle: aimAngle,
        }, 1 / 60);
        if (world.radarRipples.some((r) => r.kind === 'contact_echo')) {
            sawContactEcho = true;
        }
    }
    assert.equal(sawContactEcho, true, 'Sweeping hidden contacts must spawn contact_echo glowing ripples');
});
test('sampleHarmonicRippleRadius modulates radial scan wavefront by sonar frequency band', () => {
    const baseR = 240;
    const samplesWide = [];
    const samplesLow = [];
    const samplesHigh = [];
    for (let i = 0; i < 36; i++) {
        const theta = (i / 36) * Math.PI * 2;
        samplesWide.push(sampleHarmonicRippleRadius(baseR, theta, 'wide', 0.5));
        samplesLow.push(sampleHarmonicRippleRadius(baseR, theta, 'low', 0.5));
        samplesHigh.push(sampleHarmonicRippleRadius(baseR, theta, 'high', 0.5));
    }
    const maxDevLow = Math.max(...samplesLow.map((r) => Math.abs(r - baseR)));
    const maxDevHigh = Math.max(...samplesHigh.map((r) => Math.abs(r - baseR)));
    const maxDevWide = Math.max(...samplesWide.map((r) => Math.abs(r - baseR)));
    assert.ok(maxDevLow > maxDevHigh, 'Low frequency harmonic ripple should have broader radial amplitude than high frequency');
    assert.ok(maxDevWide > 1 && maxDevHigh > 1, 'All frequency bands should produce non-trivial radial waveform undulation');
    assert.equal(sampleHarmonicRippleRadius(2, 0.5, 'wide', 0), 2, 'Tiny origin radii should remain unmodulated');
});
test('spawnHolographicEcho and stepHolographicEchoes track distance, shimmer, decay, prune, and enforce cap', () => {
    const echoes = [];
    const first = spawnHolographicEcho(echoes, {
        x: 400,
        y: 300,
        originX: 100,
        originY: 300,
        shape: 'hex',
        radius: 26,
        tone: 'hazard',
        frequency: 'low',
        label: 'MINE · HIDDEN',
        duration: 1.5,
        isHiddenContact: true,
    });
    assert.equal(echoes.length, 1);
    assert.equal(first.distanceMeters, Math.round(300 * 0.14));
    assert.equal(first.echoWaveCount, 3);
    stepHolographicEchoes(echoes, 0.4);
    assert.ok(first.age > 0.39);
    assert.ok(first.alpha > 0 && first.alpha < 1, 'Echo alpha should decay smoothly over its lifetime');
    assert.ok(first.flicker > 0.5 && first.flicker <= 1, 'Holographic flicker stays in valid visual shimmer band');
    for (let i = 0; i < 40; i++) {
        stepHolographicEchoes(echoes, 0.05);
    }
    assert.equal(echoes.length, 0, 'Expired holographic echoes must be pruned');
    for (let i = 0; i < MAX_HOLOGRAPHIC_ECHOES + 12; i++) {
        spawnHolographicEcho(echoes, {
            x: 200 + i * 5,
            y: 250,
            originX: 100,
            originY: 250,
            shape: 'ring',
            tone: 'structure',
            frequency: 'wide',
            label: 'BUOY',
        });
    }
    assert.equal(echoes.length, MAX_HOLOGRAPHIC_ECHOES, 'Holographic echo pool must enforce MAX_HOLOGRAPHIC_ECHOES cap');
});
test('stepWorld sonar pulse spawns deduplicated glowing holographic echoes for swept contacts', async () => {
    const { createWorld, stepWorld } = await import('./physics.js');
    const world = createWorld(0);
    assert.equal(world.holographicEchoes.length, 0);
    stepWorld(world, {
        inflate: false,
        flood: false,
        trimLeft: false,
        trimRight: false,
        neutralize: false,
        switchPodPressed: false,
        selectSlot: 0,
        sonarPressed: true,
        sonarFrequency: 'wide',
        sonarAimAngle: 0.3,
    }, 1 / 60);
    let maxEchoCount = 0;
    for (let i = 0; i < 75; i++) {
        stepWorld(world, {
            inflate: false,
            flood: false,
            trimLeft: false,
            trimRight: false,
            neutralize: false,
            switchPodPressed: false,
            selectSlot: 0,
            sonarPressed: false,
            sonarFrequency: 'wide',
            sonarAimAngle: 0.3,
        }, 1 / 60);
        maxEchoCount = Math.max(maxEchoCount, world.holographicEchoes.length);
    }
    assert.ok(maxEchoCount >= 2, `Expected multiple glowing holographic echoes on Level 1 omni sweep, got ${maxEchoCount}`);
    assert.equal(new Set(world.sonarEchoHitIds).size, world.sonarEchoHitIds.length, 'Each swept entity should emit at most one holographic echo per sonar pulse');
});
test('computeSonarDistortionBands produces radial crest and trough refraction bands for active sonar waves', () => {
    const inactiveBands = computeSonarDistortionBands({
        active: false,
        x: 200,
        y: 200,
        radius: 180,
        prevRadius: 170,
        maxRadius: 760,
        speed: 580,
        alpha: 0.8,
        frequency: 'wide',
        angle: 0,
        halfArc: Math.PI,
        sweepPhase: 0.25,
        hitsCount: 0,
    });
    assert.equal(inactiveBands.length, 0);
    const omniBands = computeSonarDistortionBands({
        active: true,
        x: 300,
        y: 250,
        radius: 160,
        prevRadius: 150,
        maxRadius: 760,
        speed: 580,
        alpha: 0.85,
        frequency: 'wide',
        angle: 0,
        halfArc: Math.PI,
        sweepPhase: 0.21,
        hitsCount: 0,
    });
    assert.equal(omniBands.length, 2, 'Active sonar beyond 54px should emit crest + trough distortion bands');
    assert.ok(omniBands[0].isCrest && omniBands[0].scaleFactor > 1, 'Lead band should expand radially');
    assert.ok(!omniBands[1].isCrest && omniBands[1].scaleFactor < 1, 'Trailing band should counter-refract');
    assert.equal(omniBands[0].startAngle, 0);
    assert.equal(omniBands[0].endAngle, Math.PI * 2);
    const dirBands = computeSonarDistortionBands({
        active: true,
        x: 300,
        y: 250,
        radius: 220,
        prevRadius: 210,
        maxRadius: 820,
        speed: 640,
        alpha: 0.7,
        frequency: 'low',
        angle: 0.5,
        halfArc: 0.56,
        sweepPhase: 0.27,
        hitsCount: 0,
    });
    assert.equal(dirBands.length, 2);
    assert.ok(Math.abs(dirBands[0].startAngle - (0.5 - 0.56)) < 1e-6);
    assert.ok(Math.abs(dirBands[0].endAngle - (0.5 + 0.56)) < 1e-6);
});
test('spawnHazardEchoFlash spawns staggered primary and shockwave hazard_flash rings and stepWorld emits them on swept hazards', async () => {
    const ripples = [];
    spawnHazardEchoFlash(ripples, 420, 280, 20, true);
    assert.equal(ripples.length, 2);
    assert.ok(ripples.every((r) => r.kind === 'hazard_flash' && r.tone === 'hazard'));
    assert.equal(ripples[0].delay, 0);
    assert.ok(ripples[1].delay > 0);
    assert.ok(ripples[1].maxRadius > ripples[0].maxRadius);
    const { createWorld, stepWorld } = await import('./physics.js');
    const world = createWorld(0);
    stepWorld(world, {
        inflate: false,
        flood: false,
        trimLeft: false,
        trimRight: false,
        neutralize: false,
        switchPodPressed: false,
        selectSlot: 0,
        sonarPressed: true,
        sonarFrequency: 'wide',
        sonarAimAngle: 0,
    }, 1 / 60);
    let sawHazardFlash = false;
    for (let i = 0; i < 95; i++) {
        stepWorld(world, {
            inflate: false,
            flood: false,
            trimLeft: false,
            trimRight: false,
            neutralize: false,
            switchPodPressed: false,
            selectSlot: 0,
            sonarPressed: false,
            sonarFrequency: 'wide',
            sonarAimAngle: 0,
        }, 1 / 60);
        if (world.radarRipples.some((r) => r.kind === 'hazard_flash')) {
            sawHazardFlash = true;
        }
    }
    assert.equal(sawHazardFlash, true, 'Sonar sweep across marine hazards should emit hazard_flash echo animations');
});

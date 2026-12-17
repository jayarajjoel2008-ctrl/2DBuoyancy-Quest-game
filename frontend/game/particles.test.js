import assert from 'node:assert/strict';
import test from 'node:test';
import { applyParticlePreset, DEFAULT_PARTICLE_CONFIG, sanitizeParticleConfig, } from './particleConfig.js';
import { ParticlePool } from './particles.js';
test('sanitizeParticleConfig clamps numeric ranges and rejects invalid styles', () => {
    const sanitized = sanitizeParticleConfig({
        preset: 'invalid-preset',
        bubbleDensity: 99,
        bubbleSize: 0.05,
        bubbleStyle: 'neon-slime',
        ventIntensity: -5,
        ventStyle: 'vortex',
        sparkIntensity: 4.5,
        sparkStyle: 'plasma',
        glowStrength: -1,
        trailLength: 10,
    });
    assert.equal(sanitized.preset, 'custom');
    assert.equal(sanitized.bubbleDensity, 2.0);
    assert.equal(sanitized.bubbleSize, 0.6);
    assert.equal(sanitized.bubbleStyle, DEFAULT_PARTICLE_CONFIG.bubbleStyle);
    assert.equal(sanitized.ventIntensity, 0.3);
    assert.equal(sanitized.ventStyle, 'vortex');
    assert.equal(sanitized.sparkIntensity, 2.0);
    assert.equal(sanitized.sparkStyle, 'plasma');
    assert.equal(sanitized.glowStrength, 0);
    assert.equal(sanitized.trailLength, 2.0);
});
test('applyParticlePreset produces distinct presets for hydro, biolum, thermal, and minimal', () => {
    const hydro = applyParticlePreset('hydro');
    const biolum = applyParticlePreset('biolum');
    const thermal = applyParticlePreset('thermal');
    const minimal = applyParticlePreset('minimal');
    assert.equal(hydro.bubbleStyle, 'glass');
    assert.equal(biolum.bubbleStyle, 'iridescent');
    assert.equal(biolum.ventStyle, 'vortex');
    assert.equal(biolum.sparkStyle, 'plasma');
    assert.equal(thermal.bubbleStyle, 'foam');
    assert.equal(thermal.ventStyle, 'mist');
    assert.equal(thermal.sparkStyle, 'ember');
    assert.ok(minimal.bubbleDensity < hydro.bubbleDensity);
    assert.ok(minimal.glowStrength < biolum.glowStrength);
});
test('ParticlePool emits pressurized ballast jets on inflate and flood mist on flood', () => {
    const pool = new ParticlePool(120, applyParticlePreset('hydro'));
    pool.emitBallastVent(300, 320, 22, -1, 0, 0);
    assert.ok(pool.countByKind('ballast_jet') >= 1, 'Expected ballast_jet particles on inflate');
    pool.clear();
    pool.emitBallastVent(300, 320, 22, 1, 0, 0);
    assert.ok(pool.countByKind('flood_mist') >= 1, 'Expected flood_mist particles on flood');
});
test('ParticlePool scales hazard spark counts and spawns plasma arc bolts + sizzle bubbles', () => {
    const lowPool = new ParticlePool(200, {
        ...DEFAULT_PARTICLE_CONFIG,
        sparkIntensity: 0.4,
        sparkStyle: 'welding',
    });
    lowPool.emitHazardSparks(400, 400, 'mine', 1);
    const lowSparks = lowPool.countByKind('spark');
    const highPool = new ParticlePool(200, {
        ...DEFAULT_PARTICLE_CONFIG,
        sparkIntensity: 1.8,
        sparkStyle: 'plasma',
    });
    highPool.emitHazardSparks(400, 400, 'mine', 1);
    const highSparks = highPool.countByKind('spark');
    const arcBolts = highPool.countByKind('arc_bolt');
    const sizzles = highPool.countByKind('sizzle_bubble');
    assert.ok(highSparks > lowSparks, `Expected ${highSparks} > ${lowSparks}`);
    assert.ok(arcBolts >= 2, `Expected plasma arc_bolt particles, got ${arcBolts}`);
    assert.ok(sizzles >= 2, `Expected sizzle_bubble particles, got ${sizzles}`);
});
test('Rising bubbles crossing water surface spawn pop_ring and respect ring buffer capacity', () => {
    const pool = new ParticlePool(40, applyParticlePreset('hydro'));
    // Emit a large bubble just below the water surface rising upward
    for (let i = 0; i < 12; i++) {
        pool.emitBubble(200 + i * 10, 124, 0, -140, 4.0, 2.0);
    }
    pool.update(0.05, 120);
    assert.ok(pool.countByKind('pop_ring') >= 1, 'Expected rising bubbles popping at water surface to emit pop_ring');
    // Stress ring buffer beyond capacity — never grows past capacity
    for (let i = 0; i < 150; i++) {
        pool.emitBubble(100, 300, 0, -40, 2.5, 1.5);
    }
    assert.equal(pool.items.length, 40);
    assert.ok(pool.activeCount() <= 40);
});

test('Hull leak particle bursts originate at the breach and scale with leak severity', () => {
    const pool = new ParticlePool(32);
    pool.emitHullLeak(420, 360, 1.5);
    const activeLeaks = pool.items.filter((particle) => particle.active);
    assert.equal(activeLeaks.length, 5);
    assert.ok(activeLeaks.every((particle) => particle.kind === 'bubble'));
    assert.ok(activeLeaks.every((particle) => Math.abs(particle.x - 420) < 20));
    assert.ok(activeLeaks.every((particle) => Math.abs(particle.y - 360) < 3));
});

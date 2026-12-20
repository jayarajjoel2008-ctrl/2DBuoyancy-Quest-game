import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CLAIM_BURST_COLORS,
    computeMissionFillPercent,
    createClaimBurstParticles,
} from './dailyMissionFxUtils.js';

test('computeMissionFillPercent clamps values safely between 0 and 100', () => {
    assert.equal(computeMissionFillPercent(-0.4), 0);
    assert.equal(computeMissionFillPercent(0), 0);
    assert.equal(computeMissionFillPercent(0.5), 50);
    assert.equal(computeMissionFillPercent(0.666), 67);
    assert.equal(computeMissionFillPercent(1.5), 100);
    assert.equal(computeMissionFillPercent(Number.NaN), 0);
});

test('createClaimBurstParticles generates bounded radial particles with valid palette colors', () => {
    const particles = createClaimBurstParticles(16);
    assert.equal(particles.length, 16);

    const uniqueAngles = new Set(particles.map((p) => `${p.tx}:${p.ty}`));
    assert.equal(uniqueAngles.size, 16, 'Each burst particle should follow a distinct trajectory');

    for (const p of particles) {
        assert.ok(p.tx.endsWith('px'));
        assert.ok(p.ty.endsWith('px'));
        assert.ok(p.sizePx >= 3);
        assert.ok(p.durationMs >= 600);
        assert.ok(CLAIM_BURST_COLORS.includes(p.color));
        assert.ok(p.shape === 'diamond' || p.shape === 'circle');
    }
});

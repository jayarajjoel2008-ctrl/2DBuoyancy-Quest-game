import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BADGE_PARTICLE_PRESETS,
    computeHolographicTilt,
    resolveBadgePalette,
    SKIN_PALETTE_OVERRIDES,
    TIER_PALETTE,
} from './holographicBadgeUtils.js';
test('computeHolographicTilt centers at zero tilt when pointer is in the middle', () => {
    const center = computeHolographicTilt(0.5, 0.5, 10);
    assert.equal(center.rotateXDeg, 0);
    assert.equal(center.rotateYDeg, 0);
    assert.equal(center.foilXPercent, 50);
    assert.equal(center.foilYPercent, 50);
});
test('computeHolographicTilt clamps out-of-bounds pointer offsets and respects maxTiltDeg', () => {
    const topLeft = computeHolographicTilt(-0.4, -0.2, 8);
    assert.equal(topLeft.rotateXDeg, 8);
    assert.equal(topLeft.rotateYDeg, -8);
    assert.equal(topLeft.foilXPercent, 0);
    assert.equal(topLeft.foilYPercent, 0);
    const bottomRight = computeHolographicTilt(1.8, 1.5, 8);
    assert.equal(bottomRight.rotateXDeg, -8);
    assert.equal(bottomRight.rotateYDeg, 8);
    assert.equal(bottomRight.foilXPercent, 100);
    assert.equal(bottomRight.foilYPercent, 100);
});
test('TIER_PALETTE defines holographic foil stops and particle colors for every trophy tier', () => {
    const tiers = ['bronze', 'silver', 'gold', 'abyssal'];
    for (const tier of tiers) {
        const pal = TIER_PALETTE[tier];
        assert.ok(pal.glow.startsWith('rgba('));
        assert.ok(pal.glowSecondary.startsWith('rgba('));
        assert.equal(pal.particleColors.length, 3);
        assert.equal(pal.foilStops.length, 4);
        assert.ok(pal.equippedBorder.includes('border-'));
        assert.ok(pal.equippedSurface.includes('bg-'));
    }
});
test('BADGE_PARTICLE_PRESETS provides staggered particles for compact and card densities', () => {
    assert.ok(BADGE_PARTICLE_PRESETS.compact.length >= 6);
    assert.ok(BADGE_PARTICLE_PRESETS.card.length >= 8);
    for (const preset of [...BADGE_PARTICLE_PRESETS.compact, ...BADGE_PARTICLE_PRESETS.card]) {
        assert.ok(preset.sizePx > 0);
        assert.ok(preset.durationSec > 0);
        assert.ok(preset.colorIndex >= 0 && preset.colorIndex <= 2);
    }
});

test('resolveBadgePalette applies rare pilot badge skin overrides and falls back to tier palette', () => {
    for (const skinId of Object.keys(SKIN_PALETTE_OVERRIDES)) {
        const pal = resolveBadgePalette('bronze', skinId);
        assert.equal(pal.stroke, SKIN_PALETTE_OVERRIDES[skinId].stroke);
        assert.equal(pal.foilStops.length, 4);
        assert.equal(pal.particleColors.length, 3);
    }
    const standard = resolveBadgePalette('gold', 'skin-standard');
    assert.equal(standard.stroke, TIER_PALETTE.gold.stroke);
});

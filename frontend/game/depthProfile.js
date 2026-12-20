import { WORLD_HEIGHT, WORLD_WIDTH } from './types.js';

function clamp(val, min, max) {
    if (typeof val !== 'number' || !Number.isFinite(val))
        return min;
    return Math.max(min, Math.min(max, val));
}

export const PRESSURE_TIERS = [
    { id: 'surface', label: 'SURFACE', minAtm: 1.0, maxAtm: 2.0 },
    { id: 'pelagic', label: 'PELAGIC', minAtm: 2.0, maxAtm: 4.5 },
    { id: 'twilight', label: 'TWILIGHT', minAtm: 4.5, maxAtm: 9.0 },
    { id: 'abyssal', label: 'ABYSSAL', minAtm: 9.0, maxAtm: Number.POSITIVE_INFINITY },
];

/**
 * Computes normalized [0..1] vertical bands for each hydrostatic pressure tier
 * given the level's water surface, depth scale, and fluid density.
 */
export function computePressureTierBands(input) {
    const levelNumber = Math.max(1, Math.round(input?.levelNumber ?? 1));
    const maxDepthMeters = 45 + (levelNumber - 1) * 26;
    const fluidDensity = clamp(input?.waterDensity ?? 1.0, 0.72, 1.45);
    const maxAtm = 1 + (maxDepthMeters / 10) * fluidDensity;

    const atmToRatio = (atm) => {
        if (!Number.isFinite(atm))
            return 1;
        if (atm <= 1)
            return 0;
        const meters = ((atm - 1) * 10) / fluidDensity;
        return clamp(meters / maxDepthMeters, 0, 1);
    };

    return PRESSURE_TIERS.map((tier) => {
        const startRatio = Number(atmToRatio(tier.minAtm).toFixed(4));
        const endRatio = Number(atmToRatio(tier.maxAtm).toFixed(4));
        return {
            id: tier.id,
            label: tier.label,
            minAtm: tier.minAtm,
            maxAtm: tier.maxAtm,
            startRatio,
            endRatio,
            visible: endRatio > startRatio + 0.005,
        };
    }).concat([]);
    // Note: maxAtm returned via separate helper if needed
}

export function computeMaxLevelAtm(levelNumber, waterDensity = 1.0) {
    const safeLvl = Math.max(1, Math.round(levelNumber || 1));
    const maxDepthMeters = 45 + (safeLvl - 1) * 26;
    const fluidDensity = clamp(waterDensity, 0.72, 1.45);
    return Number((1 + (maxDepthMeters / 10) * fluidDensity).toFixed(2));
}

/**
 * Builds a lightweight real-time depth profile snapshot containing dynamic pressure
 * tier bands, capsule & dock positions, and live trench hazard coordinates.
 */
export function buildDepthProfileSnapshot(world, pressureState) {
    const level = world.level;
    const surfaceY = clamp(level.waterSurfaceY ?? 96, 0, WORLD_HEIGHT - 80);
    const depthSpan = Math.max(100, WORLD_HEIGHT - surfaceY);
    const toDepthRatio = (y) => Number(clamp((y - surfaceY) / depthSpan, 0, 1).toFixed(4));
    const toXRatio = (x) => Number(clamp(x / WORLD_WIDTH, 0, 1).toFixed(4));

    const activeCap = world.capsules?.[world.activeCapsuleIndex] ?? world.capsules?.[0];
    const capsuleXRatio = activeCap ? toXRatio(activeCap.x) : 0.1;
    const capsuleDepthRatio = clamp(
        pressureState?.depthRatio ?? (activeCap ? toDepthRatio(activeCap.y) : 0),
        0,
        1
    );

    const dock = level.dock ?? { x: WORLD_WIDTH - 140, y: 200, w: 100, h: 100 };
    const dockXRatio = toXRatio(dock.x + dock.w * 0.5);
    const dockDepthRatio = toDepthRatio(dock.y + dock.h * 0.5);

    const levelNumber = Math.max(1, Math.round(level.levelNumber || 1));
    const waterDensity = clamp(level.waterDensity ?? 1.0, 0.72, 1.45);
    const tiers = computePressureTierBands({ levelNumber, waterDensity });
    const maxAtm = computeMaxLevelAtm(levelNumber, waterDensity);

    const mines = (world.mines ?? []).map((m) => ({
        id: m.id,
        xRatio: toXRatio(m.x),
        depthRatio: toDepthRatio(m.y),
        revealed: !m.hidden || (m.revealTimer ?? 0) > 0,
        warning: (m.warningPulse ?? 0) > 0.1,
    }));

    const vents = (world.vents ?? []).map((v) => ({
        id: v.id,
        xRatio: toXRatio(v.x),
        topDepthRatio: toDepthRatio(v.y - v.jetHeight),
        bottomDepthRatio: toDepthRatio(v.y),
        phase: v.phase ?? 'dormant',
        revealed: !v.hidden || (v.revealTimer ?? 0) > 0,
    }));

    const spikes = (level.spikes ?? []).map((sp) => ({
        id: sp.id,
        xRatio: toXRatio(sp.x + sp.w * 0.5),
        depthRatio: toDepthRatio(sp.y + sp.h * 0.5),
        revealed: !sp.hidden || (world.spikeRevealTimers?.[sp.id] ?? 0) > 0,
    }));

    const siltZones = (level.lowVisibilityZones ?? []).map((z) => ({
        id: z.id,
        xRatio: toXRatio(z.x),
        widthRatio: Number(clamp(z.w / WORLD_WIDTH, 0, 1).toFixed(4)),
        topDepthRatio: toDepthRatio(z.y),
        bottomDepthRatio: toDepthRatio(z.y + z.h),
    }));

    return {
        maxAtm,
        tiers,
        capsuleXRatio,
        capsuleDepthRatio,
        dockXRatio,
        dockDepthRatio,
        mines,
        vents,
        spikes,
        siltZones,
    };
}

export const CLAIM_BURST_COLORS = ['#FFD166', '#2EE6A6', '#67E8F9', '#FFE58F', '#FF8AA5'];

/**
 * Clamps a mission progress ratio [0..1] to an integer percentage [0..100].
 */
export function computeMissionFillPercent(progressRatio) {
    if (typeof progressRatio !== 'number' || !Number.isFinite(progressRatio)) {
        return 0;
    }
    return Math.round(Math.max(0, Math.min(1, progressRatio)) * 100);
}

/**
 * Generates deterministic radial particle descriptors for celebratory claim bursts.
 */
export function createClaimBurstParticles(count = 16) {
    const safeCount = Math.max(4, Math.min(32, Math.floor(count)));
    const particles = [];

    for (let i = 0; i < safeCount; i++) {
        const baseAngle = (i / safeCount) * Math.PI * 2;
        // Deterministic stagger for organic dispersion
        const angleOffset = ((i % 3) - 1) * 0.16;
        const angle = baseAngle + angleOffset;
        const distance = 34 + (i % 4) * 14;
        const tx = `${(Math.cos(angle) * distance).toFixed(1)}px`;
        const ty = `${(Math.sin(angle) * distance * 0.72 - 6).toFixed(1)}px`;

        particles.push({
            id: i,
            tx,
            ty,
            sizePx: i % 3 === 0 ? 6 : i % 2 === 0 ? 4.5 : 3.5,
            delayMs: (i % 4) * 28,
            durationMs: 680 + (i % 3) * 110,
            rotationDeg: ((i * 53) % 180) - 90,
            color: CLAIM_BURST_COLORS[i % CLAIM_BURST_COLORS.length],
            shape: i % 3 === 0 ? 'diamond' : 'circle',
        });
    }

    return particles;
}

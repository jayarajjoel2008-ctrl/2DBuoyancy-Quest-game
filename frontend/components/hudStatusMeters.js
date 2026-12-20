/**
 * Computes normalized air ratio [0..1] and warning tier for the HUD air reserve meter.
 * - critical: <= 15% remaining (or <= 0 air)
 * - warning:  <= 35% remaining
 * - normal:   > 35% remaining
 */
export function computeAirMeterState(air, maxAir) {
    const safeMax = typeof maxAir === 'number' && Number.isFinite(maxAir) && maxAir > 0 ? maxAir : 0;
    const safeAir = typeof air === 'number' && Number.isFinite(air) ? Math.max(0, air) : 0;
    const ratio = safeMax > 0 ? Math.max(0, Math.min(1, safeAir / safeMax)) : 0;

    let warningLevel = 'normal';
    if (ratio <= 0.15) {
        warningLevel = 'critical';
    }
    else if (ratio <= 0.35) {
        warningLevel = 'warning';
    }

    return {
        ratio,
        percent: Math.round(ratio * 100),
        warningLevel,
    };
}

/**
 * Computes hull integrity warning tier for the HUD hull meter.
 * - critical: <= 1 hull remaining
 * - warning:  damaged below full hull and <= 2 pips or <= 50% max hull
 * - normal:   full hull or above warning thresholds
 */
export function computeHullMeterState(hull, maxHull) {
    const safeMax = typeof maxHull === 'number' && Number.isFinite(maxHull) && maxHull > 0 ? Math.floor(maxHull) : 1;
    const safeHull = typeof hull === 'number' && Number.isFinite(hull) ? Math.max(0, Math.floor(hull)) : 0;

    let warningLevel = 'normal';
    if (safeHull <= 1) {
        warningLevel = 'critical';
    }
    else if (safeHull < safeMax && (safeHull <= 2 || safeHull / safeMax <= 0.5)) {
        warningLevel = 'warning';
    }

    return {
        hull: safeHull,
        maxHull: safeMax,
        ratio: Math.max(0, Math.min(1, safeHull / safeMax)),
        warningLevel,
    };
}

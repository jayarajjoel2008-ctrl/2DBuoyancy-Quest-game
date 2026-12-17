export const HULL_BREACH_LEAK_PRESSURE_ATM = 4.5;
export const EMERGENCY_BULKHEAD_PRESSURE_ATM = 9;
export const BULKHEAD_SEAL_DURATION = 1.5;
export const BULKHEAD_SEAL_COOLDOWN = 1.8;
export const HULL_BREACH_LEAK_INTERVAL = 0.12;

export function createHullSafetyState() {
    return {
        hullBreaches: [],
        nextHullBreachId: 1,
        emergencyBulkhead: {
            state: 'standby',
            remaining: 0,
            progress: 0,
            cooldown: 0,
            pressureAtTrigger: 0,
            sealPulse: 0,
        },
    };
}

export function recordHullBreach(world, x, y, capsuleId, severity = 1) {
    const breach = {
        id: world.nextHullBreachId++,
        x,
        y,
        capsuleId,
        severity: Math.max(0.25, Math.min(1.5, severity)),
        leakAccumulator: 0,
        leaking: false,
        sealing: false,
        sealed: false,
        sealProgress: 0,
    };
    world.hullBreaches.push(breach);
    return breach;
}

export function stepHullSafety(world, pressureAtm, rawDt) {
    const dt = Math.max(0, Math.min(0.05, Number.isFinite(rawDt) ? rawDt : 0));
    const pressure = Number.isFinite(pressureAtm) ? Math.max(1, pressureAtm) : 1;
    const bulkhead = world.emergencyBulkhead;
    const events = [];
    const leakBursts = [];

    bulkhead.cooldown = Math.max(0, bulkhead.cooldown - dt);
    bulkhead.sealPulse = Math.max(0, bulkhead.sealPulse - dt * 1.4);

    const openBreaches = world.hullBreaches.filter((breach) => !breach.sealed);
    if (bulkhead.state !== 'sealing' &&
        pressure >= EMERGENCY_BULKHEAD_PRESSURE_ATM &&
        openBreaches.length > 0 &&
        bulkhead.cooldown <= 0) {
        bulkhead.state = 'sealing';
        bulkhead.remaining = BULKHEAD_SEAL_DURATION;
        bulkhead.progress = 0;
        bulkhead.pressureAtTrigger = pressure;
        for (const breach of openBreaches) {
            breach.sealing = true;
        }
        events.push({
            type: 'bulkhead_sealing',
            x: openBreaches[0].x,
            y: openBreaches[0].y,
            pressureAtm: pressure,
        });
    }

    if (bulkhead.state === 'sealing') {
        bulkhead.remaining = Math.max(0, bulkhead.remaining - dt);
        bulkhead.progress = 1 - bulkhead.remaining / BULKHEAD_SEAL_DURATION;
        for (const breach of openBreaches) {
            breach.sealing = true;
            breach.sealProgress = bulkhead.progress;
        }
        if (bulkhead.remaining <= 0) {
            for (const breach of openBreaches) {
                breach.sealed = true;
                breach.sealing = false;
                breach.leaking = false;
                breach.leakAccumulator = 0;
                breach.sealProgress = 1;
            }
            bulkhead.state = 'sealed';
            bulkhead.cooldown = BULKHEAD_SEAL_COOLDOWN;
            bulkhead.sealPulse = 1;
            events.push({
                type: 'bulkhead_sealed',
                x: openBreaches[0].x,
                y: openBreaches[0].y,
                pressureAtm: pressure,
            });
        }
    }
    else if (bulkhead.state === 'sealed' && bulkhead.cooldown <= 0) {
        bulkhead.state = 'standby';
        bulkhead.progress = 0;
    }

    for (const breach of world.hullBreaches) {
        if (breach.sealed) {
            breach.leaking = false;
            continue;
        }
        breach.leaking = pressure >= HULL_BREACH_LEAK_PRESSURE_ATM;
        if (!breach.leaking) {
            breach.leakAccumulator = Math.min(breach.leakAccumulator, HULL_BREACH_LEAK_INTERVAL);
            continue;
        }
        const pressureGain = 1 + Math.min(2.5, (pressure - HULL_BREACH_LEAK_PRESSURE_ATM) * 0.18);
        const sealFactor = breach.sealing ? Math.max(0.08, 1 - breach.sealProgress * 0.9) : 1;
        breach.leakAccumulator += dt * pressureGain * sealFactor;
        while (breach.leakAccumulator >= HULL_BREACH_LEAK_INTERVAL) {
            breach.leakAccumulator -= HULL_BREACH_LEAK_INTERVAL;
            leakBursts.push({
                x: breach.x,
                y: breach.y,
                severity: breach.severity * pressureGain * sealFactor,
            });
        }
    }

    return { events, leakBursts };
}

import { LEVELS } from './levels.js';
import { WORLD_HEIGHT, WORLD_WIDTH, } from './types.js';
import { getUpgradeModifiers, sanitizeUpgrades } from './upgrades.js';
import { spawnHullStressShockwave, stepHullStressShockwaves } from './pressureFx.js';
import { spawnHazardEchoFlash, spawnHolographicEcho, spawnSonarContactEcho, spawnSonarRadarBurst, stepHolographicEchoes, stepRadarRipples, } from './radarRipples.js';
import { createHullSafetyState, recordHullBreach } from './hullSafety.js';
export const GRAVITY = 420; // px/s^2
export const DENSITY_CHANGE_RATE = 0.56; // rho units per second
export const NEUTRAL_CONVERGE_RATE = 0.95; // rho units per second when locking neutral
export const TRIM_ACCEL = 88; // subtle hydro-fin trim acceleration
export const WATER_DRAG_X = 2.65;
export const WATER_DRAG_Y = 2.45;
export const AIR_DRAG_X = 0.45;
export const AIR_DRAG_Y = 0.25;
export const AIR_DEPLETED_STALL_LIMIT = 4.0; // seconds after 0 air before stall defeat
export const DOCK_HOLD_SECONDS = 0.45;
export const SONAR_COOLDOWN = 2.8; // seconds between active sonar pulses
export const SONAR_MAX_RADIUS = 760; // px acoustic sweep reach
export const SONAR_SPEED = 580; // px/s expanding wavefront speed
export const SONAR_REVEAL_DURATION = 8.0; // seconds hidden targets remain illuminated
export const SONAR_BEAM_REVEAL_DURATION = 11.0; // focused directional beam holds contacts longer
export const EMERGENCY_PURGE_COOLDOWN = 2.5; // seconds between emergency blow-valve activations
export const EMERGENCY_PURGE_ASCENT_VY = -295; // px/s rapid upward surge impulse
export const HAZARD_AIR_DRAIN_COOLDOWN = 1.0;
export const THERMAL_VENT_CONTACT_AIR_DRAIN = 5;
export const WHIRLPOOL_CONTACT_AIR_DRAIN = 4;
export const BUOY_CARGO_CREDITS = 40;
export const CACHE_CARGO_CREDITS = 85;
export function getSonarBandSpec(frequency) {
    if (frequency === 'low') {
        return {
            frequency: 'low',
            khzLabel: '0.6 kHz',
            shortLabel: '0.6k LO',
            maxRadius: 940,
            speed: 620,
            halfArc: 0.56,
            revealDuration: SONAR_BEAM_REVEAL_DURATION,
        };
    }
    if (frequency === 'high') {
        return {
            frequency: 'high',
            khzLabel: '4.2 kHz',
            shortLabel: '4.2k HI',
            maxRadius: 920,
            speed: 660,
            halfArc: 0.48,
            revealDuration: SONAR_BEAM_REVEAL_DURATION,
        };
    }
    return {
        frequency: 'wide',
        khzLabel: '1.2 kHz',
        shortLabel: 'OMNI',
        maxRadius: SONAR_MAX_RADIUS,
        speed: SONAR_SPEED,
        halfArc: Math.PI,
        revealDuration: SONAR_REVEAL_DURATION,
    };
}
export function isPointInSonarCone(originX, originY, targetX, targetY, beamAngle, halfArc) {
    if (halfArc >= Math.PI - 0.01)
        return true;
    const dx = targetX - originX;
    const dy = targetY - originY;
    if (dx * dx + dy * dy <= 38 * 38)
        return true;
    const targetAngle = Math.atan2(dy, dx);
    const diff = Math.abs(Math.atan2(Math.sin(targetAngle - beamAngle), Math.cos(targetAngle - beamAngle)));
    return diff <= halfArc;
}
export function computeInitialCargoCredits(level) {
    if (level.isCustom)
        return 70;
    return level.difficulty === 'hard' ? 120 : 80;
}
export function resolveEmergencyPurgeMode(preferred, cargoCredits, air) {
    if (preferred === 'cargo') {
        if (cargoCredits > 0)
            return 'cargo';
        if (air > 0.5)
            return 'air';
        return null;
    }
    if (air > 0.5)
        return 'air';
    if (cargoCredits > 0)
        return 'cargo';
    return null;
}
export function classifyBuoyancyState(density, waterDensity = 1.0) {
    if (density < waterDensity - 0.06)
        return 'floating';
    if (density > waterDensity + 0.06)
        return 'sinking';
    return 'neutral';
}
export function computeSubmergedFraction(capsuleY, radius, waterSurfaceY) {
    const top = capsuleY - radius;
    const bottom = capsuleY + radius;
    if (bottom <= waterSurfaceY)
        return 0;
    if (top >= waterSurfaceY)
        return 1;
    return Math.max(0, Math.min(1, (bottom - waterSurfaceY) / (2 * radius)));
}
/**
 * Evaluates fluid submersion and local water density.
 * Campaign levels use a single global waterSurfaceY; sandbox levels can place
 * multiple WaterZone rectangles with independent densities (aerated, fresh, brine).
 */
export function computeWaterContact(x, y, radius, level) {
    const zones = level.waterZones;
    if (!zones) {
        return {
            submergedFraction: computeSubmergedFraction(y, radius, level.waterSurfaceY),
            waterDensity: level.waterDensity,
            surfaceY: level.waterSurfaceY,
        };
    }
    if (zones.length === 0) {
        return { submergedFraction: 0, waterDensity: level.waterDensity, surfaceY: WORLD_HEIGHT };
    }
    const top = y - radius;
    const bottom = y + radius;
    const left = x - radius;
    const right = x + radius;
    const boxArea = 4 * radius * radius;
    let totalOverlap = 0;
    let weightedDensity = 0;
    let bestSurfaceY = level.waterSurfaceY;
    let bestZoneOverlap = 0;
    for (const z of zones) {
        const ox = Math.max(0, Math.min(right, z.x + z.w) - Math.max(left, z.x));
        if (ox <= 0)
            continue;
        const oy = Math.max(0, Math.min(bottom, z.y + z.h) - Math.max(top, z.y));
        if (oy <= 0)
            continue;
        const area = ox * oy;
        totalOverlap += area;
        weightedDensity += area * z.density;
        if (area > bestZoneOverlap) {
            bestZoneOverlap = area;
            bestSurfaceY = z.y;
        }
    }
    if (totalOverlap <= 0) {
        return { submergedFraction: 0, waterDensity: level.waterDensity, surfaceY: level.waterSurfaceY };
    }
    return {
        submergedFraction: Math.max(0, Math.min(1, totalOverlap / boxArea)),
        waterDensity: weightedDensity / totalOverlap,
        surfaceY: bestSurfaceY,
    };
}
/**
 * Computes net vertical acceleration (positive = downward, negative = upward)
 * from Archimedes' Principle:
 * F_net = (m - m_displaced) * g => a_y = (1 - (waterDensity * submergedFraction) / density) * g
 */
export function computeBuoyancyAccel(density, submergedFraction, waterDensity = 1.0) {
    const safeDensity = Math.max(0.2, density);
    const buoyantRatio = (waterDensity * submergedFraction) / safeDensity;
    return (1 - buoyantRatio) * GRAVITY;
}
export function getGateRect(gate) {
    return {
        x: gate.x + gate.openOffsetX * gate.openProgress,
        y: gate.y + gate.openOffsetY * gate.openProgress,
        w: gate.w,
        h: gate.h,
    };
}
/**
 * Evaluates a current zone's live bounding box and velocity vector,
 * supporting oscillating spatial movement and periodic tidal reversal.
 */
export function getCurrentState(cur, elapsed, revealTimer = 0) {
    const ampX = cur.moveAmpX ?? 0;
    const ampY = cur.moveAmpY ?? 0;
    const speed = cur.moveSpeed ?? 0;
    const phase = cur.movePhase ?? 0;
    const isMoving = ampX !== 0 || ampY !== 0;
    const x = cur.x + (ampX !== 0 ? Math.sin(elapsed * speed + phase) * ampX : 0);
    const y = cur.y + (ampY !== 0 ? Math.sin(elapsed * speed + phase) * ampY : 0);
    let vx = cur.vx;
    let vy = cur.vy;
    let isReversing = false;
    let reversingSoon = false;
    if (cur.reversePeriod && cur.reversePeriod > 0) {
        const half = cur.reversePeriod * 0.5;
        const cyclePos = ((elapsed + (cur.reversePhase ?? 0)) % cur.reversePeriod + cur.reversePeriod) % cur.reversePeriod;
        const dir = cyclePos < half ? 1 : -1;
        const timeToFlip = cyclePos < half ? half - cyclePos : cur.reversePeriod - cyclePos;
        isReversing = dir < 0;
        reversingSoon = timeToFlip <= 0.85;
        vx = cur.vx * dir;
        vy = cur.vy * dir;
    }
    return {
        id: cur.id,
        x,
        y,
        w: cur.w,
        h: cur.h,
        vx,
        vy,
        label: cur.label,
        hidden: Boolean(cur.hidden),
        revealTimer,
        isMoving,
        isReversing,
        reversingSoon,
        whirlpool: Boolean(cur.whirlpool),
        swirlDirection: cur.swirlDirection ?? 1,
        swirlStrength: cur.swirlStrength ?? 180,
        inwardStrength: cur.inwardStrength ?? 42,
    };
}
export function createWorld(levelIndex, upgrades) {
    const clampedIndex = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
    return createWorldFromConfig(LEVELS[clampedIndex], clampedIndex, upgrades);
}
export function createWorldFromConfig(level, levelIndex = -1, upgrades) {
    const safeUpgrades = sanitizeUpgrades(upgrades);
    const upgradeMods = getUpgradeModifiers(safeUpgrades);
    const effectiveMaxHull = level.maxHull + upgradeMods.bonusHull;
    const effectiveMaxAir = level.maxAir + upgradeMods.bonusAir;
    const capsules = level.capsules.map((cfg) => {
        const contact = computeWaterContact(cfg.x, cfg.y, cfg.radius, level);
        const sub = contact.submergedFraction;
        return {
            ...cfg,
            vx: 0,
            vy: 0,
            density: cfg.initialDensity,
            buoyancyState: classifyBuoyancyState(cfg.initialDensity, contact.waterDensity),
            targetNeutral: false,
            submergedFraction: sub,
            netBuoyancyAccel: computeBuoyancyAccel(cfg.initialDensity, sub, contact.waterDensity),
            inWater: sub > 0.15,
            wasCrossingSurface: sub > 0 && sub < 1,
            scaleX: 1,
            scaleY: 1,
            hitFlashTimer: 0,
            invulnTimer: 0,
            hazardAirDrainUntil: {},
            ventDir: 0,
            tiltAngle: 0,
            dockedProgress: 0,
        };
    });
    const switches = level.switches.map((sw) => ({
        ...sw,
        activated: false,
        depressProgress: 0,
        timeRemaining: 0,
        lastTickSecond: 0,
    }));
    const gates = level.gates.map((g) => ({
        ...g,
        openProgress: 0,
        isOpen: false,
    }));
    const mines = level.mines.map((m) => ({
        ...m,
        x: m.baseX,
        y: m.baseY,
        warningPulse: 0,
        cooldownTimer: 0,
        revealTimer: 0,
    }));
    const vents = level.vents.map((v) => ({
        ...v,
        cycleTime: v.initialOffset,
        phase: 'dormant',
        phaseProgress: 0,
        revealTimer: 0,
    }));
    const buoys = level.buoys.map((b, i) => ({
        ...b,
        collected: false,
        bobPhase: i * 1.4,
    }));
    const secretCaches = (level.secretCaches ?? []).map((c, i) => ({
        ...c,
        revealed: false,
        revealTimer: 0,
        collected: false,
        bobPhase: i * 1.9 + 0.6,
    }));
    const encryptedBeacons = (level.encryptedBeacons ?? []).map((b, i) => ({
        ...b,
        decrypted: false,
        revealTimer: 0,
        hintTimer: 0,
        collected: false,
        bobPhase: i * 2.1 + 1.1,
    }));
    const currentRevealTimers = {};
    for (const cur of level.currents) {
        currentRevealTimers[cur.id] = 0;
    }
    const spikeRevealTimers = {};
    for (const sp of level.spikes ?? []) {
        spikeRevealTimers[sp.id] = 0;
    }
    return {
        levelIndex,
        level,
        elapsed: 0,
        timeRemaining: level.timeLimit,
        hull: effectiveMaxHull,
        maxHull: effectiveMaxHull,
        shield: upgradeMods.maxShield,
        maxShield: upgradeMods.maxShield,
        shieldRechargeTimer: 0,
        shieldRechargeInterval: upgradeMods.shieldRechargeSeconds,
        upgrades: safeUpgrades,
        air: effectiveMaxAir,
        maxAir: effectiveMaxAir,
        airConsumed: 0,
        strictAirCap: level.strictAirCap,
        airDepletedStallTimer: 0,
        score: 0,
        buoysCollected: 0,
        totalBuoys: buoys.length,
        cachesCollected: 0,
        totalCaches: secretCaches.length,
        beaconsCollected: 0,
        totalBeacons: encryptedBeacons.length,
        beaconCreditsCollected: 0,
        activeCapsuleIndex: 0,
        capsules,
        switches,
        gates,
        mines,
        vents,
        buoys,
        secretCaches,
        encryptedBeacons,
        sonar: {
            active: false,
            x: capsules[0]?.x ?? WORLD_WIDTH * 0.5,
            y: capsules[0]?.y ?? WORLD_HEIGHT * 0.5,
            radius: 0,
            prevRadius: 0,
            maxRadius: SONAR_MAX_RADIUS,
            speed: SONAR_SPEED,
            alpha: 0,
            hitsCount: 0,
            frequency: 'wide',
            angle: 0.35,
            halfArc: Math.PI,
            sweepPhase: 0,
        },
        radarRipples: [],
        holographicEchoes: [],
        sonarEchoHitIds: [],
        sonarFrequency: 'wide',
        sonarAimAngle: 0.35,
        sonarCooldown: 0,
        sonarMaxCooldown: SONAR_COOLDOWN,
        cargoCredits: computeInitialCargoCredits(level),
        cargoCreditsJettisoned: 0,
        emergencyPurgeCount: 0,
        emergencyPurgeCooldown: 0,
        emergencyPurgeMaxCooldown: EMERGENCY_PURGE_COOLDOWN,
        emergencyAscentTimer: 0,
        currentRevealTimers,
        spikeRevealTimers,
        outcome: 'ongoing',
        defeatReason: null,
        scoreBreakdown: null,
        hitstopTimer: 0,
        shakeTrauma: 0,
        damageVignette: 0,
        hullShockwaves: [],
        ...createHullSafetyState(),
        impactChromaticPulse: 0,
        events: [],
    };
}
export function calculateVictoryScore(world) {
    const baseClear = 850 + world.level.levelNumber * 165;
    const timeBonus = Math.round(Math.max(0, world.timeRemaining) * 20);
    const hullBonus = world.hull * 250;
    const airMultiplier = world.level.difficulty === 'hard'
        ? 18 + Math.max(0, world.level.levelNumber - 4) * 2
        : 6;
    const airBonus = Math.round(Math.max(0, world.air) * airMultiplier);
    const buoyBonus = world.buoys.reduce((acc, b) => acc + (b.collected ? b.points : 0), 0);
    const cacheBonus = world.secretCaches.reduce((acc, c) => acc + (c.collected ? c.points : 0), 0) +
        world.encryptedBeacons.reduce((acc, b) => acc + (b.collected ? b.points : 0), 0);
    const total = baseClear + timeBonus + hullBonus + airBonus + buoyBonus + cacheBonus;
    return { baseClear, timeBonus, hullBonus, airBonus, buoyBonus, cacheBonus, total };
}
function distancePointToRect(px, py, rect) {
    const nearestX = Math.max(rect.x, Math.min(px, rect.x + rect.w));
    const nearestY = Math.max(rect.y, Math.min(py, rect.y + rect.h));
    return Math.hypot(px - nearestX, py - nearestY);
}
function circleIntersectsRect(cx, cy, r, rect) {
    const nearestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const nearestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    const dx = cx - nearestX;
    const dy = cy - nearestY;
    return dx * dx + dy * dy < r * r;
}
function resolveCircleRect(cap, rect) {
    const nearestX = Math.max(rect.x, Math.min(cap.x, rect.x + rect.w));
    const nearestY = Math.max(rect.y, Math.min(cap.y, rect.y + rect.h));
    const dx = cap.x - nearestX;
    const dy = cap.y - nearestY;
    const distSq = dx * dx + dy * dy;
    if (distSq >= cap.radius * cap.radius) {
        return { hit: false, impactSpeed: 0, hitX: 0, hitY: 0 };
    }
    const dist = Math.sqrt(distSq);
    let nx = 0;
    let ny = 0;
    let overlap = 0;
    if (dist > 0.0001) {
        nx = dx / dist;
        ny = dy / dist;
        overlap = cap.radius - dist;
    }
    else {
        // Center is inside rect — push out along shallowest axis
        const leftPen = cap.x - rect.x;
        const rightPen = rect.x + rect.w - cap.x;
        const topPen = cap.y - rect.y;
        const botPen = rect.y + rect.h - cap.y;
        const minPen = Math.min(leftPen, rightPen, topPen, botPen);
        if (minPen === leftPen) {
            nx = -1;
            overlap = leftPen + cap.radius;
        }
        else if (minPen === rightPen) {
            nx = 1;
            overlap = rightPen + cap.radius;
        }
        else if (minPen === topPen) {
            ny = -1;
            overlap = topPen + cap.radius;
        }
        else {
            ny = 1;
            overlap = botPen + cap.radius;
        }
    }
    cap.x += nx * overlap;
    cap.y += ny * overlap;
    const velAlongNormal = cap.vx * nx + cap.vy * ny;
    let impactSpeed = 0;
    if (velAlongNormal < 0) {
        impactSpeed = -velAlongNormal;
        const restitution = 0.28;
        cap.vx -= (1 + restitution) * velAlongNormal * nx;
        cap.vy -= (1 + restitution) * velAlongNormal * ny;
    }
    return { hit: true, impactSpeed, hitX: nearestX, hitY: nearestY };
}
function drainAirFromHazard(world, cap, hazardId, amount, hazardKind) {
    if (world.air <= 0)
        return 0;
    const cooldowns = cap.hazardAirDrainUntil;
    if ((cooldowns[hazardId] ?? 0) > world.elapsed)
        return 0;
    const drained = Math.min(world.air, amount);
    if (drained <= 0)
        return 0;
    world.air = Math.max(0, world.air - drained);
    world.airConsumed += drained;
    cooldowns[hazardId] = world.elapsed + HAZARD_AIR_DRAIN_COOLDOWN;
    world.events.push({
        type: 'hazard_air_drain',
        hazardKind,
        amount: drained,
        x: cap.x,
        y: cap.y,
    });
    return drained;
}
function applyHullDamage(world, cap, knockX, knockY, eventType, hitX, hitY) {
    if (cap.invulnTimer > 0 || world.outcome !== 'ongoing')
        return;
    // Hydrostatic Pressure Shield absorbs hazard hits before hull plating takes damage
    if (world.shield > 0) {
        world.shield = Math.max(0, world.shield - 1);
        world.shieldRechargeTimer = 0;
        cap.invulnTimer = 0.95;
        cap.hitFlashTimer = 0.1;
        cap.vx += knockX * 0.65;
        cap.vy += knockY * 0.65;
        cap.scaleX = 1.16;
        cap.scaleY = 0.86;
        world.hitstopTimer = 0.04;
        world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.36);
        world.impactChromaticPulse = Math.max(world.impactChromaticPulse, 0.68);
        spawnHullStressShockwave(world.hullShockwaves, {
            kind: 'shield_impact',
            x: hitX,
            y: hitY,
            intensity: 0.78,
        });
        world.events.push({ type: 'shield_hit', x: hitX, y: hitY, intensity: 1 });
        return;
    }
    world.shieldRechargeTimer = 0;
    world.hull = Math.max(0, world.hull - 1);
    cap.invulnTimer = 1.05;
    cap.hitFlashTimer = 0.14;
    cap.vx += knockX;
    cap.vy += knockY;
    cap.scaleX = 1.28;
    cap.scaleY = 0.74;
    world.hitstopTimer = 0.055;
    world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.65);
    world.damageVignette = 0.85;
    const shockIntensity = world.hull <= 1 ? 1.18 : 1.0;
    world.impactChromaticPulse = Math.min(1, Math.max(world.impactChromaticPulse, 0.95 * shockIntensity));
    spawnHullStressShockwave(world.hullShockwaves, {
        kind: 'hull_damage',
        x: hitX,
        y: hitY,
        intensity: shockIntensity,
    });
    const breach = recordHullBreach(world, hitX, hitY, cap.id, shockIntensity);
    world.events.push({
        type: 'hull_breach',
        x: breach.x,
        y: breach.y,
        breachId: breach.id,
    });
    world.events.push({ type: eventType, x: hitX, y: hitY, intensity: 1 });
    if (world.hull <= 0) {
        world.outcome = 'defeat';
        world.defeatReason = 'hull';
        world.events.push({ type: 'defeat', x: cap.x, y: cap.y, intensity: 1 });
    }
}
export function stepWorld(world, input, rawDt, ambientOnly = false) {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    world.events = [];
    // Visual timers always tick in real dt
    world.shakeTrauma = Math.max(0, world.shakeTrauma - dt * 1.9);
    world.damageVignette = Math.max(0, world.damageVignette - dt * 2.2);
    world.impactChromaticPulse = Math.max(0, world.impactChromaticPulse - dt * 1.85);
    stepHullStressShockwaves(world.hullShockwaves, dt);
    for (const cap of world.capsules) {
        cap.hitFlashTimer = Math.max(0, cap.hitFlashTimer - dt);
        cap.scaleX += (1 - cap.scaleX) * Math.min(1, dt * 12);
        cap.scaleY += (1 - cap.scaleY) * Math.min(1, dt * 12);
    }
    if (world.hitstopTimer > 0) {
        world.hitstopTimer = Math.max(0, world.hitstopTimer - dt);
        return;
    }
    world.elapsed += dt;
    // Update patrolling mines
    for (const mine of world.mines) {
        mine.cooldownTimer = Math.max(0, mine.cooldownTimer - dt);
        mine.x = mine.baseX + Math.sin(world.elapsed * mine.patrolSpeed + mine.patrolPhase) * mine.patrolAmpX;
        mine.y = mine.baseY + Math.sin(world.elapsed * mine.patrolSpeed + mine.patrolPhase) * mine.patrolAmpY;
    }
    // Update cycling thermal vents
    for (const vent of world.vents) {
        const totalCycle = vent.dormantDuration + vent.telegraphDuration + vent.activeDuration;
        vent.cycleTime = (vent.cycleTime + dt) % totalCycle;
        if (vent.cycleTime < vent.dormantDuration) {
            vent.phase = 'dormant';
            vent.phaseProgress = vent.cycleTime / vent.dormantDuration;
        }
        else if (vent.cycleTime < vent.dormantDuration + vent.telegraphDuration) {
            vent.phase = 'telegraph';
            vent.phaseProgress = (vent.cycleTime - vent.dormantDuration) / vent.telegraphDuration;
        }
        else {
            vent.phase = 'active';
            vent.phaseProgress =
                (vent.cycleTime - vent.dormantDuration - vent.telegraphDuration) / vent.activeDuration;
        }
    }
    // Update bonus buoy & secret cache bobbing
    for (const buoy of world.buoys) {
        buoy.bobPhase += dt * 2.4;
    }
    for (const cache of world.secretCaches) {
        cache.bobPhase += dt * 2.1;
    }
    for (const beacon of world.encryptedBeacons) {
        beacon.bobPhase += dt * 2.5;
    }
    if (ambientOnly || world.outcome !== 'ongoing') {
        // Gentle ambient bobbing for Title Screen live showcase
        if (ambientOnly) {
            for (let i = 0; i < world.capsules.length; i++) {
                const cap = world.capsules[i];
                const home = world.level.capsules[i];
                cap.y = home.y + Math.sin(world.elapsed * 1.8 + i * 1.3) * 10;
                cap.x = home.x + Math.cos(world.elapsed * 1.1 + i) * 6;
            }
        }
        return;
    }
    // Active gameplay countdown timer
    world.timeRemaining = Math.max(0, world.timeRemaining - dt);
    if (world.timeRemaining <= 0) {
        world.outcome = 'defeat';
        world.defeatReason = 'time';
        const active = world.capsules[world.activeCapsuleIndex];
        world.events.push({ type: 'defeat', x: active.x, y: active.y, intensity: 1 });
        return;
    }
    // Pod switching (Level 2)
    if (world.capsules.length > 1) {
        let nextIndex = world.activeCapsuleIndex;
        if (input.selectSlot === 1)
            nextIndex = 0;
        else if (input.selectSlot === 2 && world.capsules.length >= 2)
            nextIndex = 1;
        else if (input.switchPodPressed)
            nextIndex = (world.activeCapsuleIndex + 1) % world.capsules.length;
        if (nextIndex !== world.activeCapsuleIndex) {
            world.activeCapsuleIndex = nextIndex;
            const switched = world.capsules[nextIndex];
            world.events.push({ type: 'pod_switch', x: switched.x, y: switched.y, intensity: 0.7 });
        }
    }
    const level = world.level;
    const activeCap = world.capsules[world.activeCapsuleIndex];
    // Sync tuned sonar band & directional aim bearing
    if (input.sonarFrequency) {
        world.sonarFrequency = input.sonarFrequency;
    }
    if (typeof input.sonarAimAngle === 'number' && Number.isFinite(input.sonarAimAngle)) {
        world.sonarAimAngle = input.sonarAimAngle;
    }
    // Tick sonar & emergency purge timers
    world.sonarCooldown = Math.max(0, world.sonarCooldown - dt);
    stepRadarRipples(world.radarRipples, dt);
    stepHolographicEchoes(world.holographicEchoes, dt);
    world.emergencyPurgeCooldown = Math.max(0, world.emergencyPurgeCooldown - dt);
    world.emergencyAscentTimer = Math.max(0, world.emergencyAscentTimer - dt);
    for (const mine of world.mines) {
        mine.revealTimer = Math.max(0, mine.revealTimer - dt);
    }
    for (const vent of world.vents) {
        vent.revealTimer = Math.max(0, vent.revealTimer - dt);
    }
    for (const cache of world.secretCaches) {
        cache.revealTimer = Math.max(0, cache.revealTimer - dt);
    }
    for (const beacon of world.encryptedBeacons) {
        beacon.revealTimer = Math.max(0, beacon.revealTimer - dt);
        beacon.hintTimer = Math.max(0, beacon.hintTimer - dt);
    }
    for (const curId of Object.keys(world.currentRevealTimers)) {
        world.currentRevealTimers[curId] = Math.max(0, world.currentRevealTimers[curId] - dt);
    }
    for (const spId of Object.keys(world.spikeRevealTimers)) {
        world.spikeRevealTimers[spId] = Math.max(0, world.spikeRevealTimers[spId] - dt);
    }
    // Auto-recharge Pressure-Shield Matrix when Tier 2+ is installed
    if (world.shield < world.maxShield && world.shieldRechargeInterval > 0) {
        world.shieldRechargeTimer += dt;
        if (world.shieldRechargeTimer >= world.shieldRechargeInterval) {
            world.shield = Math.min(world.maxShield, world.shield + 1);
            world.shieldRechargeTimer = 0;
            if (activeCap) {
                world.events.push({
                    type: 'shield_recharge',
                    x: activeCap.x,
                    y: activeCap.y,
                    intensity: 1,
                });
            }
        }
    }
    else {
        world.shieldRechargeTimer = 0;
    }
    // Trigger active directional or omni sonar pulse from the active capsule
    if (input.sonarPressed && world.sonarCooldown <= 0 && activeCap) {
        const band = getSonarBandSpec(world.sonarFrequency);
        world.sonarCooldown = world.sonarMaxCooldown;
        world.sonar.active = true;
        world.sonar.x = activeCap.x;
        world.sonar.y = activeCap.y;
        world.sonar.prevRadius = 0;
        world.sonar.radius = 0;
        world.sonar.maxRadius = band.maxRadius;
        world.sonar.speed = band.speed;
        world.sonar.frequency = band.frequency;
        world.sonar.angle = world.sonarAimAngle;
        world.sonar.halfArc = band.halfArc;
        world.sonar.sweepPhase = 0;
        world.sonar.alpha = 1;
        world.sonar.hitsCount = 0;
        world.sonarEchoHitIds = [];
        spawnSonarRadarBurst(world.radarRipples, {
            x: activeCap.x,
            y: activeCap.y,
            frequency: band.frequency,
            angle: world.sonarAimAngle,
            halfArc: band.halfArc,
            maxRadius: band.maxRadius,
            speed: band.speed,
        });
        world.events.push({
            type: 'sonar_ping',
            x: activeCap.x,
            y: activeCap.y,
            intensity: 1,
            sonarFrequency: band.frequency,
        });
    }
    // Propagate active sonar wave & sweep hidden hazards, currents, secret caches, encrypted beacons, and structural echoes
    if (world.sonar.active) {
        const s = world.sonar;
        const band = getSonarBandSpec(s.frequency);
        const revealDur = band.revealDuration;
        s.prevRadius = s.radius;
        s.radius += s.speed * dt;
        s.sweepPhase = Math.min(1, s.radius / Math.max(1, s.maxRadius));
        s.alpha = Math.max(0, 1 - s.radius / s.maxRadius);
        const markEchoHit = (key) => {
            if (world.sonarEchoHitIds.includes(key))
                return false;
            world.sonarEchoHitIds.push(key);
            return true;
        };
        // Sweep mines (reveal hidden mines + emit glowing holographic echo silhouettes on all swept mines)
        for (const mine of world.mines) {
            if (!isPointInSonarCone(s.x, s.y, mine.x, mine.y, s.angle, s.halfArc))
                continue;
            const dist = Math.hypot(mine.x - s.x, mine.y - s.y);
            if (dist <= s.radius && (s.prevRadius === 0 || dist >= s.prevRadius - 8)) {
                if (mine.hidden && mine.revealTimer < revealDur - 0.35) {
                    mine.revealTimer = revealDur;
                    s.hitsCount += 1;
                    spawnSonarContactEcho(world.radarRipples, mine.x, mine.y, 'hazard');
                    world.events.push({
                        type: 'sonar_reveal',
                        x: mine.x,
                        y: mine.y,
                        intensity: 0.9,
                        revealKind: 'hazard',
                    });
                }
                if (markEchoHit(`mine:${mine.id}`)) {
                    spawnHazardEchoFlash(world.radarRipples, mine.x, mine.y, Math.max(18, mine.radius + 4), Boolean(mine.hidden));
                    spawnHolographicEcho(world.holographicEchoes, {
                        x: mine.x,
                        y: mine.y,
                        originX: s.x,
                        originY: s.y,
                        shape: 'hex',
                        radius: Math.max(20, mine.radius + 7),
                        tone: 'hazard',
                        frequency: s.frequency,
                        label: mine.hidden ? 'MINE · HIDDEN' : 'MINE',
                        isHiddenContact: Boolean(mine.hidden),
                    });
                }
            }
        }
        // Sweep thermal vents
        for (const vent of world.vents) {
            const vy = vent.y - 36;
            if (!isPointInSonarCone(s.x, s.y, vent.x, vy, s.angle, s.halfArc))
                continue;
            const ventRect = {
                x: vent.x - vent.width * 0.5,
                y: vent.y - vent.jetHeight * 0.65,
                w: vent.width,
                h: vent.jetHeight * 0.65,
            };
            const dist = distancePointToRect(s.x, s.y, ventRect);
            if (dist <= s.radius && (s.prevRadius === 0 || dist >= s.prevRadius - 8)) {
                if (vent.hidden && vent.revealTimer < revealDur - 0.35) {
                    vent.revealTimer = revealDur;
                    s.hitsCount += 1;
                    spawnSonarContactEcho(world.radarRipples, vent.x, vy, 'hazard');
                    world.events.push({
                        type: 'sonar_reveal',
                        x: vent.x,
                        y: vy,
                        intensity: 0.85,
                        revealKind: 'hazard',
                    });
                }
                if (markEchoHit(`vent:${vent.id}`)) {
                    spawnHazardEchoFlash(world.radarRipples, vent.x, vy, Math.max(22, vent.width * 0.7), Boolean(vent.hidden));
                    spawnHolographicEcho(world.holographicEchoes, {
                        x: vent.x,
                        y: vy,
                        originX: s.x,
                        originY: s.y,
                        shape: 'rect',
                        w: Math.max(30, vent.width + 10),
                        h: Math.min(92, Math.max(40, vent.jetHeight * 0.52)),
                        tone: 'hazard',
                        frequency: s.frequency,
                        label: vent.hidden ? 'VENT · HIDDEN' : 'VENT',
                        isHiddenContact: Boolean(vent.hidden),
                    });
                }
            }
        }
        // Sweep spikes if present
        for (const sp of level.spikes ?? []) {
            const cx = sp.x + sp.w * 0.5;
            const cy = sp.y + sp.h * 0.5;
            if (!isPointInSonarCone(s.x, s.y, cx, cy, s.angle, s.halfArc))
                continue;
            const dist = distancePointToRect(s.x, s.y, sp);
            const prevTimer = world.spikeRevealTimers[sp.id] ?? 0;
            if (dist <= s.radius && (s.prevRadius === 0 || dist >= s.prevRadius - 8)) {
                if (sp.hidden && prevTimer < revealDur - 0.35) {
                    world.spikeRevealTimers[sp.id] = revealDur;
                    s.hitsCount += 1;
                    spawnSonarContactEcho(world.radarRipples, cx, cy, 'hazard');
                    world.events.push({
                        type: 'sonar_reveal',
                        x: cx,
                        y: cy,
                        intensity: 0.85,
                        revealKind: 'hazard',
                    });
                }
                if (markEchoHit(`spike:${sp.id}`)) {
                    spawnHazardEchoFlash(world.radarRipples, cx, cy, Math.max(20, Math.min(sp.w, sp.h) * 0.65), Boolean(sp.hidden));
                    spawnHolographicEcho(world.holographicEchoes, {
                        x: cx,
                        y: cy,
                        originX: s.x,
                        originY: s.y,
                        shape: 'diamond',
                        radius: Math.max(18, Math.max(sp.w, sp.h) * 0.55),
                        tone: 'hazard',
                        frequency: s.frequency,
                        label: sp.hidden ? 'SPIKE · HIDDEN' : 'SPIKE',
                        isHiddenContact: Boolean(sp.hidden),
                    });
                }
            }
        }
        // Sweep underwater currents
        for (const rawCur of level.currents) {
            const cur = getCurrentState(rawCur, world.elapsed, world.currentRevealTimers[rawCur.id] ?? 0);
            const cx = cur.x + cur.w * 0.5;
            const cy = cur.y + cur.h * 0.5;
            if (!isPointInSonarCone(s.x, s.y, cx, cy, s.angle, s.halfArc))
                continue;
            const dist = distancePointToRect(s.x, s.y, cur);
            const prevTimer = world.currentRevealTimers[rawCur.id] ?? 0;
            if (dist <= s.radius && (s.prevRadius === 0 || dist >= s.prevRadius - 8)) {
                if (rawCur.hidden && prevTimer < revealDur - 0.35) {
                    world.currentRevealTimers[rawCur.id] = revealDur;
                    s.hitsCount += 1;
                    spawnSonarContactEcho(world.radarRipples, cx, cy, 'current');
                    world.events.push({
                        type: 'sonar_reveal',
                        x: cx,
                        y: cy,
                        intensity: 0.75,
                        revealKind: 'current',
                    });
                }
                if (markEchoHit(`current:${rawCur.id}`)) {
                    spawnHolographicEcho(world.holographicEchoes, {
                        x: cx,
                        y: cy,
                        originX: s.x,
                        originY: s.y,
                        shape: 'rect',
                        w: Math.min(130, Math.max(44, cur.w * 0.65)),
                        h: Math.min(90, Math.max(36, cur.h * 0.65)),
                        tone: 'current',
                        frequency: s.frequency,
                        label: rawCur.hidden ? 'FLOW · HIDDEN' : 'CURRENT',
                        isHiddenContact: Boolean(rawCur.hidden),
                    });
                }
            }
        }
        // Reveal secret salvage caches crossed by the wavefront inside the beam cone
        for (const cache of world.secretCaches) {
            if (cache.collected)
                continue;
            if (!isPointInSonarCone(s.x, s.y, cache.x, cache.y, s.angle, s.halfArc))
                continue;
            const dist = Math.hypot(cache.x - s.x, cache.y - s.y);
            if (dist <= s.radius &&
                (s.prevRadius === 0 || dist >= s.prevRadius - 8) &&
                cache.revealTimer < revealDur - 0.35) {
                cache.revealed = true;
                cache.revealTimer = revealDur;
                s.hitsCount += 1;
                spawnSonarContactEcho(world.radarRipples, cache.x, cache.y, 'cache');
                if (markEchoHit(`cache:${cache.id}`)) {
                    spawnHolographicEcho(world.holographicEchoes, {
                        x: cache.x,
                        y: cache.y,
                        originX: s.x,
                        originY: s.y,
                        shape: 'diamond',
                        radius: Math.max(24, cache.radius + 9),
                        tone: 'cache',
                        frequency: s.frequency,
                        label: 'CACHE · SALVAGE',
                        isHiddenContact: true,
                    });
                }
                world.events.push({
                    type: 'sonar_reveal',
                    x: cache.x,
                    y: cache.y,
                    intensity: 1,
                    revealKind: 'cache',
                });
            }
        }
        // Sweep Encrypted Salvage Beacons: matching directional frequency decrypts & unlocks; wrong band shows static frequency hint
        for (const beacon of world.encryptedBeacons) {
            if (beacon.collected)
                continue;
            if (!isPointInSonarCone(s.x, s.y, beacon.x, beacon.y, s.angle, s.halfArc))
                continue;
            const dist = Math.hypot(beacon.x - s.x, beacon.y - s.y);
            if (dist <= s.radius && (s.prevRadius === 0 || dist >= s.prevRadius - 8)) {
                if (s.frequency === beacon.frequency) {
                    if (!beacon.decrypted || beacon.revealTimer < revealDur - 0.35) {
                        const firstDecrypt = !beacon.decrypted;
                        beacon.decrypted = true;
                        beacon.revealTimer = revealDur;
                        beacon.hintTimer = 0;
                        s.hitsCount += 1;
                        spawnSonarContactEcho(world.radarRipples, beacon.x, beacon.y, 'beacon', beacon.frequency);
                        if (markEchoHit(`beacon:${beacon.id}`)) {
                            spawnHolographicEcho(world.holographicEchoes, {
                                x: beacon.x,
                                y: beacon.y,
                                originX: s.x,
                                originY: s.y,
                                shape: 'hex',
                                radius: Math.max(26, beacon.radius + 10),
                                tone: beacon.frequency,
                                frequency: s.frequency,
                                label: beacon.frequency === 'low' ? '0.6k · UNLOCKED' : '4.2k · UNLOCKED',
                                duration: 2.55,
                                echoWaveCount: 3,
                                isHiddenContact: true,
                            });
                        }
                        world.events.push({
                            type: firstDecrypt ? 'beacon_decrypt' : 'sonar_reveal',
                            x: beacon.x,
                            y: beacon.y,
                            intensity: 1,
                            revealKind: 'beacon',
                            beaconFrequency: beacon.frequency,
                        });
                    }
                }
                else if (!beacon.decrypted && beacon.hintTimer < 4.5) {
                    beacon.hintTimer = 5.5;
                    s.hitsCount += 1;
                    spawnSonarContactEcho(world.radarRipples, beacon.x, beacon.y, 'hint', beacon.frequency);
                    if (markEchoHit(`beacon_hint:${beacon.id}`)) {
                        spawnHolographicEcho(world.holographicEchoes, {
                            x: beacon.x,
                            y: beacon.y,
                            originX: s.x,
                            originY: s.y,
                            shape: 'hex',
                            radius: Math.max(24, beacon.radius + 8),
                            tone: 'hint',
                            frequency: s.frequency,
                            label: beacon.frequency === 'low' ? 'TUNE 0.6k LO' : 'TUNE 4.2k HI',
                            duration: 2.25,
                            echoWaveCount: 3,
                            isHiddenContact: true,
                        });
                    }
                    world.events.push({
                        type: 'beacon_hint',
                        x: beacon.x,
                        y: beacon.y,
                        intensity: 0.75,
                        beaconFrequency: beacon.frequency,
                    });
                }
            }
        }
        // Sweep visible salvage buoys, pressure switches, gates, and dock bay for live holographic echoes
        for (const buoy of world.buoys) {
            if (buoy.collected)
                continue;
            if (!isPointInSonarCone(s.x, s.y, buoy.x, buoy.y, s.angle, s.halfArc))
                continue;
            const dist = Math.hypot(buoy.x - s.x, buoy.y - s.y);
            if (dist <= s.radius && (s.prevRadius === 0 || dist >= s.prevRadius - 8) && markEchoHit(`buoy:${buoy.id}`)) {
                spawnHolographicEcho(world.holographicEchoes, {
                    x: buoy.x,
                    y: buoy.y,
                    originX: s.x,
                    originY: s.y,
                    shape: 'ring',
                    radius: Math.max(20, buoy.radius + 8),
                    tone: 'structure',
                    frequency: s.frequency,
                    label: 'BUOY',
                    isHiddenContact: false,
                });
            }
        }
        for (const sw of world.switches) {
            const cx = sw.x + sw.w * 0.5;
            const cy = sw.y + sw.h * 0.5;
            if (!isPointInSonarCone(s.x, s.y, cx, cy, s.angle, s.halfArc))
                continue;
            const dist = Math.hypot(cx - s.x, cy - s.y);
            if (dist <= s.radius && (s.prevRadius === 0 || dist >= s.prevRadius - 8) && markEchoHit(`sw:${sw.id}`)) {
                spawnHolographicEcho(world.holographicEchoes, {
                    x: cx,
                    y: cy,
                    originX: s.x,
                    originY: s.y,
                    shape: 'diamond',
                    radius: Math.max(20, Math.max(sw.w, sw.h) * 0.55),
                    tone: 'structure',
                    frequency: s.frequency,
                    label: 'SWITCH',
                    isHiddenContact: false,
                });
            }
        }
        for (const gate of world.gates) {
            const rect = getGateRect(gate);
            const cx = rect.x + rect.w * 0.5;
            const cy = rect.y + rect.h * 0.5;
            if (!isPointInSonarCone(s.x, s.y, cx, cy, s.angle, s.halfArc))
                continue;
            const dist = distancePointToRect(s.x, s.y, rect);
            if (dist <= s.radius && (s.prevRadius === 0 || dist >= s.prevRadius - 8) && markEchoHit(`gate:${gate.id}`)) {
                spawnHolographicEcho(world.holographicEchoes, {
                    x: cx,
                    y: cy,
                    originX: s.x,
                    originY: s.y,
                    shape: 'rect',
                    w: Math.max(24, rect.w + 8),
                    h: Math.max(24, rect.h + 8),
                    tone: 'structure',
                    frequency: s.frequency,
                    label: 'BULKHEAD',
                    isHiddenContact: false,
                });
            }
        }
        const dockCx = level.dock.x + level.dock.w * 0.5;
        const dockCy = level.dock.y + level.dock.h * 0.5;
        if (isPointInSonarCone(s.x, s.y, dockCx, dockCy, s.angle, s.halfArc)) {
            const dockDist = distancePointToRect(s.x, s.y, level.dock);
            if (dockDist <= s.radius && (s.prevRadius === 0 || dockDist >= s.prevRadius - 8) && markEchoHit('dock')) {
                spawnHolographicEcho(world.holographicEchoes, {
                    x: dockCx,
                    y: dockCy,
                    originX: s.x,
                    originY: s.y,
                    shape: 'rect',
                    w: Math.max(54, level.dock.w + 10),
                    h: Math.max(42, level.dock.h + 10),
                    tone: s.frequency,
                    frequency: s.frequency,
                    label: 'DOCK BAY',
                    duration: 1.9,
                    isHiddenContact: false,
                });
            }
        }
        if (s.radius >= s.maxRadius) {
            s.active = false;
            s.alpha = 0;
        }
    }
    // Clear ventDir on all capsules
    for (const cap of world.capsules) {
        cap.ventDir = 0;
        cap.invulnTimer = Math.max(0, cap.invulnTimer - dt);
    }
    // Emergency Ballast Purge: instantly vent ALL heavy cargo credits OR ALL compressed air for rapid ascent
    if (input.emergencyPurgeMode && world.emergencyPurgeCooldown <= 0 && activeCap) {
        const resolvedMode = resolveEmergencyPurgeMode(input.emergencyPurgeMode, world.cargoCredits, world.air);
        if (resolvedMode) {
            let purgeAmount = 0;
            if (resolvedMode === 'cargo') {
                purgeAmount = world.cargoCredits;
                world.cargoCreditsJettisoned += purgeAmount;
                world.cargoCredits = 0;
            }
            else {
                purgeAmount = Math.round(world.air);
                world.airConsumed += world.air;
                world.air = 0;
                world.events.push({
                    type: 'air_empty',
                    x: activeCap.x,
                    y: activeCap.y,
                    intensity: 1,
                });
            }
            activeCap.density = activeCap.minDensity;
            activeCap.buoyancyState = 'floating';
            activeCap.vy = Math.min(activeCap.vy - 185, EMERGENCY_PURGE_ASCENT_VY);
            activeCap.ventDir = -1;
            activeCap.scaleX = 0.76;
            activeCap.scaleY = 1.34;
            activeCap.invulnTimer = Math.max(activeCap.invulnTimer, 0.35);
            world.emergencyPurgeCount += 1;
            world.emergencyPurgeCooldown = world.emergencyPurgeMaxCooldown;
            world.emergencyAscentTimer = 1.45;
            world.airDepletedStallTimer = 0;
            world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.45);
            world.events.push({
                type: 'emergency_purge',
                x: activeCap.x,
                y: activeCap.y,
                intensity: 1,
                purgeMode: resolvedMode,
                purgeAmount,
            });
        }
    }
    // Apply buoyancy and trim controls to active capsule (respecting Air resource cap)
    const hadAir = world.air > 0.001;
    let usedAirThisFrame = false;
    if (hadAir) {
        const spendAir = (amount) => {
            const actual = Math.min(world.air, Math.max(0, amount));
            world.air = Math.max(0, world.air - actual);
            world.airConsumed += actual;
        };
        if (input.neutralize) {
            const diff = level.waterDensity - activeCap.density;
            if (Math.abs(diff) > 0.004) {
                const maxStep = NEUTRAL_CONVERGE_RATE * dt;
                const delta = Math.sign(diff) * Math.min(Math.abs(diff), maxStep);
                const airCost = level.airCostNeutralPerSec * dt;
                spendAir(airCost);
                activeCap.density += delta;
                activeCap.ventDir = delta < 0 ? -1 : 1;
                usedAirThisFrame = true;
            }
        }
        else {
            if (input.inflate && !input.flood && activeCap.density > activeCap.minDensity + 0.001) {
                const airCost = level.airCostAdjustPerSec * dt;
                spendAir(airCost);
                activeCap.density = Math.max(activeCap.minDensity, activeCap.density - DENSITY_CHANGE_RATE * dt);
                activeCap.ventDir = -1;
                usedAirThisFrame = true;
            }
            else if (input.flood && !input.inflate && activeCap.density < activeCap.maxDensity - 0.001) {
                const airCost = level.airCostAdjustPerSec * dt;
                spendAir(airCost);
                activeCap.density = Math.min(activeCap.maxDensity, activeCap.density + DENSITY_CHANGE_RATE * dt);
                activeCap.ventDir = 1;
                usedAirThisFrame = true;
            }
        }
        // Gentle hydro-fin horizontal trim
        if (input.trimLeft && !input.trimRight) {
            const airCost = level.airCostTrimPerSec * dt;
            spendAir(airCost);
            activeCap.vx -= TRIM_ACCEL * dt;
            usedAirThisFrame = true;
        }
        else if (input.trimRight && !input.trimLeft) {
            const airCost = level.airCostTrimPerSec * dt;
            spendAir(airCost);
            activeCap.vx += TRIM_ACCEL * dt;
            usedAirThisFrame = true;
        }
        if (usedAirThisFrame && world.air <= 0) {
            world.events.push({ type: 'air_empty', x: activeCap.x, y: activeCap.y, intensity: 1 });
        }
    }
    // Optional surface air recharge in non-strict Level 1
    if (!level.strictAirCap && level.airRegenSurfacePerSec > 0 && activeCap.y < level.waterSurfaceY + 46) {
        world.air = Math.min(world.maxAir, world.air + level.airRegenSurfacePerSec * dt);
    }
    // Build active solid colliders (walls + closed/moving gates)
    const solidRects = [...level.walls];
    for (const gate of world.gates) {
        solidRects.push(getGateRect(gate));
    }
    // Step physics for every capsule
    for (const cap of world.capsules) {
        const prevInWater = cap.inWater;
        const prevBuoyancyState = cap.buoyancyState;
        const waterContact = computeWaterContact(cap.x, cap.y, cap.radius, level);
        const sub = waterContact.submergedFraction;
        const localWaterDensity = waterContact.waterDensity;
        const newBuoyancyState = classifyBuoyancyState(cap.density, localWaterDensity);
        if (newBuoyancyState !== prevBuoyancyState) {
            cap.buoyancyState = newBuoyancyState;
            cap.scaleX = newBuoyancyState === 'floating' ? 0.9 : 1.1;
            cap.scaleY = newBuoyancyState === 'floating' ? 1.12 : 0.9;
            world.events.push({
                type: 'buoyancy_state_change',
                x: cap.x,
                y: cap.y,
                intensity: 0.85,
                buoyancyState: newBuoyancyState,
            });
        }
        cap.submergedFraction = sub;
        cap.inWater = sub > 0.15;
        // Detect water surface crossing (entry or exit) for splash particles + audio
        const crossingNow = sub > 0.05 && sub < 0.95;
        if (prevInWater !== cap.inWater && Math.abs(cap.vy) > 22) {
            const intensity = Math.min(1, Math.abs(cap.vy) / 170);
            cap.scaleX = 1 + 0.22 * intensity;
            cap.scaleY = 1 - 0.18 * intensity;
            world.events.push({
                type: 'splash',
                x: cap.x,
                y: waterContact.surfaceY,
                intensity: Math.max(0.35, intensity),
            });
        }
        else if (crossingNow && !cap.wasCrossingSurface && Math.abs(cap.vy) > 36) {
            const intensity = Math.min(0.9, Math.abs(cap.vy) / 190);
            world.events.push({
                type: 'splash',
                x: cap.x,
                y: waterContact.surfaceY,
                intensity: Math.max(0.3, intensity),
            });
        }
        cap.wasCrossingSurface = crossingNow;
        // Buoyancy + Gravity (uses local water zone density when inside a custom WaterZone)
        const accelY = computeBuoyancyAccel(cap.density, sub, localWaterDensity);
        cap.netBuoyancyAccel = accelY;
        cap.vy += accelY * dt;
        // Dynamic hydro-current forces (supports moving & reversing currents)
        let flowVx = 0;
        let flowVy = 0;
        let inCurrent = false;
        for (const rawCur of level.currents) {
            const cur = getCurrentState(rawCur, world.elapsed);
            if (cap.x >= cur.x &&
                cap.x <= cur.x + cur.w &&
                cap.y >= cur.y &&
                cap.y <= cur.y + cur.h) {
                flowVx += cur.vx;
                flowVy += cur.vy;
                inCurrent = true;
                if (cur.whirlpool && sub > 0.2) {
                    const radialX = (cap.x - (cur.x + cur.w * 0.5)) / Math.max(1, cur.w * 0.5);
                    const radialY = (cap.y - (cur.y + cur.h * 0.5)) / Math.max(1, cur.h * 0.5);
                    const radialDistance = Math.hypot(radialX, radialY);
                    if (radialDistance <= 1) {
                        const inverseDistance = radialDistance > 0.001 ? 1 / radialDistance : 0;
                        const influence = 1 - radialDistance;
                        const direction = cur.swirlDirection;
                        const swirl = cur.swirlStrength * influence * direction;
                        const inward = cur.inwardStrength * influence;
                        flowVx += -radialY * inverseDistance * swirl - radialX * inverseDistance * inward;
                        flowVy += radialX * inverseDistance * swirl - radialY * inverseDistance * inward;
                        drainAirFromHazard(world, cap, `whirlpool:${cur.id}`, WHIRLPOOL_CONTACT_AIR_DRAIN, 'whirlpool');
                    }
                }
            }
        }
        // Hydrodynamic drag (relative to local water current velocity)
        const dragX = AIR_DRAG_X + (WATER_DRAG_X - AIR_DRAG_X) * sub;
        const dragY = AIR_DRAG_Y + (WATER_DRAG_Y - AIR_DRAG_Y) * sub;
        if (inCurrent && sub > 0.2) {
            cap.vx += (flowVx - cap.vx) * Math.min(1, dragX * dt);
            cap.vy += (flowVy - cap.vy) * Math.min(1, (dragY * 0.65) * dt);
        }
        else {
            cap.vx *= Math.exp(-dragX * dt);
            cap.vy *= Math.exp(-dragY * dt);
        }
        // Water surface wave damping to prevent jittery bobbing
        if (sub > 0.05 && sub < 0.95) {
            cap.vy *= Math.exp(-2.8 * dt);
        }
        // Clamp top speed for fair control
        const maxSpeed = 340;
        const speed = Math.hypot(cap.vx, cap.vy);
        if (speed > maxSpeed) {
            cap.vx = (cap.vx / speed) * maxSpeed;
            cap.vy = (cap.vy / speed) * maxSpeed;
        }
        // Integrate position
        cap.x += cap.vx * dt;
        cap.y += cap.vy * dt;
        // Keep within ceiling of chamber
        if (cap.y < cap.radius + 18) {
            cap.y = cap.radius + 18;
            if (cap.vy < 0)
                cap.vy *= -0.25;
        }
        if (cap.x < cap.radius)
            cap.x = cap.radius;
        if (cap.x > WORLD_WIDTH - cap.radius)
            cap.x = WORLD_WIDTH - cap.radius;
        if (cap.y > WORLD_HEIGHT - cap.radius)
            cap.y = WORLD_HEIGHT - cap.radius;
        // Resolve collisions against walls & gates
        for (const rect of solidRects) {
            const res = resolveCircleRect(cap, rect);
            if (res.hit && res.impactSpeed > 62) {
                const bumpIntensity = Math.min(1, res.impactSpeed / 220);
                cap.scaleX = 1.14;
                cap.scaleY = 0.88;
                const depthStress = Math.max(0, Math.min(1, (cap.y - level.waterSurfaceY) / 480));
                if (res.impactSpeed > 135 || (res.impactSpeed > 88 && depthStress > 0.45)) {
                    const shockIntensity = Math.min(1, (res.impactSpeed / 220) * (0.65 + depthStress * 0.55));
                    world.impactChromaticPulse = Math.max(world.impactChromaticPulse, shockIntensity * 0.72);
                    world.shakeTrauma = Math.min(1, world.shakeTrauma + shockIntensity * 0.28);
                    spawnHullStressShockwave(world.hullShockwaves, {
                        kind: 'pressure_impact',
                        x: res.hitX,
                        y: res.hitY,
                        intensity: shockIntensity,
                    });
                }
                world.events.push({
                    type: 'wall_bump',
                    x: res.hitX,
                    y: res.hitY,
                    intensity: bumpIntensity,
                });
            }
        }
        // Smooth visual tilt following velocity
        const targetTilt = Math.max(-0.24, Math.min(0.24, cap.vx / 520));
        cap.tiltAngle += (targetTilt - cap.tiltAngle) * Math.min(1, dt * 8);
        // Check bonus buoys
        for (const buoy of world.buoys) {
            if (buoy.collected)
                continue;
            const dist = Math.hypot(cap.x - buoy.x, cap.y - buoy.y);
            if (dist <= cap.radius + buoy.radius + 4) {
                buoy.collected = true;
                world.buoysCollected += 1;
                world.cargoCredits += BUOY_CARGO_CREDITS;
                world.score += buoy.points;
                world.events.push({ type: 'buoy_collect', x: buoy.x, y: buoy.y, intensity: 1 });
            }
        }
        // Check sonar-revealed secret salvage caches
        for (const cache of world.secretCaches) {
            if (cache.collected || !cache.revealed)
                continue;
            const dist = Math.hypot(cap.x - cache.x, cap.y - cache.y);
            if (dist <= cap.radius + cache.radius + 5) {
                cache.collected = true;
                world.cachesCollected += 1;
                world.cargoCredits += CACHE_CARGO_CREDITS;
                world.score += cache.points;
                if (cache.airBonus && cache.airBonus > 0) {
                    world.air = Math.min(world.maxAir, world.air + cache.airBonus);
                }
                world.events.push({ type: 'cache_collect', x: cache.x, y: cache.y, intensity: 1 });
            }
        }
        // Check decrypted Encrypted Salvage Beacons
        for (const beacon of world.encryptedBeacons) {
            if (beacon.collected || !beacon.decrypted)
                continue;
            const dist = Math.hypot(cap.x - beacon.x, cap.y - beacon.y);
            if (dist <= cap.radius + beacon.radius + 6) {
                beacon.collected = true;
                world.beaconsCollected += 1;
                world.beaconCreditsCollected += beacon.creditBonus;
                world.cargoCredits += beacon.creditBonus;
                world.score += beacon.points;
                if (beacon.airBonus && beacon.airBonus > 0) {
                    world.air = Math.min(world.maxAir, world.air + beacon.airBonus);
                }
                world.events.push({
                    type: 'beacon_collect',
                    x: beacon.x,
                    y: beacon.y,
                    intensity: 1,
                    beaconFrequency: beacon.frequency,
                });
            }
        }
        // Check naval contact mines
        for (const mine of world.mines) {
            const dist = Math.hypot(cap.x - mine.x, cap.y - mine.y);
            const warnDist = cap.radius + mine.radius + 62;
            if (dist < warnDist) {
                mine.warningPulse = Math.max(mine.warningPulse, 1 - (dist - (cap.radius + mine.radius)) / 62);
            }
            if (dist < cap.radius + mine.radius - 2 && mine.cooldownTimer <= 0) {
                mine.cooldownTimer = 0.7;
                const nx = dist > 0.1 ? (cap.x - mine.x) / dist : 0;
                const ny = dist > 0.1 ? (cap.y - mine.y) / dist : -1;
                applyHullDamage(world, cap, nx * 210, ny * 210, 'mine_hit', mine.x, mine.y);
            }
        }
        // Check thermal steam vents
        for (const vent of world.vents) {
            if (vent.phase !== 'active')
                continue;
            const jetRect = {
                x: vent.x - vent.width * 0.5,
                y: vent.y - vent.jetHeight,
                w: vent.width,
                h: vent.jetHeight,
            };
            if (circleIntersectsRect(cap.x, cap.y, cap.radius - 2, jetRect)) {
                drainAirFromHazard(world, cap, `vent:${vent.id}`, THERMAL_VENT_CONTACT_AIR_DRAIN, 'thermal_vent');
                applyHullDamage(world, cap, (cap.x >= vent.x ? 1 : -1) * 95, -250, 'vent_hit', cap.x, cap.y + cap.radius * 0.5);
            }
        }
        // Check custom hazard spikes
        if (level.spikes && level.spikes.length > 0) {
            for (const sp of level.spikes) {
                if (circleIntersectsRect(cap.x, cap.y, cap.radius - 2, sp)) {
                    const knockX = sp.orientation === 'left' ? -210 : sp.orientation === 'right' ? 210 : 0;
                    const knockY = sp.orientation === 'up' ? -220 : sp.orientation === 'down' ? 220 : -80;
                    applyHullDamage(world, cap, knockX, knockY, 'spike_hit', Math.max(sp.x, Math.min(cap.x, sp.x + sp.w)), Math.max(sp.y, Math.min(cap.y, sp.y + sp.h)));
                }
            }
        }
    }
    // Decay mine proximity warning smoothly
    for (const mine of world.mines) {
        mine.warningPulse = Math.max(0, mine.warningPulse - dt * 2.5);
    }
    // Capsule-to-capsule separation if multiple pods ever touch
    for (let i = 0; i < world.capsules.length; i++) {
        for (let j = i + 1; j < world.capsules.length; j++) {
            const a = world.capsules[i];
            const b = world.capsules[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            const minDist = a.radius + b.radius;
            if (dist > 0.001 && dist < minDist) {
                const overlap = (minDist - dist) * 0.5;
                const nx = dx / dist;
                const ny = dy / dist;
                a.x -= nx * overlap;
                a.y -= ny * overlap;
                b.x += nx * overlap;
                b.y += ny * overlap;
            }
        }
    }
    // Evaluate Environmental Switches (sustained, latching, and timed countdown) & Gates
    for (const sw of world.switches) {
        const wasActive = sw.activated;
        let triggeredNow = false;
        for (const cap of world.capsules) {
            const expanded = sw.kind === 'weight_plate'
                ? { x: sw.x - 4, y: sw.y - 16, w: sw.w + 8, h: sw.h + 18 }
                : { x: sw.x - 4, y: sw.y - 6, w: sw.w + 8, h: sw.h + 18 };
            if (!circleIntersectsRect(cap.x, cap.y, cap.radius, expanded))
                continue;
            if (sw.kind === 'weight_plate' && cap.density >= sw.requiredDensity) {
                triggeredNow = true;
            }
            else if (sw.kind === 'buoyancy_valve' && cap.density <= sw.requiredDensity) {
                triggeredNow = true;
            }
        }
        if (sw.timerDuration && sw.timerDuration > 0) {
            if (triggeredNow) {
                sw.timeRemaining = sw.timerDuration;
                sw.activated = true;
                sw.lastTickSecond = Math.ceil(sw.timeRemaining);
            }
            else if (sw.timeRemaining > 0) {
                sw.timeRemaining = Math.max(0, sw.timeRemaining - dt);
                sw.activated = sw.timeRemaining > 0;
                const secCeil = Math.ceil(sw.timeRemaining);
                if (sw.activated && sw.timeRemaining <= 3.1 && secCeil < sw.lastTickSecond && secCeil > 0) {
                    sw.lastTickSecond = secCeil;
                    world.events.push({
                        type: 'timer_tick',
                        x: sw.x + sw.w * 0.5,
                        y: sw.y + sw.h * 0.5,
                        intensity: secCeil <= 1 ? 1 : 0.65,
                    });
                }
            }
            else {
                sw.activated = false;
            }
        }
        else if (sw.latching) {
            if (triggeredNow)
                sw.activated = true;
        }
        else {
            sw.activated = triggeredNow;
        }
        sw.depressProgress += ((sw.activated ? 1 : 0) - sw.depressProgress) * Math.min(1, dt * 10);
        if (sw.activated && !wasActive) {
            world.events.push({
                type: 'switch_on',
                x: sw.x + sw.w * 0.5,
                y: sw.y + sw.h * 0.5,
                intensity: 1,
            });
        }
        else if (!sw.activated && wasActive) {
            world.events.push({
                type: 'switch_off',
                x: sw.x + sw.w * 0.5,
                y: sw.y + sw.h * 0.5,
                intensity: 0.7,
            });
        }
    }
    // Drive hydraulic gates from linked switches
    for (const gate of world.gates) {
        const linked = world.switches.filter((s) => s.targetGateId === gate.id);
        const shouldBeOpen = linked.length > 0 && linked.every((s) => s.activated);
        if (shouldBeOpen && !gate.isOpen) {
            world.events.push({
                type: 'gate_open',
                x: gate.x + gate.w * 0.5,
                y: gate.y + gate.h * 0.5,
                intensity: 1,
            });
        }
        else if (!shouldBeOpen && gate.isOpen) {
            world.events.push({
                type: 'gate_close',
                x: gate.x + gate.w * 0.5,
                y: gate.y + gate.h * 0.5,
                intensity: 0.9,
            });
        }
        gate.isOpen = shouldBeOpen;
        const target = shouldBeOpen ? 1 : 0;
        const speed = shouldBeOpen ? 1.75 : 2.2;
        if (gate.openProgress < target) {
            gate.openProgress = Math.min(target, gate.openProgress + speed * dt);
        }
        else if (gate.openProgress > target) {
            gate.openProgress = Math.max(target, gate.openProgress - speed * dt);
        }
    }
    // Check Extraction Dock victory (Core Pod)
    const corePod = world.capsules.find((c) => c.role === 'core') ?? world.capsules[0];
    if (world.outcome === 'ongoing' && corePod) {
        const inDock = corePod.x >= level.dock.x + 12 &&
            corePod.x <= level.dock.x + level.dock.w - 12 &&
            corePod.y >= level.dock.y + 10 &&
            corePod.y <= level.dock.y + level.dock.h - 10;
        if (inDock) {
            corePod.dockedProgress = Math.min(1, corePod.dockedProgress + dt / DOCK_HOLD_SECONDS);
            // Gentle magnetic dock centering once inside bay
            const dockCx = level.dock.x + level.dock.w * 0.5;
            const dockCy = level.dock.y + level.dock.h * 0.5;
            corePod.vx += (dockCx - corePod.x) * 3.5 * dt;
            corePod.vy += (dockCy - corePod.y) * 3.5 * dt;
            if (corePod.dockedProgress >= 1) {
                world.outcome = 'victory';
                world.scoreBreakdown = calculateVictoryScore(world);
                world.score = world.scoreBreakdown.total;
                world.events.push({ type: 'victory', x: corePod.x, y: corePod.y, intensity: 1 });
                return;
            }
        }
        else {
            corePod.dockedProgress = Math.max(0, corePod.dockedProgress - dt * 2);
        }
    }
    // Check strict air depletion stall loss condition
    if (world.outcome === 'ongoing' && world.strictAirCap && world.air <= 0) {
        const coreSpeed = corePod ? Math.hypot(corePod.vx, corePod.vy) : 0;
        if (coreSpeed < 24 && (corePod?.dockedProgress ?? 0) <= 0.01) {
            world.airDepletedStallTimer += dt;
            if (world.airDepletedStallTimer >= AIR_DEPLETED_STALL_LIMIT) {
                world.outcome = 'defeat';
                world.defeatReason = 'air';
                world.events.push({
                    type: 'defeat',
                    x: corePod?.x ?? WORLD_WIDTH * 0.5,
                    y: corePod?.y ?? WORLD_HEIGHT * 0.5,
                    intensity: 1,
                });
            }
        }
        else {
            world.airDepletedStallTimer = Math.max(0, world.airDepletedStallTimer - dt * 0.5);
        }
    }
    else {
        world.airDepletedStallTimer = 0;
    }
}

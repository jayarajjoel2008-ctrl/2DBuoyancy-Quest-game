import { clampParAir, clampParTime } from './medals.js';
import { WORLD_HEIGHT, WORLD_WIDTH, } from './types.js';
const SANDBOX_STORAGE_KEY = 'buoyancy_quest_sandbox_v1';
export const SANDBOX_GRID = 20;
export function snapToGrid(value, step = SANDBOX_GRID) {
    return Math.round(value / step) * step;
}
export function clampWorldX(x, pad = 28) {
    return Math.max(pad, Math.min(WORLD_WIDTH - pad, x));
}
export function clampWorldY(y, pad = 40) {
    return Math.max(pad, Math.min(WORLD_HEIGHT - pad, y));
}
export function makeId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 10000).toString(36)}`;
}
export function computeAutoConduit(sw, gate) {
    if (!gate)
        return [];
    const sx = sw.x + sw.w * 0.5;
    const sy = sw.kind === 'weight_plate' ? sw.y + sw.h : sw.y;
    const gx = gate.x + gate.w * 0.5;
    const gy = gate.y + gate.h * 0.5;
    const midY = sw.kind === 'weight_plate' ? Math.min(WORLD_HEIGHT - 22, sy + 18) : Math.max(22, sy - 18);
    return [
        { x: sx, y: sy },
        { x: sx, y: midY },
        { x: gx, y: midY },
        { x: gx, y: gy },
    ];
}
export function createBrineLockTemplate() {
    return {
        id: 'tpl-brine-lock',
        name: 'Brine Lock Chamber',
        strictAirCap: true,
        maxAir: 110,
        parAir: 55,
        timeLimit: 95,
        parTime: 42,
        maxHull: 3,
        hasAnchorPod: false,
        coreSpawn: { x: 140, y: 260, initialDensity: 1.0 },
        anchorSpawn: { x: 140, y: 460, initialDensity: 1.05 },
        dock: { x: 1100, y: 200, w: 130, h: 120 },
        waterZones: [
            { id: 'wz-1', x: 40, y: 120, w: 540, h: 560, density: 1.0, label: 'FRESH BASIN' },
            { id: 'wz-2', x: 580, y: 240, w: 320, h: 440, density: 1.32, label: 'DENSE BRINE' },
            { id: 'wz-3', x: 900, y: 120, w: 340, h: 560, density: 0.82, label: 'AERATED BAY' },
        ],
        walls: [
            { id: 'w-1', x: 440, y: 120, w: 28, h: 240 },
            { id: 'w-2', x: 440, y: 520, w: 28, h: 160 },
            { id: 'w-3', x: 880, y: 120, w: 28, h: 160 },
            { id: 'w-4', x: 880, y: 460, w: 28, h: 220 },
        ],
        currents: [
            { id: 'c-1', x: 180, y: 360, w: 250, h: 140, vx: 135, vy: 0, label: 'LOWER JET' },
            { id: 'c-2', x: 600, y: 320, w: 260, h: 140, vx: 125, vy: -30, label: 'BRINE LIFT' },
        ],
        switches: [
            {
                id: 'sw-1',
                kind: 'weight_plate',
                x: 560,
                y: 660,
                w: 120,
                h: 18,
                targetGateId: 'g-1',
                requiredDensity: 1.24,
                latching: false,
                timerDuration: 9.0,
                label: 'WEIGHT LOCK · 9s',
                conduitPoints: [],
            },
        ],
        gates: [
            {
                id: 'g-1',
                x: 880,
                y: 280,
                w: 28,
                h: 180,
                openOffsetX: 0,
                openOffsetY: -175,
                label: 'GATE A',
            },
        ],
        spikes: [
            { id: 'sp-1', x: 240, y: 656, w: 180, h: 24, orientation: 'up' },
            { id: 'sp-2', x: 720, y: 240, w: 140, h: 24, orientation: 'down' },
            { id: 'sp-3', x: 960, y: 656, w: 220, h: 24, orientation: 'up' },
        ],
        mines: [],
        buoys: [
            { id: 'b-1', x: 340, y: 240, radius: 13, points: 250 },
            { id: 'b-2', x: 740, y: 400, radius: 13, points: 300 },
        ],
        updatedAt: Date.now(),
    };
}
export function createDualBasinTemplate() {
    return {
        id: 'tpl-dual-basin',
        name: 'Dual-Basin Gauntlet',
        strictAirCap: true,
        maxAir: 95,
        parAir: 52,
        timeLimit: 90,
        parTime: 48,
        maxHull: 3,
        hasAnchorPod: true,
        coreSpawn: { x: 120, y: 220, initialDensity: 1.0 },
        anchorSpawn: { x: 120, y: 520, initialDensity: 1.08 },
        dock: { x: 1100, y: 160, w: 130, h: 120 },
        waterZones: [
            { id: 'wz-a', x: 40, y: 120, w: 1200, h: 560, density: 1.0, label: 'MAIN BASIN' },
        ],
        walls: [
            { id: 'w-a1', x: 40, y: 360, w: 500, h: 26 },
            { id: 'w-a2', x: 540, y: 360, w: 28, h: 320 },
            { id: 'w-a3', x: 860, y: 120, w: 28, h: 260 },
        ],
        currents: [
            {
                id: 'c-a1',
                x: 180,
                y: 180,
                w: 320,
                h: 120,
                vx: 145,
                vy: 0,
                moveAmpY: 26,
                moveSpeed: 1.2,
                label: 'SHIFTING JET',
            },
            {
                id: 'c-a2',
                x: 600,
                y: 260,
                w: 240,
                h: 140,
                vx: 135,
                vy: 0,
                reversePeriod: 7.0,
                label: 'REVERSING SHEAR',
            },
            {
                id: 'c-a3',
                x: 940,
                y: 260,
                w: 140,
                h: 360,
                vx: 25,
                vy: -130,
                label: 'LIFT SHAFT',
            },
        ],
        switches: [
            {
                id: 'sw-a1',
                kind: 'weight_plate',
                x: 380,
                y: 660,
                w: 130,
                h: 18,
                targetGateId: 'g-a1',
                requiredDensity: 1.2,
                latching: false,
                timerDuration: 0,
                label: 'ANCHOR PLATE A',
                conduitPoints: [],
            },
            {
                id: 'sw-a2',
                kind: 'buoyancy_valve',
                x: 660,
                y: 120,
                w: 120,
                h: 18,
                targetGateId: 'g-a2',
                requiredDensity: 0.8,
                latching: false,
                timerDuration: 8.5,
                label: 'TIMED VALVE B · 8.5s',
                conduitPoints: [],
            },
        ],
        gates: [
            {
                id: 'g-a1',
                x: 540,
                y: 120,
                w: 28,
                h: 240,
                openOffsetX: 0,
                openOffsetY: -235,
                label: 'GATE A',
            },
            {
                id: 'g-a2',
                x: 860,
                y: 380,
                w: 28,
                h: 300,
                openOffsetX: 0,
                openOffsetY: 295,
                label: 'GATE B',
            },
        ],
        spikes: [
            { id: 'sp-a1', x: 240, y: 336, w: 160, h: 24, orientation: 'up' },
            { id: 'sp-a2', x: 640, y: 656, w: 180, h: 24, orientation: 'up' },
        ],
        mines: [
            {
                id: 'm-a1',
                anchorX: 720,
                anchorY: 656,
                baseX: 720,
                baseY: 500,
                radius: 17,
                patrolAmpX: 0,
                patrolAmpY: 46,
                patrolSpeed: 1.5,
                patrolPhase: 0,
            },
        ],
        buoys: [
            { id: 'b-a1', x: 340, y: 200, radius: 13, points: 250 },
            { id: 'b-a2', x: 740, y: 310, radius: 13, points: 300 },
        ],
        updatedAt: Date.now(),
    };
}
export function createBlankTemplate() {
    return {
        id: makeId('custom'),
        name: 'Untitled Sandbox',
        strictAirCap: false,
        maxAir: 160,
        parAir: 60,
        timeLimit: 90,
        parTime: 45,
        maxHull: 3,
        hasAnchorPod: false,
        coreSpawn: { x: 140, y: 320, initialDensity: 1.0 },
        anchorSpawn: { x: 140, y: 500, initialDensity: 1.05 },
        dock: { x: 1080, y: 260, w: 130, h: 120 },
        waterZones: [
            { id: 'wz-base', x: 40, y: 120, w: 1200, h: 560, density: 1.0, label: 'MAIN BASIN' },
        ],
        walls: [],
        currents: [],
        switches: [],
        gates: [],
        spikes: [],
        mines: [],
        buoys: [],
        updatedAt: Date.now(),
    };
}
export const SANDBOX_TEMPLATES = [
    { id: 'brine-lock', label: 'Brine Lock', create: createBrineLockTemplate },
    { id: 'dual-basin', label: 'Dual-Basin', create: createDualBasinTemplate },
    { id: 'blank', label: 'Blank Basin', create: createBlankTemplate },
];
export function validateSandboxBlueprint(bp) {
    const warnings = [];
    if (bp.waterZones.length === 0) {
        warnings.push('No water zones placed — capsule will fall under dry gravity.');
    }
    for (const sw of bp.switches) {
        if (!bp.gates.some((g) => g.id === sw.targetGateId)) {
            warnings.push(`Switch "${sw.label}" is not linked to any gate.`);
        }
    }
    for (const sp of bp.spikes) {
        const pad = 28;
        if (bp.coreSpawn.x >= sp.x - pad &&
            bp.coreSpawn.x <= sp.x + sp.w + pad &&
            bp.coreSpawn.y >= sp.y - pad &&
            bp.coreSpawn.y <= sp.y + sp.h + pad) {
            warnings.push('Core Pod [1] spawns too close to hazard spikes.');
            break;
        }
    }
    return warnings;
}
export function compileSandboxBlueprint(bp) {
    const outerWalls = [
        { x: 0, y: 0, w: 32, h: WORLD_HEIGHT },
        { x: WORLD_WIDTH - 32, y: 0, w: 32, h: WORLD_HEIGHT },
        { x: 0, y: WORLD_HEIGHT - 32, w: WORLD_WIDTH, h: 32 },
    ];
    const capsules = [
        {
            id: 'core',
            label: 'Core Pod',
            slotNumber: 1,
            role: 'core',
            x: bp.coreSpawn.x,
            y: bp.coreSpawn.y,
            radius: 22,
            initialDensity: bp.coreSpawn.initialDensity,
            minDensity: 0.56,
            maxDensity: 1.52,
        },
    ];
    if (bp.hasAnchorPod) {
        capsules.push({
            id: 'anchor',
            label: 'Anchor Pod',
            slotNumber: 2,
            role: 'anchor',
            x: bp.anchorSpawn.x,
            y: bp.anchorSpawn.y,
            radius: 20,
            initialDensity: bp.anchorSpawn.initialDensity,
            minDensity: 0.58,
            maxDensity: 1.55,
        });
    }
    const switches = bp.switches.map((sw) => {
        const targetGate = bp.gates.find((g) => g.id === sw.targetGateId);
        return {
            ...sw,
            conduitPoints: computeAutoConduit(sw, targetGate),
        };
    });
    const minWaterY = bp.waterZones.length > 0
        ? Math.min(...bp.waterZones.map((z) => z.y))
        : 120;
    return {
        index: -1,
        levelNumber: 0,
        difficulty: bp.strictAirCap ? 'hard' : 'moderate',
        id: `sandbox-${bp.id}`,
        name: `Sandbox · ${bp.name.trim() || 'Untitled'}`,
        shortName: bp.name.trim() || 'Sandbox',
        subtitle: 'Custom Player Blueprint',
        objectiveHint: bp.hasAnchorPod
            ? 'Tab switches pods · Navigate custom water zones, currents, locks & spikes to the dock.'
            : 'Navigate your custom water zones, currents, switches & hazard spikes to reach the dock.',
        unlockedByDefault: true,
        isCustom: true,
        waterSurfaceY: minWaterY,
        waterDensity: 1.0,
        waterZones: bp.waterZones.map((z) => ({ ...z })),
        timeLimit: Math.max(20, Math.min(300, bp.timeLimit)),
        parTime: clampParTime(bp.parTime ?? Math.round(bp.timeLimit * 0.55), Math.max(20, Math.min(300, bp.timeLimit))),
        maxHull: Math.max(1, Math.min(5, bp.maxHull)),
        maxAir: Math.max(40, Math.min(300, bp.maxAir)),
        parAir: clampParAir(bp.parAir ?? Math.round(bp.maxAir * 0.55), Math.max(40, Math.min(300, bp.maxAir))),
        strictAirCap: bp.strictAirCap,
        airCostAdjustPerSec: bp.strictAirCap ? 10 : 7,
        airCostTrimPerSec: bp.strictAirCap ? 6.5 : 4.5,
        airCostNeutralPerSec: bp.strictAirCap ? 7 : 5,
        airRegenSurfacePerSec: bp.strictAirCap ? 0 : 12,
        walls: [...outerWalls, ...bp.walls.map(({ x, y, w, h }) => ({ x, y, w, h }))],
        currents: bp.currents.map((c) => ({ ...c })),
        switches,
        gates: bp.gates.map((g) => ({ ...g })),
        mines: bp.mines.map((m) => ({ ...m })),
        vents: [],
        spikes: bp.spikes.map((sp) => ({ ...sp })),
        buoys: bp.buoys.map((b) => ({ ...b })),
        dock: { ...bp.dock },
        capsules,
        guides: [],
    };
}
export function loadSavedBlueprints() {
    if (typeof window === 'undefined')
        return [];
    try {
        const raw = window.localStorage.getItem(SANDBOX_STORAGE_KEY);
        if (!raw)
            return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed))
            return [];
        return parsed
            .filter((item) => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.dock))
            .map((item) => ({
            ...item,
            parTime: clampParTime(typeof item.parTime === 'number' ? item.parTime : Math.round(item.timeLimit * 0.55), item.timeLimit),
            parAir: clampParAir(typeof item.parAir === 'number' ? item.parAir : Math.round(item.maxAir * 0.55), item.maxAir),
        }));
    }
    catch {
        return [];
    }
}
export function saveBlueprintToStorage(bp) {
    const existing = loadSavedBlueprints();
    const stamped = {
        ...bp,
        name: bp.name.trim().slice(0, 28) || 'Untitled Sandbox',
        parTime: clampParTime(bp.parTime, bp.timeLimit),
        parAir: clampParAir(bp.parAir, bp.maxAir),
        updatedAt: Date.now(),
    };
    const next = [stamped, ...existing.filter((item) => item.id !== stamped.id)].slice(0, 20);
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(next));
        }
        catch {
            // Ignore quota errors
        }
    }
    return next;
}
export function deleteBlueprintFromStorage(id) {
    const next = loadSavedBlueprints().filter((item) => item.id !== id);
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(next));
        }
        catch {
            // Ignore quota errors
        }
    }
    return next;
}

import { WORLD_HEIGHT, } from './types.js';
export const DAILY_MUTATORS = {
    'thermal-rift': {
        id: 'thermal-rift',
        name: 'Thermal Rift',
        shortTag: 'THERMAL',
        description: 'High-frequency seabed vents erupt beneath narrow canyon shelves.',
        accentHex: '#FF8C42',
    },
    'maelstrom-shear': {
        id: 'maelstrom-shear',
        name: 'Maelstrom Shear',
        shortTag: 'SHEAR',
        description: 'Reversing cross-currents and oscillating updrafts destabilize trim.',
        accentHex: '#38BDF8',
    },
    'minefield-gorge': {
        id: 'minefield-gorge',
        name: 'Minefield Gorge',
        shortTag: 'MINES',
        description: 'Dense tethered naval mines guard both upper and deep trench lanes.',
        accentHex: '#FF5C8A',
    },
    'blackout-trench': {
        id: 'blackout-trench',
        name: 'Blackout Trench',
        shortTag: 'BLACKOUT',
        description: 'Expanded abyssal silt shrouds hazards—active sonar sweeps are vital.',
        accentHex: '#C084FC',
    },
    'razor-chasm': {
        id: 'razor-chasm',
        name: 'Razor Chasm',
        shortTag: 'SPIKES',
        description: 'Jagged basalt spikes line canyon walls and choke corridors.',
        accentHex: '#FBBF24',
    },
};
export const DAILY_MUTATOR_LIST = Object.values(DAILY_MUTATORS);
/**
 * Deterministic 32-bit FNV-1a hash for string seeds.
 */
export function hashSeedString(seed) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
}
/**
 * Deterministic Mulberry32 PRNG returning floats in [0, 1).
 */
export function createSeededRng(seed) {
    let state = hashSeedString(seed) || 0x9e3779b9;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function rngRange(rng, min, max) {
    return min + rng() * (max - min);
}
function rngInt(rng, min, max) {
    return Math.floor(rngRange(rng, min, max + 0.9999));
}
function formatDateYmd(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}
export function getDailyDiveSeedForDate(date = new Date()) {
    return `DD-${formatDateYmd(date)}`;
}
export function getRecentDailySeeds(count = 5, referenceDate = new Date()) {
    const out = [];
    for (let i = 0; i < count; i++) {
        const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - i);
        const ymd = formatDateYmd(d);
        const seed = `DD-${ymd}`;
        out.push({
            seed,
            label: i === 0 ? 'Today' : i === 1 ? 'Yesterday' : ymd.slice(5),
            isToday: i === 0,
        });
    }
    return out;
}
export function normalizeDiveSeed(raw, fallbackDate = new Date()) {
    const cleaned = raw
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 20);
    if (cleaned.length < 3) {
        return getDailyDiveSeedForDate(fallbackDate);
    }
    return cleaned;
}
const SEED_PREFIXES = ['ABYSS', 'TRENCH', 'RIFT', 'HADAL', 'PELAGIC', 'CHASM', 'VORTEX'];
export function createRandomDiveSeed() {
    const prefix = SEED_PREFIXES[Math.floor(Math.random() * SEED_PREFIXES.length)];
    const code = String(1000 + Math.floor(Math.random() * 9000));
    return `${prefix}-${code}`;
}
const TRENCH_ADJECTIVES = [
    'Sunken',
    'Abyssal',
    'Hadal',
    'Basalt',
    'Cobalt',
    'Volcanic',
    'Fractured',
    'Midnight',
    'Brine',
    'Tectonic',
];
const TRENCH_NOUNS = [
    'Trench',
    'Caldera',
    'Rift',
    'Gorge',
    'Fissure',
    'Chasm',
    'Canyon',
    'Sinkhole',
    'Vault',
    'Basin',
];
function rectsOverlap(a, b, pad = 0) {
    return (a.x - pad < b.x + b.w &&
        a.x + a.w + pad > b.x &&
        a.y - pad < b.y + b.h &&
        a.y + a.h + pad > b.y);
}
function pointClearOfWalls(x, y, walls, pad) {
    const box = { x: x - pad, y: y - pad, w: pad * 2, h: pad * 2 };
    for (const w of walls) {
        if (rectsOverlap(box, w, 0))
            return false;
    }
    return true;
}
/**
 * Generates a complete, deterministic, guaranteed-navigable procedural trench level
 * for the Daily Deep Dives mode from any normalized seed string.
 * Optional modifiers enable Rogue Currents and Doubled Pressure Spikes.
 */
export function generateDailyDeepDive(seedInput, referenceDate = new Date(), options = {}) {
    const rogueCurrents = Boolean(options?.rogueCurrents ?? options?.advancedModifier);
    const doubledSpikes = Boolean(options?.doubledSpikes ?? options?.advancedModifier);
    const advancedModifier = Boolean(rogueCurrents || doubledSpikes);
    const seed = normalizeDiveSeed(seedInput, referenceDate);
    const todaySeed = getDailyDiveSeedForDate(referenceDate);
    const isTodayDaily = seed === todaySeed;
    const dateMatch = /^DD-(\d{4}-\d{2}-\d{2})$/.exec(seed);
    const dateCode = dateMatch ? dateMatch[1] : null;
    const rng = createSeededRng(`BUOYANCY-DAILY-V1::${seed}`);
    // Pick trench mutator and poetic trench title
    const mutator = DAILY_MUTATOR_LIST[rngInt(rng, 0, DAILY_MUTATOR_LIST.length - 1)];
    const adj = TRENCH_ADJECTIVES[rngInt(rng, 0, TRENCH_ADJECTIVES.length - 1)];
    const noun = TRENCH_NOUNS[rngInt(rng, 0, TRENCH_NOUNS.length - 1)];
    const title = `${adj} ${noun}`;
    const waterSurfaceY = 112;
    const startX = 118;
    const startY = 248;
    const spawnSafeRadius = 198;
    // 1. Procedural 3-Bulkhead Canyon Architecture with guaranteed open channels
    const walls = [];
    // Left launch floor pedestal (keeps launch bay framed cleanly)
    const leftFloorH = Math.round(rngRange(rng, 165, 215));
    walls.push({
        x: 24,
        y: WORLD_HEIGHT - 24 - leftFloorH,
        w: 150,
        h: leftFloorH,
    });
    // Pillar 1 (separates Launch Bay from Mid Trench) — upper hanging or lower rising bulkhead
    const p1X = Math.round(rngRange(rng, 325, 375));
    const p1W = 46;
    const p1TopOpen = rng() < 0.52;
    if (p1TopOpen) {
        const p1TopY = Math.round(rngRange(rng, 315, 360));
        walls.push({ x: p1X, y: p1TopY, w: p1W, h: WORLD_HEIGHT - 24 - p1TopY });
    }
    else {
        const p1BotY = Math.round(rngRange(rng, 370, 425));
        walls.push({ x: p1X, y: 86, w: p1W, h: p1BotY - 86 });
    }
    // Pillar 2 (Central Chasm Divider — always leaves a generous deep passage + upper chute)
    const p2X = Math.round(rngRange(rng, 585, 645));
    const p2W = 48;
    const p2GapCenter = Math.round(rngRange(rng, 455, 535));
    const p2GapHalf = 86; // 172px open corridor
    const p2UpperH = Math.max(150, p2GapCenter - p2GapHalf - 84);
    walls.push({ x: p2X, y: 84, w: p2W, h: p2UpperH });
    // Pillar 3 (Extraction Gate Choke Bulkhead — houses the procedural Lock Gate!)
    const p3X = Math.round(rngRange(rng, 875, 925));
    const p3W = 48;
    const gateOpenHigh = rng() < 0.5;
    const gateY = gateOpenHigh
        ? Math.round(rngRange(rng, 195, 255))
        : Math.round(rngRange(rng, 425, 485));
    const gateH = 148;
    // Solid bulkhead segments above and below the gate aperture
    if (gateY - 84 > 28) {
        walls.push({ x: p3X, y: 84, w: p3W, h: gateY - 84 });
    }
    const lowerStart = gateY + gateH;
    if (WORLD_HEIGHT - 24 - lowerStart > 28) {
        walls.push({ x: p3X, y: lowerStart, w: p3W, h: WORLD_HEIGHT - 24 - lowerStart });
    }
    // Extraction Dock on right canyon wall
    const dockY = gateOpenHigh
        ? Math.round(rngRange(rng, 185, 255))
        : Math.round(rngRange(rng, 395, 470));
    const dock = {
        x: 1118,
        y: dockY,
        w: 116,
        h: 122,
    };
    // Dock guide shelf underneath dock
    walls.push({
        x: 1104,
        y: Math.min(WORLD_HEIGHT - 54, dock.y + dock.h + 12),
        w: 146,
        h: 26,
    });
    // 2. Interactive Switch + Gate Lock (buoyancy puzzle core)
    const gateId = 'daily-gate-a';
    const useWeightSwitch = rng() < 0.58;
    const switchX = useWeightSwitch
        ? Math.round(rngRange(rng, p1X + 95, p2X - 55))
        : Math.round(rngRange(rng, p2X + 95, p3X - 70));
    const switchY = useWeightSwitch ? WORLD_HEIGHT - 44 : 156;
    const switches = [
        {
            id: 'daily-sw-a',
            label: 'A',
            kind: useWeightSwitch ? 'weight_plate' : 'buoyancy_valve',
            x: switchX,
            y: switchY,
            w: 76,
            h: 20,
            targetGateId: gateId,
            requiredDensity: useWeightSwitch ? 1.12 : 0.88,
            latching: true,
            conduitPoints: [
                { x: switchX + 38, y: switchY + 10 },
                { x: switchX + 38, y: gateY + gateH * 0.5 },
                { x: p3X + 24, y: gateY + gateH * 0.5 },
            ],
        },
    ];
    const gates = [
        {
            id: gateId,
            label: 'A',
            x: p3X + 8,
            y: gateY,
            w: 32,
            h: gateH,
            openOffsetX: 0,
            openOffsetY: gateOpenHigh ? -gateH - 12 : gateH + 12,
        },
    ];
    // 3. Low-Visibility Abyssal Silt Zones
    const lowVisibilityZones = [];
    const mainSiltX = p1X + p1W + 18;
    const mainSiltW = Math.max(240, p3X - mainSiltX - 18);
    const mainSiltY = mutator.id === 'blackout-trench' ? 275 : 395;
    lowVisibilityZones.push({
        id: 'daily-silt-main',
        x: mainSiltX,
        y: mainSiltY,
        w: mainSiltW,
        h: WORLD_HEIGHT - 26 - mainSiltY,
        opacity: mutator.id === 'blackout-trench' ? 0.88 : 0.79,
        label: 'ABYSSAL SILT',
    });
    if (mutator.id === 'blackout-trench') {
        lowVisibilityZones.push({
            id: 'daily-silt-east',
            x: p3X + p3W + 12,
            y: 165,
            w: 165,
            h: WORLD_HEIGHT - 210,
            opacity: 0.8,
            label: 'DARK APPROACH',
        });
    }
    // 4. Procedural Hydro-Currents (including shear / reversing streams)
    const currents = [];
    const isShear = mutator.id === 'maelstrom-shear';
    // Upper transport current from Launch Bay across Pillar 1
    currents.push({
        id: 'daily-cur-upper',
        x: 175,
        y: 138,
        w: p2X - 205,
        h: 112,
        vx: Math.round(rngRange(rng, 118, isShear ? 175 : 152)),
        vy: 0,
        reversePeriod: isShear ? 7.2 : undefined,
        reversePhase: isShear ? rngRange(rng, 0, 3) : undefined,
    });
    // Mid-trench hidden or shear deep current
    currents.push({
        id: 'daily-cur-deep',
        x: p1X + p1W + 24,
        y: 485,
        w: Math.max(220, p3X - (p1X + p1W) - 48),
        h: 124,
        vx: Math.round(rngRange(rng, 126, isShear ? 185 : 158)),
        vy: Math.round(rngRange(rng, -24, 18)),
        hidden: true,
        reversePeriod: isShear ? 8.4 : undefined,
        reversePhase: isShear ? 2.1 : undefined,
    });
    // Vertical elevator / extraction draft between Pillar 2 and Pillar 3
    const draftDir = gateOpenHigh ? -1 : 1;
    currents.push({
        id: 'daily-cur-draft',
        x: p2X + p2W + 44,
        y: 190,
        w: 112,
        h: 420,
        vx: Math.round(rngRange(rng, 22, 48)),
        vy: draftDir * Math.round(rngRange(rng, 128, isShear ? 178 : 156)),
        moveAmpX: isShear ? 28 : 16,
        moveSpeed: isShear ? 1.15 : 0.72,
        movePhase: Number(rngRange(rng, 0, Math.PI * 2).toFixed(2)),
    });
    // Final approach jet into Extraction Dock
    currents.push({
        id: 'daily-cur-dock',
        x: p3X + p3W + 16,
        y: Math.max(132, dock.y - 8),
        w: dock.x - (p3X + p3W) - 22,
        h: dock.h + 16,
        vx: Math.round(rngRange(rng, 112, 148)),
        vy: 0,
    });
    // 5. Procedural Tethered Mines (strictly outside spawn safe zone & clear of walls/dock)
    const mines = [];
    const targetMines = mutator.id === 'minefield-gorge' ? 6 : mutator.id === 'blackout-trench' ? 5 : 4;
    let attempts = 0;
    while (mines.length < targetMines && attempts < 140) {
        attempts += 1;
        const mx = Math.round(rngRange(rng, p1X - 24, p3X + p3W + 115));
        const my = Math.round(rngRange(rng, 195, WORLD_HEIGHT - 125));
        const mr = 21;
        // Guarantee generous spawn safe zone & dock clearance & switch clearance
        if (Math.hypot(mx - startX, my - startY) < spawnSafeRadius)
            continue;
        if (Math.hypot(mx - (dock.x + dock.w * 0.5), my - (dock.y + dock.h * 0.5)) < 135)
            continue;
        if (Math.hypot(mx - (switchX + 38), my - switchY) < 92)
            continue;
        if (!pointClearOfWalls(mx, my, walls, mr + 28))
            continue;
        if (mines.some((m) => Math.hypot(m.baseX - mx, m.baseY - my) < 118))
            continue;
        // Avoid blocking the exact gate opening
        const gateBox = { x: p3X - 36, y: gateY - 24, w: p3W + 72, h: gateH + 48 };
        if (rectsOverlap({ x: mx - mr, y: my - mr, w: mr * 2, h: mr * 2 }, gateBox))
            continue;
        const insideSilt = lowVisibilityZones.some((z) => mx >= z.x + 12 && mx <= z.x + z.w - 12 && my >= z.y + 12 && my <= z.y + z.h - 12);
        mines.push({
            id: `daily-mine-${mines.length + 1}`,
            anchorX: mx,
            anchorY: WORLD_HEIGHT - 24,
            baseX: mx,
            baseY: my,
            radius: mr,
            patrolAmpX: Math.round(rngRange(rng, 0, mutator.id === 'minefield-gorge' ? 16 : 8)),
            patrolAmpY: Math.round(rngRange(rng, 5, 11)),
            patrolSpeed: Number(rngRange(rng, 1.35, 2.25).toFixed(2)),
            patrolPhase: Number(rngRange(rng, 0, Math.PI * 2).toFixed(2)),
            hidden: insideSilt,
        });
    }
    // 6. Procedural Seabed Thermal Vents
    const vents = [];
    const targetVents = mutator.id === 'thermal-rift' ? 3 : 2;
    const ventCandidates = [
        Math.round(rngRange(rng, p1X + p1W + 64, p2X - 52)),
        Math.round(rngRange(rng, p2X + p2W + 58, p3X - 58)),
        Math.round(rngRange(rng, p3X + p3W + 56, dock.x - 52)),
    ];
    for (let i = 0; i < Math.min(targetVents, ventCandidates.length); i++) {
        const vx = ventCandidates[i];
        if (Math.abs(vx - (switchX + 38)) < 85 && useWeightSwitch)
            continue;
        if (!pointClearOfWalls(vx, WORLD_HEIGHT - 50, walls, 36))
            continue;
        const insideSilt = lowVisibilityZones.some((z) => vx >= z.x + 16 && vx <= z.x + z.w - 16 && WORLD_HEIGHT - 60 >= z.y);
        vents.push({
            id: `daily-vent-${vents.length + 1}`,
            x: vx,
            y: WORLD_HEIGHT - 24,
            width: mutator.id === 'thermal-rift' ? 46 : 40,
            jetHeight: Math.round(rngRange(rng, 155, mutator.id === 'thermal-rift' ? 235 : 195)),
            dormantDuration: mutator.id === 'thermal-rift' ? 1.8 : 2.5,
            telegraphDuration: 0.95,
            activeDuration: mutator.id === 'thermal-rift' ? 2.1 : 1.75,
            initialOffset: Number(rngRange(rng, 0, 3.6).toFixed(2)),
            hidden: insideSilt,
        });
    }
    // 7. Procedural Wall & Floor Hazard Spikes
    const spikes = [];
    const targetSpikes = mutator.id === 'razor-chasm' ? 4 : 2;
    // Floor spike bank in mid canyon (clear of switch & vents)
    const floorSpikeX = Math.round(rngRange(rng, p2X + p2W + 30, p3X - 96));
    const clearOfVents = vents.every((v) => Math.abs(v.x - (floorSpikeX + 36)) > 64);
    const clearOfSwitch = !useWeightSwitch || Math.abs(switchX - floorSpikeX) > 96;
    if (clearOfVents && clearOfSwitch) {
        spikes.push({
            id: 'daily-spike-floor-1',
            x: floorSpikeX,
            y: WORLD_HEIGHT - 44,
            w: 72,
            h: 20,
            orientation: 'up',
            hidden: lowVisibilityZones.some((z) => floorSpikeX >= z.x && floorSpikeX + 72 <= z.x + z.w && WORLD_HEIGHT - 44 >= z.y),
        });
    }
    // Wall-mounted spikes on Pillar 2 (right face) and Pillar 1 (right face)
    if (spikes.length < targetSpikes) {
        spikes.push({
            id: 'daily-spike-p2',
            x: p2X + p2W,
            y: 145,
            w: 18,
            h: 76,
            orientation: 'right',
        });
    }
    if (spikes.length < targetSpikes && p1TopOpen) {
        spikes.push({
            id: 'daily-spike-p1',
            x: p1X + p1W,
            y: Math.min(WORLD_HEIGHT - 130, 410),
            w: 18,
            h: 72,
            orientation: 'right',
            hidden: true,
        });
    }
    if (spikes.length < targetSpikes) {
        spikes.push({
            id: 'daily-spike-east-floor',
            x: p3X + p3W + 38,
            y: WORLD_HEIGHT - 44,
            w: 76,
            h: 20,
            orientation: 'up',
            hidden: mutator.id === 'blackout-trench',
        });
    }
    // 8. Collectible Salvage Buoys (3 buoys along upper, mid, and extraction lanes)
    const buoys = [];
    const buoySpots = [
        [Math.round(rngRange(rng, 255, p1X - 38)), Math.round(rngRange(rng, 165, 215))],
        [Math.round(rngRange(rng, p1X + p1W + 60, p2X - 48)), Math.round(rngRange(rng, 220, 315))],
        [Math.round(rngRange(rng, p2X + p2W + 65, p3X - 55)), Math.round(rngRange(rng, 240, 355))],
    ];
    for (let i = 0; i < buoySpots.length; i++) {
        const [bx, by] = buoySpots[i];
        if (pointClearOfWalls(bx, by, walls, 26) &&
            mines.every((m) => Math.hypot(m.baseX - bx, m.baseY - by) > 54)) {
            buoys.push({
                id: `daily-buoy-${i + 1}`,
                x: bx,
                y: by,
                radius: 15,
                points: 200,
            });
        }
    }
    // 9. Secret Salvage Cache + Encrypted Salvage Beacon inside the Abyssal Silt Zone
    const cacheX = Math.round(rngRange(rng, mainSiltX + 55, p2X - 42));
    const cacheY = Math.round(rngRange(rng, Math.max(mainSiltY + 55, 470), WORLD_HEIGHT - 105));
    const secretCaches = [
        {
            id: 'daily-cache-1',
            x: cacheX,
            y: cacheY,
            radius: 17,
            points: 350,
            airBonus: 18,
            label: 'TRENCH CACHE',
        },
    ];
    const beaconFrequency = rng() < 0.5 ? 'low' : 'high';
    const beaconX = Math.round(rngRange(rng, p2X + p2W + 52, p3X - 54));
    const beaconY = Math.round(rngRange(rng, Math.max(mainSiltY + 58, 460), WORLD_HEIGHT - 115));
    const encryptedBeacons = [
        {
            id: 'daily-beacon-1',
            x: beaconX,
            y: beaconY,
            radius: 19,
            frequency: beaconFrequency,
            points: 450,
            creditBonus: 120,
            airBonus: 16,
            label: beaconFrequency === 'low' ? '0.6k TRENCH BEACON' : '4.2k TRENCH BEACON',
        },
    ];
    // 10. Diegetic In-World Trench Guides
    const guides = [
        {
            x: 206,
            y: 298,
            title: `DAILY · ${seed}`,
            detail: `${mutator.name.toUpperCase()} MUTATOR`,
        },
        {
            x: Math.min(p3X - 88, Math.max(p1X + p1W + 78, switchX + 38)),
            y: useWeightSwitch ? switchY - 46 : switchY + 48,
            title: useWeightSwitch ? 'WEIGHT LOCK A' : 'BUOYANCY LOCK A',
            detail: 'Opens Extraction Gate',
        },
    ];
    const baseCurrentCount = currents.length;
    const baseSpikeCount = spikes.length;

    // 10b. Advanced Modifier: Rogue Currents (amplified shear, tidal reversals, & abyssal vortex)
    if (rogueCurrents) {
        const modRng = createSeededRng(`BUOYANCY-DAILY-ROGUE-V1::${seed}`);
        for (const cur of currents) {
            cur.vx = Math.round(cur.vx * 1.32);
            cur.vy = Math.round(cur.vy * 1.32);
            if (!cur.reversePeriod && (cur.id === 'daily-cur-upper' || cur.id === 'daily-cur-deep')) {
                cur.reversePeriod = Number(rngRange(modRng, 5.4, 6.8).toFixed(2));
                cur.reversePhase = Number(rngRange(modRng, 0, 3.1).toFixed(2));
            }
            if (cur.id === 'daily-cur-draft') {
                cur.moveAmpX = Math.max(cur.moveAmpX ?? 0, 32);
                cur.moveSpeed = Math.max(cur.moveSpeed ?? 0, 1.25);
            }
        }

        // Rogue cross-shear channel in mid-trench (outside spawn safe zone)
        const shearX = Math.max(startX + spawnSafeRadius + 24, p1X + p1W + 28);
        const shearW = Math.max(120, p2X - shearX - 18);
        currents.push({
            id: 'daily-cur-rogue-shear',
            x: shearX,
            y: Math.round(rngRange(modRng, 270, 330)),
            w: shearW,
            h: 88,
            vx: -Math.round(rngRange(modRng, 138, 178)),
            vy: Math.round(rngRange(modRng, 34, 68)),
            reversePeriod: 5.2,
            reversePhase: Number(rngRange(modRng, 0, 2.5).toFixed(2)),
            moveAmpY: 22,
            moveSpeed: 1.05,
            label: 'ROGUE SHEAR',
        });

        // Rogue abyssal vortex in east chasm
        currents.push({
            id: 'daily-cur-rogue-vortex',
            x: p2X + p2W + 46,
            y: gateOpenHigh ? 395 : 225,
            w: 118,
            h: 118,
            vx: 0,
            vy: 0,
            whirlpool: true,
            swirlDirection: modRng() < 0.5 ? 1 : -1,
            swirlStrength: 215,
            inwardStrength: 46,
            label: 'ROGUE VORTEX',
        });
    }

    // 10c. Advanced Modifier: Doubled Pressure Spikes (2x spike banks + pressurized brine density)
    if (doubledSpikes) {
        const spikeRng = createSeededRng(`BUOYANCY-DAILY-SPIKES-V1::${seed}`);
        const doubledTarget = Math.max(4, baseSpikeCount * 2);
        const gateBox = { x: p3X - 42, y: gateY - 28, w: p3W + 84, h: gateH + 56 };
        const dockSafeBox = { x: dock.x - 58, y: dock.y - 54, w: dock.w + 116, h: dock.h + 108 };

        const spikeCandidates = [
            // Floor bank between Pillar 1 & Pillar 2
            {
                id: 'daily-spike-surge-1',
                x: Math.round(rngRange(spikeRng, Math.max(startX + spawnSafeRadius + 20, p1X + p1W + 24), p2X - 96)),
                y: WORLD_HEIGHT - 44,
                w: 72,
                h: 20,
                orientation: 'up',
            },
            // Pillar 2 left wall pressure spikes
            {
                id: 'daily-spike-surge-2',
                x: p2X - 18,
                y: Math.round(rngRange(spikeRng, 128, Math.max(145, p2GapCenter - p2GapHalf - 76))),
                w: 18,
                h: 72,
                orientation: 'left',
            },
            // Pillar 3 left wall spikes (away from gate opening)
            {
                id: 'daily-spike-surge-3',
                x: p3X - 18,
                y: gateOpenHigh ? Math.round(rngRange(spikeRng, 430, 560)) : Math.round(rngRange(spikeRng, 145, 275)),
                w: 18,
                h: 76,
                orientation: 'left',
            },
            // Pillar 3 right wall spikes (away from gate opening)
            {
                id: 'daily-spike-surge-4',
                x: p3X + p3W,
                y: gateOpenHigh ? Math.round(rngRange(spikeRng, 435, 565)) : Math.round(rngRange(spikeRng, 150, 275)),
                w: 18,
                h: 72,
                orientation: 'right',
            },
            // East floor spike strip before dock
            {
                id: 'daily-spike-surge-5',
                x: p3X + p3W + 128,
                y: WORLD_HEIGHT - 44,
                w: 74,
                h: 20,
                orientation: 'up',
            },
            // Upper canyon ceiling spikes near Pillar 2
            {
                id: 'daily-spike-surge-6',
                x: p2X - 98,
                y: 84,
                w: 72,
                h: 20,
                orientation: 'down',
            },
            // Mid-canyon floor bank
            {
                id: 'daily-spike-surge-7',
                x: Math.round(rngRange(spikeRng, p2X + p2W + 115, p3X - 92)),
                y: WORLD_HEIGHT - 44,
                w: 68,
                h: 20,
                orientation: 'up',
            },
        ];

        for (const cand of spikeCandidates) {
            if (spikes.length >= doubledTarget) break;
            const cx = cand.x + cand.w * 0.5;
            const cy = cand.y + cand.h * 0.5;
            if (Math.hypot(cx - startX, cy - startY) < spawnSafeRadius) continue;
            if (rectsOverlap(cand, gateBox, 12)) continue;
            if (rectsOverlap(cand, dockSafeBox, 0)) continue;
            if (switches.some((sw) => rectsOverlap(cand, sw, 48))) continue;
            if (vents.some((v) => Math.abs(v.x - cx) < 52 && cand.y > WORLD_HEIGHT - 120)) continue;
            if (spikes.some((existing) => rectsOverlap(cand, existing, 14))) continue;

            const insideSilt = lowVisibilityZones.some(
                (z) => cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h
            );
            spikes.push({
                ...cand,
                hidden: insideSilt && mutator.id === 'blackout-trench',
            });
        }
    }

    const waterDensity = doubledSpikes ? 1.16 : 1.02;
    const timeLimit = 95;
    const maxAir = mutator.id === 'maelstrom-shear' ? 145 : 135;
    const parTime = 42;
    const parAir = 72;
    const level = {
        id: `daily-dive-${seed.toLowerCase()}${advancedModifier ? '-surge' : ''}`,
        index: -1,
        levelNumber: 0,
        difficulty: 'hard',
        unlockedByDefault: true,
        isCustom: true,
        name: `Daily Dive · ${seed}${advancedModifier ? ' [SURGE]' : ''}`,
        shortName: title,
        subtitle: advancedModifier
            ? `${title} — ${mutator.name} (Rogue Surge)`
            : `${title} — ${mutator.name}`,
        objectiveHint: `${mutator.name}${advancedModifier ? ' [ROGUE CURRENTS + 2× PRESSURE SPIKES]' : ''}: Trigger Lock A, sweep silt with Sonar [Q], and dock to rank on seed ${seed}.`,
        waterSurfaceY,
        waterDensity,
        timeLimit,
        parTime,
        maxHull: 3,
        maxAir,
        parAir,
        strictAirCap: true,
        airCostAdjustPerSec: 12.5,
        airCostTrimPerSec: 5.5,
        airCostNeutralPerSec: 2.2,
        airRegenSurfacePerSec: 0,
        walls,
        currents,
        switches,
        gates,
        mines,
        vents,
        spikes,
        buoys,
        lowVisibilityZones,
        secretCaches,
        encryptedBeacons,
        dock,
        capsules: [
            {
                id: 'daily-core',
                label: 'DIVE-1',
                slotNumber: 1,
                role: 'core',
                x: startX,
                y: startY,
                radius: 21,
                initialDensity: 1.0,
                minDensity: 0.62,
                maxDensity: 1.44,
            },
        ],
        guides,
    };
    const hazardSummary = {
        mines: mines.length,
        hiddenMines: mines.filter((m) => m.hidden).length,
        vents: vents.length,
        spikes: spikes.length,
        currents: currents.length,
        siltZones: lowVisibilityZones.length,
        buoys: buoys.length,
        caches: secretCaches.length,
        beacons: encryptedBeacons.length,
    };
    const meta = {
        seed,
        title,
        isTodayDaily,
        dateCode,
        mutator,
        hazardSummary,
        parTime,
        parAir,
        timeLimit,
        maxAir,
        beaconFrequency,
        advancedModifier,
        rogueCurrents,
        doubledSpikes,
        baseSpikeCount,
        baseCurrentCount,
        waterDensity,
    };
    return { meta, level };
}

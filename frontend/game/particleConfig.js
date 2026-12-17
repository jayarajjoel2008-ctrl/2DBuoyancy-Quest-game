const PARTICLE_CONFIG_STORAGE_KEY = 'buoyancy_quest_fx_v1';
export const PARTICLE_PRESETS = {
    hydro: {
        id: 'hydro',
        label: 'Hydro Lab',
        tagline: 'Refractive glass bubbles, crisp ballast jets & brass sparks',
        config: {
            preset: 'hydro',
            bubbleDensity: 1.0,
            bubbleSize: 1.0,
            bubbleStyle: 'glass',
            ventIntensity: 1.0,
            ventStyle: 'jet',
            sparkIntensity: 1.0,
            sparkStyle: 'welding',
            glowStrength: 1.0,
            trailLength: 1.0,
        },
    },
    biolum: {
        id: 'biolum',
        label: 'Biolume',
        tagline: 'Iridescent deep-sea sheen, vortex venting & plasma arcs',
        config: {
            preset: 'biolum',
            bubbleDensity: 1.35,
            bubbleSize: 1.15,
            bubbleStyle: 'iridescent',
            ventIntensity: 1.3,
            ventStyle: 'vortex',
            sparkIntensity: 1.3,
            sparkStyle: 'plasma',
            glowStrength: 1.35,
            trailLength: 1.35,
        },
    },
    thermal: {
        id: 'thermal',
        label: 'Thermal',
        tagline: 'Aerated foam plumes, dense steam mist & molten embers',
        config: {
            preset: 'thermal',
            bubbleDensity: 1.25,
            bubbleSize: 1.1,
            bubbleStyle: 'foam',
            ventIntensity: 1.35,
            ventStyle: 'mist',
            sparkIntensity: 1.4,
            sparkStyle: 'ember',
            glowStrength: 1.2,
            trailLength: 1.45,
        },
    },
    minimal: {
        id: 'minimal',
        label: 'Minimal',
        tagline: 'Low-clutter speedrun clarity with clean short cues',
        config: {
            preset: 'minimal',
            bubbleDensity: 0.5,
            bubbleSize: 0.85,
            bubbleStyle: 'glass',
            ventIntensity: 0.55,
            ventStyle: 'jet',
            sparkIntensity: 0.55,
            sparkStyle: 'welding',
            glowStrength: 0.35,
            trailLength: 0.65,
        },
    },
};
export const PARTICLE_PRESET_LIST = [
    PARTICLE_PRESETS.hydro,
    PARTICLE_PRESETS.biolum,
    PARTICLE_PRESETS.thermal,
    PARTICLE_PRESETS.minimal,
];
export const DEFAULT_PARTICLE_CONFIG = {
    ...PARTICLE_PRESETS.hydro.config,
};
function clampNum(val, min, max, fallback) {
    if (typeof val !== 'number' || !Number.isFinite(val))
        return fallback;
    return Math.round(Math.max(min, Math.min(max, val)) * 100) / 100;
}
const VALID_PRESETS = new Set(['hydro', 'biolum', 'thermal', 'minimal', 'custom']);
const VALID_BUBBLE_STYLES = new Set(['glass', 'iridescent', 'foam']);
const VALID_VENT_STYLES = new Set(['jet', 'mist', 'vortex']);
const VALID_SPARK_STYLES = new Set(['welding', 'plasma', 'ember']);
export function applyParticlePreset(presetId) {
    return { ...PARTICLE_PRESETS[presetId].config };
}
export function sanitizeParticleConfig(raw) {
    if (!raw || typeof raw !== 'object') {
        return { ...DEFAULT_PARTICLE_CONFIG };
    }
    const obj = raw;
    const preset = typeof obj.preset === 'string' && VALID_PRESETS.has(obj.preset)
        ? obj.preset
        : 'custom';
    const bubbleStyle = typeof obj.bubbleStyle === 'string' && VALID_BUBBLE_STYLES.has(obj.bubbleStyle)
        ? obj.bubbleStyle
        : DEFAULT_PARTICLE_CONFIG.bubbleStyle;
    const ventStyle = typeof obj.ventStyle === 'string' && VALID_VENT_STYLES.has(obj.ventStyle)
        ? obj.ventStyle
        : DEFAULT_PARTICLE_CONFIG.ventStyle;
    const sparkStyle = typeof obj.sparkStyle === 'string' && VALID_SPARK_STYLES.has(obj.sparkStyle)
        ? obj.sparkStyle
        : DEFAULT_PARTICLE_CONFIG.sparkStyle;
    return {
        preset,
        bubbleDensity: clampNum(obj.bubbleDensity, 0.3, 2.0, DEFAULT_PARTICLE_CONFIG.bubbleDensity),
        bubbleSize: clampNum(obj.bubbleSize, 0.6, 1.7, DEFAULT_PARTICLE_CONFIG.bubbleSize),
        bubbleStyle,
        ventIntensity: clampNum(obj.ventIntensity, 0.3, 2.0, DEFAULT_PARTICLE_CONFIG.ventIntensity),
        ventStyle,
        sparkIntensity: clampNum(obj.sparkIntensity, 0.3, 2.0, DEFAULT_PARTICLE_CONFIG.sparkIntensity),
        sparkStyle,
        glowStrength: clampNum(obj.glowStrength, 0, 1.5, DEFAULT_PARTICLE_CONFIG.glowStrength),
        trailLength: clampNum(obj.trailLength, 0.4, 2.0, DEFAULT_PARTICLE_CONFIG.trailLength),
    };
}
export function loadParticleConfigFromStorage() {
    if (typeof window === 'undefined')
        return { ...DEFAULT_PARTICLE_CONFIG };
    try {
        const raw = window.localStorage.getItem(PARTICLE_CONFIG_STORAGE_KEY);
        if (!raw)
            return { ...DEFAULT_PARTICLE_CONFIG };
        return sanitizeParticleConfig(JSON.parse(raw));
    }
    catch {
        return { ...DEFAULT_PARTICLE_CONFIG };
    }
}
export function saveParticleConfigToStorage(config) {
    const sanitized = sanitizeParticleConfig(config);
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(PARTICLE_CONFIG_STORAGE_KEY, JSON.stringify(sanitized));
        }
        catch {
            // Ignore storage quota errors
        }
    }
    return sanitized;
}

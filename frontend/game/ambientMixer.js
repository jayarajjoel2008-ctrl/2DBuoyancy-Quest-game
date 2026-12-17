export const AUDIO_PRESETS = {
    'abyssal-drift': {
        id: 'abyssal-drift',
        name: 'Abyssal Drift',
        shortLabel: 'Drift',
        description: 'Balanced ocean pressure swells, warm sub-drone, and Dorian chimes.',
        scale: 'dorian',
        defaults: {
            masterVolume: 0.78,
            sfxVolume: 0.85,
            ambientVolume: 0.72,
            oceanCurrents: 0.75,
            abyssalDrone: 0.68,
            sonarChimes: 0.62,
            tensionPulse: 0.58,
            hullCreaks: 0.72,
        },
    },
    'sonar-noir': {
        id: 'sonar-noir',
        name: 'Sonar Noir',
        shortLabel: 'Noir',
        description: 'Dark trench acoustics with moody Phrygian hydrophone pings.',
        scale: 'phrygian',
        defaults: {
            masterVolume: 0.8,
            sfxVolume: 0.85,
            ambientVolume: 0.76,
            oceanCurrents: 0.55,
            abyssalDrone: 0.78,
            sonarChimes: 0.76,
            tensionPulse: 0.82,
            hullCreaks: 0.84,
        },
    },
    'pelagic-calm': {
        id: 'pelagic-calm',
        name: 'Pelagic Calm',
        shortLabel: 'Calm',
        description: 'Airy open-water currents, shimmering Lydian chimes, gentle pulse.',
        scale: 'lydian',
        defaults: {
            masterVolume: 0.76,
            sfxVolume: 0.8,
            ambientVolume: 0.74,
            oceanCurrents: 0.86,
            abyssalDrone: 0.45,
            sonarChimes: 0.82,
            tensionPulse: 0.28,
            hullCreaks: 0.44,
        },
    },
    'thermal-tension': {
        id: 'thermal-tension',
        name: 'Thermal Tension',
        shortLabel: 'Tension',
        description: 'Heavy hull resonance, deep volcanic rumble, and urgent pressure pulse.',
        scale: 'minor-pentatonic',
        defaults: {
            masterVolume: 0.82,
            sfxVolume: 0.88,
            ambientVolume: 0.78,
            oceanCurrents: 0.64,
            abyssalDrone: 0.92,
            sonarChimes: 0.42,
            tensionPulse: 0.94,
            hullCreaks: 0.94,
        },
    },
};
export const AUDIO_PRESET_LIST = [
    AUDIO_PRESETS['abyssal-drift'],
    AUDIO_PRESETS['sonar-noir'],
    AUDIO_PRESETS['pelagic-calm'],
    AUDIO_PRESETS['thermal-tension'],
];
export const DEFAULT_AUDIO_MIXER_CONFIG = {
    enabled: true,
    preset: 'abyssal-drift',
    ...AUDIO_PRESETS['abyssal-drift'].defaults,
    dynamicReactivity: true,
};
export const AUDIO_MIXER_STORAGE_KEY = 'buoyancy-quest-audio-mixer-v1';
/**
 * Curated underwater modal scales (Hz) for procedural hydrophone chimes.
 */
export const AMBIENT_SCALES = {
    // D Dorian (mysterious, luminous deep-sea exploration)
    dorian: [293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 587.33, 659.25],
    // A Phrygian (dark submarine noir)
    phrygian: [220.0, 233.08, 261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 523.25],
    // F Lydian (open sunlit pelagic drift)
    lydian: [349.23, 392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 698.46, 783.99],
    // A Minor Pentatonic (deep high-stakes trench)
    'minor-pentatonic': [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
};
export const DEFAULT_AMBIENT_TELEMETRY = {
    depthRatio: 0.3,
    speedRatio: 0.1,
    airRatio: 1,
    hullRatio: 1,
    inLowVisibility: false,
    hasActiveTimer: false,
    isPaused: false,
    isTitle: true,
};
export function clampUnit(val, fallback) {
    if (!Number.isFinite(val))
        return fallback;
    return Math.max(0, Math.min(1, Number(val.toFixed(2))));
}
export function isAudioPresetId(val) {
    return (val === 'abyssal-drift' ||
        val === 'sonar-noir' ||
        val === 'pelagic-calm' ||
        val === 'thermal-tension' ||
        val === 'custom');
}
export function sanitizeAudioMixerConfig(raw) {
    if (!raw || typeof raw !== 'object') {
        return { ...DEFAULT_AUDIO_MIXER_CONFIG };
    }
    const r = raw;
    return {
        enabled: typeof r.enabled === 'boolean' ? r.enabled : DEFAULT_AUDIO_MIXER_CONFIG.enabled,
        preset: isAudioPresetId(r.preset) ? r.preset : DEFAULT_AUDIO_MIXER_CONFIG.preset,
        masterVolume: clampUnit(Number(r.masterVolume), DEFAULT_AUDIO_MIXER_CONFIG.masterVolume),
        sfxVolume: clampUnit(Number(r.sfxVolume), DEFAULT_AUDIO_MIXER_CONFIG.sfxVolume),
        ambientVolume: clampUnit(Number(r.ambientVolume), DEFAULT_AUDIO_MIXER_CONFIG.ambientVolume),
        oceanCurrents: clampUnit(Number(r.oceanCurrents), DEFAULT_AUDIO_MIXER_CONFIG.oceanCurrents),
        abyssalDrone: clampUnit(Number(r.abyssalDrone), DEFAULT_AUDIO_MIXER_CONFIG.abyssalDrone),
        sonarChimes: clampUnit(Number(r.sonarChimes), DEFAULT_AUDIO_MIXER_CONFIG.sonarChimes),
        tensionPulse: clampUnit(Number(r.tensionPulse), DEFAULT_AUDIO_MIXER_CONFIG.tensionPulse),
        hullCreaks: clampUnit(Number(r.hullCreaks), DEFAULT_AUDIO_MIXER_CONFIG.hullCreaks),
        dynamicReactivity: typeof r.dynamicReactivity === 'boolean'
            ? r.dynamicReactivity
            : DEFAULT_AUDIO_MIXER_CONFIG.dynamicReactivity,
    };
}
export function applyAudioPreset(current, presetId) {
    const spec = AUDIO_PRESETS[presetId];
    return {
        ...current,
        enabled: true,
        preset: presetId,
        ...spec.defaults,
    };
}
export function loadAudioMixerConfigFromStorage() {
    try {
        if (typeof window === 'undefined' || !window.localStorage) {
            return { ...DEFAULT_AUDIO_MIXER_CONFIG };
        }
        const raw = window.localStorage.getItem(AUDIO_MIXER_STORAGE_KEY);
        if (!raw)
            return { ...DEFAULT_AUDIO_MIXER_CONFIG };
        return sanitizeAudioMixerConfig(JSON.parse(raw));
    }
    catch {
        return { ...DEFAULT_AUDIO_MIXER_CONFIG };
    }
}
export function saveAudioMixerConfigToStorage(config) {
    const clean = sanitizeAudioMixerConfig(config);
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem(AUDIO_MIXER_STORAGE_KEY, JSON.stringify(clean));
        }
    }
    catch {
        // Ignore storage quota / privacy mode errors
    }
    return clean;
}
/**
 * Computes real-time Web Audio parameter targets from user mixer faders and live
 * gameplay telemetry (depth, current speed, air reserve, hull integrity, silt zone).
 */
export function computeDynamicAudioTargets(config, telemetry) {
    const depth = clampUnit(telemetry.depthRatio, 0.3);
    const speed = clampUnit(telemetry.speedRatio, 0);
    const air = clampUnit(telemetry.airRatio, 1);
    const hull = clampUnit(telemetry.hullRatio, 1);
    const presetSpec = config.preset !== 'custom' ? AUDIO_PRESETS[config.preset] : AUDIO_PRESETS['abyssal-drift'];
    // Compute dynamic gameplay tension (0..1)
    let tensionLevel = 0.14;
    if (config.dynamicReactivity && !telemetry.isTitle) {
        const lowAirStress = Math.max(0, (0.42 - air) / 0.42) * 0.55;
        const hullStress = Math.max(0, 1 - hull) * 0.48;
        const siltStress = telemetry.inLowVisibility ? 0.28 : 0;
        const timerStress = telemetry.hasActiveTimer ? 0.34 : 0;
        const depthStress = depth * 0.18;
        tensionLevel = Math.min(1, 0.08 + lowAirStress + hullStress + siltStress + timerStress + depthStress);
    }
    else if (!config.dynamicReactivity) {
        tensionLevel = 0.35;
    }
    const activeScale = config.dynamicReactivity && tensionLevel >= 0.65 && config.preset === 'abyssal-drift'
        ? 'phrygian'
        : presetSpec.scale;
    const synthOn = config.enabled;
    const reactiveDepth = config.dynamicReactivity ? depth : 0.35;
    const reactiveSpeed = config.dynamicReactivity ? speed : 0.2;
    // Hydrostatic water pressure & hull creak filter parameters
    const derivedPressureAtm = Number((1 + depth * 5.2).toFixed(2));
    const pressureAtm = Number.isFinite(telemetry.pressureAtm)
        ? Math.max(1, Number(telemetry.pressureAtm))
        : derivedPressureAtm;
    const rawPressureIntensity = Number.isFinite(telemetry.pressureIntensity)
        ? clampUnit(Number(telemetry.pressureIntensity), depth)
        : clampUnit(Math.pow(depth, 1.28) * 0.85 + (telemetry.inLowVisibility ? 0.14 : 0), 0);
    const effectivePressure = config.dynamicReactivity ? rawPressureIntensity : 0.32;
    const rawCreakStress = Number.isFinite(telemetry.hullCreakStress)
        ? clampUnit(Number(telemetry.hullCreakStress), rawPressureIntensity)
        : clampUnit(rawPressureIntensity * (1 + (1 - hull) * 0.5), 0);
    const effectiveCreakStress = config.dynamicReactivity ? rawCreakStress : 0.32;
    const pressureMuffleHz = Number.isFinite(telemetry.pressureMuffleHz)
        ? Math.max(1200, Math.round(Number(telemetry.pressureMuffleHz)))
        : Math.round(14500 * Math.pow(0.16, Math.pow(effectivePressure, 1.15)));
    // Muffle master filter when paused, or compress progressively with atmospheric water pressure & silt
    const baseMasterCutoff = config.dynamicReactivity ? pressureMuffleHz : 14500;
    const siltCutoff = telemetry.inLowVisibility && config.dynamicReactivity
        ? Math.min(baseMasterCutoff, 2400)
        : baseMasterCutoff;
    const masterLowpassHz = telemetry.isPaused ? 680 : siltCutoff;
    // Ocean currents swell louder with hydro-speed and deepen in cutoff as you descend
    const oceanFilterHz = Math.round(520 - reactiveDepth * 230 + reactiveSpeed * 280);
    const oceanGain = synthOn
        ? Number((config.oceanCurrents * (0.12 + reactiveSpeed * 0.075)).toFixed(4))
        : 0;
    // Abyssal drone thickens and warms at deeper pressure zones
    const droneFilterHz = Math.round(270 - reactiveDepth * 95 + tensionLevel * 110);
    const droneGain = synthOn
        ? Number((config.abyssalDrone * (0.095 + reactiveDepth * 0.055)).toFixed(4))
        : 0;
    // Hydrophone chimes float cleanly above the drone; slightly busier on title/exploration
    const chimeGain = synthOn ? Number((config.sonarChimes * 0.11).toFixed(4)) : 0;
    const chimeIntervalSec = Number(Math.max(1.35, 3.6 - config.sonarChimes * 1.15 - tensionLevel * 0.55).toFixed(2));
    // Tension pulse swells dynamically with danger or holds a subtle steady pulse if manual
    const tensionGain = synthOn
        ? Number((config.tensionPulse * (0.025 + tensionLevel * 0.135)).toFixed(4))
        : 0;
    const tensionTempoBpm = Math.round(52 + tensionLevel * 62);
    // Hull creak resonant audio filter & procedural metallic groan parameters
    const creakFilterHz = Number.isFinite(telemetry.creakFilterHz) && config.dynamicReactivity
        ? Math.round(Number(telemetry.creakFilterHz))
        : Math.round(1120 - effectivePressure * 780);
    const creakFilterQ = Number.isFinite(telemetry.creakFilterQ) && config.dynamicReactivity
        ? Number(telemetry.creakFilterQ)
        : Number((2.4 + effectivePressure * 7.2).toFixed(2));
    const creakPitchHz = Number.isFinite(telemetry.creakPitchHz) && config.dynamicReactivity
        ? Math.round(Number(telemetry.creakPitchHz))
        : Math.round(162 - effectivePressure * 88);
    const creakBase = Number.isFinite(telemetry.creakBaseGain) && config.dynamicReactivity
        ? Number(telemetry.creakBaseGain)
        : effectiveCreakStress < 0.12
            ? 0
            : 0.02 + effectiveCreakStress * 0.135;
    const creakGain = synthOn
        ? Number((config.hullCreaks * creakBase).toFixed(4))
        : 0;
    const creakIntervalSec = !synthOn || config.hullCreaks <= 0.01
        ? Number.POSITIVE_INFINITY
        : Number.isFinite(telemetry.creakIntervalSec) && config.dynamicReactivity
            ? Number(telemetry.creakIntervalSec)
            : effectiveCreakStress < 0.18
                ? Number.POSITIVE_INFINITY
                : Number(Math.max(2.2, 8.6 - effectiveCreakStress * 6.2).toFixed(2));
    return {
        masterGain: config.masterVolume,
        sfxGain: config.sfxVolume,
        ambientBusGain: synthOn ? config.ambientVolume * (telemetry.isPaused ? 0.58 : 1) : 0,
        masterLowpassHz,
        oceanGain,
        oceanFilterHz,
        droneGain,
        droneFilterHz,
        chimeGain,
        chimeIntervalSec,
        tensionGain,
        tensionTempoBpm,
        tensionLevel: Number(tensionLevel.toFixed(3)),
        activeScale,
        pressureAtm: Number(pressureAtm.toFixed(2)),
        pressureIntensity: Number(effectivePressure.toFixed(3)),
        creakGain,
        creakFilterHz,
        creakFilterQ,
        creakPitchHz,
        creakIntervalSec,
    };
}
/**
 * Picks a musical note frequency from the active modal scale using a step index
 * and subtle octave lift for organic generative phrasing.
 */
export function pickNextChimeFrequency(scaleId, stepIndex, depthRatio) {
    const notes = AMBIENT_SCALES[scaleId] ?? AMBIENT_SCALES.dorian;
    // Deterministic pleasing modal walk pattern (avoids monotonous linear stepping)
    const walkOffsets = [0, 2, 4, 3, 5, 1, 6, 4, 7, 2, 5, 3];
    const idx = walkOffsets[Math.abs(stepIndex) % walkOffsets.length] % notes.length;
    const baseHz = notes[idx];
    // Deeper trenches shift chimes slightly lower/warmer; shallow water shimmers an octave brighter
    if (depthRatio > 0.72 && stepIndex % 3 === 0) {
        return Number((baseHz * 0.5).toFixed(2));
    }
    if (depthRatio < 0.25 && stepIndex % 4 === 0) {
        return Number((baseHz * 2).toFixed(2));
    }
    return baseHz;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { AMBIENT_SCALES, applyAudioPreset, AUDIO_PRESET_LIST, computeDynamicAudioTargets, DEFAULT_AMBIENT_TELEMETRY, DEFAULT_AUDIO_MIXER_CONFIG, pickNextChimeFrequency, sanitizeAudioMixerConfig, } from './ambientMixer.js';
test('Audio soundscape presets are distinct, valid, and apply cleanly', () => {
    assert.equal(AUDIO_PRESET_LIST.length, 4);
    const names = new Set(AUDIO_PRESET_LIST.map((p) => p.name));
    assert.equal(names.size, 4);
    const noir = applyAudioPreset(DEFAULT_AUDIO_MIXER_CONFIG, 'sonar-noir');
    assert.equal(noir.preset, 'sonar-noir');
    assert.equal(noir.enabled, true);
    assert.ok(noir.tensionPulse > DEFAULT_AUDIO_MIXER_CONFIG.tensionPulse);
    const calm = applyAudioPreset(noir, 'pelagic-calm');
    assert.equal(calm.preset, 'pelagic-calm');
    assert.ok(calm.oceanCurrents > calm.tensionPulse);
});
test('sanitizeAudioMixerConfig clamps out-of-range faders and recovers invalid inputs', () => {
    const sanitized = sanitizeAudioMixerConfig({
        enabled: 'yes',
        preset: 'invalid-preset',
        masterVolume: 2.5,
        sfxVolume: -0.4,
        ambientVolume: Number.NaN,
        oceanCurrents: 0.42,
        abyssalDrone: 1.9,
        sonarChimes: -1,
        tensionPulse: 0.66,
        dynamicReactivity: false,
    });
    assert.equal(sanitized.enabled, true);
    assert.equal(sanitized.preset, 'abyssal-drift');
    assert.equal(sanitized.masterVolume, 1);
    assert.equal(sanitized.sfxVolume, 0);
    assert.equal(sanitized.ambientVolume, DEFAULT_AUDIO_MIXER_CONFIG.ambientVolume);
    assert.equal(sanitized.oceanCurrents, 0.42);
    assert.equal(sanitized.abyssalDrone, 1);
    assert.equal(sanitized.sonarChimes, 0);
    assert.equal(sanitized.tensionPulse, 0.66);
    assert.equal(sanitized.dynamicReactivity, false);
});
test('computeDynamicAudioTargets modulates ocean cutoff, drone warmth, tension pulse, and pause muffling', () => {
    const shallowCalm = computeDynamicAudioTargets(DEFAULT_AUDIO_MIXER_CONFIG, {
        ...DEFAULT_AMBIENT_TELEMETRY,
        isTitle: false,
        depthRatio: 0.1,
        speedRatio: 0.1,
        airRatio: 0.95,
        hullRatio: 1,
        inLowVisibility: false,
        hasActiveTimer: false,
    });
    const deepDanger = computeDynamicAudioTargets(DEFAULT_AUDIO_MIXER_CONFIG, {
        ...DEFAULT_AMBIENT_TELEMETRY,
        isTitle: false,
        depthRatio: 0.92,
        speedRatio: 0.85,
        airRatio: 0.15,
        hullRatio: 0.33,
        inLowVisibility: true,
        hasActiveTimer: true,
    });
    assert.ok(deepDanger.droneGain > shallowCalm.droneGain, 'Deeper trench should boost abyssal drone');
    assert.ok(deepDanger.oceanGain > shallowCalm.oceanGain, 'Faster currents should boost ocean wash');
    assert.ok(deepDanger.tensionLevel > 0.8, 'Critical air/hull/silt/timer must push high tension');
    assert.ok(deepDanger.tensionGain > shallowCalm.tensionGain * 2, 'Tension pulse must swell in danger');
    assert.ok(deepDanger.tensionTempoBpm > shallowCalm.tensionTempoBpm + 30, 'Tension BPM must accelerate');
    assert.equal(deepDanger.activeScale, 'phrygian', 'High danger shifts default drift into Phrygian');
    assert.ok(deepDanger.creakGain > shallowCalm.creakGain, 'Deeper trench must amplify hull creaks');
    assert.ok(deepDanger.creakFilterHz < shallowCalm.creakFilterHz, 'Deep pressure lowers creak bandpass cutoff');
    assert.ok(deepDanger.creakFilterQ > shallowCalm.creakFilterQ, 'Deep pressure sharpens hull creak resonance Q');
    assert.ok(deepDanger.masterLowpassHz < shallowCalm.masterLowpassHz, 'Deep pressure compresses master highs');
    const paused = computeDynamicAudioTargets(DEFAULT_AUDIO_MIXER_CONFIG, {
        ...DEFAULT_AMBIENT_TELEMETRY,
        isPaused: true,
        isTitle: false,
    });
    assert.ok(paused.masterLowpassHz < 800, 'Paused state should muffle master low-pass filter');
    const disabled = computeDynamicAudioTargets({ ...DEFAULT_AUDIO_MIXER_CONFIG, enabled: false }, deepDanger ? { ...DEFAULT_AMBIENT_TELEMETRY, isTitle: false } : DEFAULT_AMBIENT_TELEMETRY);
    assert.equal(disabled.ambientBusGain, 0);
    assert.equal(disabled.oceanGain, 0);
    assert.equal(disabled.droneGain, 0);
    assert.equal(disabled.tensionGain, 0);
    assert.equal(disabled.creakGain, 0);
});
test('pickNextChimeFrequency selects valid frequencies within scale octave bounds', () => {
    for (const scaleId of Object.keys(AMBIENT_SCALES)) {
        const baseNotes = AMBIENT_SCALES[scaleId];
        const minHz = Math.min(...baseNotes) * 0.5;
        const maxHz = Math.max(...baseNotes) * 2;
        for (let step = 0; step < 12; step++) {
            const hz = pickNextChimeFrequency(scaleId, step, step % 2 === 0 ? 0.85 : 0.15);
            assert.ok(hz >= minHz && hz <= maxHz, `Chime ${hz}Hz out of range for ${scaleId}`);
        }
    }
});

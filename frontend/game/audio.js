import { computeDynamicAudioTargets, DEFAULT_AMBIENT_TELEMETRY, loadAudioMixerConfigFromStorage, pickNextChimeFrequency, saveAudioMixerConfigToStorage, } from './ambientMixer.js';
class SoundEngine {
    ctx = null;
    noiseBuffer = null;
    oceanNoiseBuffer = null;
    muted = false;
    lastValveTick = 0;
    // Master & bus routing
    masterGain = null;
    masterFilter = null;
    sfxBus = null;
    ambientBus = null;
    // Continuous procedural deep-sea synth nodes
    ambientInitialized = false;
    oceanFilter = null;
    oceanGain = null;
    droneFilter = null;
    droneGain = null;
    hullCreakFilter = null;
    hullCreakBus = null;
    hullStrainGain = null;
    // Interactive mixer config, telemetry & procedural note schedulers
    mixerConfig = loadAudioMixerConfigFromStorage();
    telemetry = { ...DEFAULT_AMBIENT_TELEMETRY };
    liveTargets = computeDynamicAudioTargets(this.mixerConfig, this.telemetry);
    chimeTimer = 1.4;
    chimeStep = 0;
    pulseTimer = 0;
    pulseBeatIdx = 0;
    creakTimer = 2.1;
    creakStep = 0;
    creakPulse = 0;
    isMuted() {
        return this.muted;
    }
    setMuted(value) {
        this.muted = value;
        this.applyAudioTargets(0.06);
    }
    toggleMute() {
        this.muted = !this.muted;
        if (!this.muted) {
            this.unlock();
            this.applyAudioTargets(0.08);
            this.playUiClick();
        }
        else {
            this.applyAudioTargets(0.05);
        }
        return this.muted;
    }
    getMixerConfig() {
        return { ...this.mixerConfig };
    }
    setMixerConfig(next) {
        this.mixerConfig = saveAudioMixerConfigToStorage(next);
        this.liveTargets = computeDynamicAudioTargets(this.mixerConfig, this.telemetry);
        if (this.mixerConfig.enabled && !this.muted && this.ctx && this.ctx.state === 'running') {
            this.ensureAmbientGraph(this.ctx);
        }
        this.applyAudioTargets(0.08);
        return { ...this.mixerConfig };
    }
    getLiveTargets() {
        return { ...this.liveTargets };
    }
    getCreakPulse() {
        return this.creakPulse;
    }
    unlock() {
        if (typeof window === 'undefined')
            return;
        if (!this.ctx) {
            const AudioCtx = window.AudioContext ||
                window.webkitAudioContext;
            if (!AudioCtx)
                return;
            this.ctx = new AudioCtx();
            this.noiseBuffer = this.createNoiseBuffer(this.ctx, 1.2);
            this.oceanNoiseBuffer = this.createNoiseBuffer(this.ctx, 3.2);
            this.ensureMasterGraph(this.ctx);
        }
        if (this.ctx.state === 'suspended') {
            void this.ctx
                .resume()
                .then(() => {
                if (this.ctx && this.ctx.state === 'running') {
                    this.ensureAmbientGraph(this.ctx);
                    this.applyAudioTargets(0.18);
                }
            })
                .catch(() => { });
        }
        else if (this.ctx.state === 'running') {
            this.ensureAmbientGraph(this.ctx);
            this.applyAudioTargets(0.14);
        }
    }
    createNoiseBuffer(ctx, durationSec) {
        const sampleRate = ctx.sampleRate;
        const length = Math.max(1, Math.floor(sampleRate * durationSec));
        const buffer = ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
            const white = Math.random() * 2 - 1;
            // Gently pink-weighted noise for organic water & pressurized air timbre
            data[i] = (lastOut + 0.08 * white) / 1.08;
            lastOut = data[i];
            data[i] *= 2.8;
        }
        // Crossfade last 256 samples with first 256 for click-free looping
        const fadeLen = Math.min(256, Math.floor(length / 8));
        for (let i = 0; i < fadeLen; i++) {
            const t = i / fadeLen;
            const tailIdx = length - fadeLen + i;
            data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
        }
        return buffer;
    }
    ensureMasterGraph(ctx) {
        if (this.masterGain && this.sfxBus && this.ambientBus && this.masterFilter)
            return;
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 18;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.008;
        compressor.release.value = 0.2;
        const masterFilter = ctx.createBiquadFilter();
        masterFilter.type = 'lowpass';
        masterFilter.frequency.value = this.liveTargets.masterLowpassHz;
        masterFilter.Q.value = 0.7;
        const masterGain = ctx.createGain();
        masterGain.gain.value = this.muted ? 0 : this.liveTargets.masterGain;
        const sfxBus = ctx.createGain();
        sfxBus.gain.value = this.liveTargets.sfxGain;
        const ambientBus = ctx.createGain();
        ambientBus.gain.value = this.liveTargets.ambientBusGain;
        sfxBus.connect(masterGain);
        ambientBus.connect(masterGain);
        masterGain.connect(masterFilter);
        masterFilter.connect(compressor);
        compressor.connect(ctx.destination);
        this.masterGain = masterGain;
        this.masterFilter = masterFilter;
        this.sfxBus = sfxBus;
        this.ambientBus = ambientBus;
    }
    ensureAmbientGraph(ctx) {
        this.ensureMasterGraph(ctx);
        if (this.ambientInitialized || !this.ambientBus)
            return;
        this.ambientInitialized = true;
        const now = ctx.currentTime;
        // 1. Ocean Currents Layer: looping pink-noise wash with slow organic LFO swell
        if (this.oceanNoiseBuffer) {
            const oceanSrc = ctx.createBufferSource();
            oceanSrc.buffer = this.oceanNoiseBuffer;
            oceanSrc.loop = true;
            const oceanFilter = ctx.createBiquadFilter();
            oceanFilter.type = 'lowpass';
            oceanFilter.frequency.setValueAtTime(this.liveTargets.oceanFilterHz, now);
            oceanFilter.Q.value = 1.5;
            const oceanLfo = ctx.createOscillator();
            oceanLfo.type = 'sine';
            oceanLfo.frequency.setValueAtTime(0.09, now);
            const oceanLfoGain = ctx.createGain();
            oceanLfoGain.gain.setValueAtTime(70, now);
            oceanLfo.connect(oceanLfoGain);
            oceanLfoGain.connect(oceanFilter.frequency);
            const oceanGain = ctx.createGain();
            oceanGain.gain.setValueAtTime(0.0001, now);
            oceanSrc.connect(oceanFilter);
            oceanFilter.connect(oceanGain);
            oceanGain.connect(this.ambientBus);
            oceanSrc.start(now);
            oceanLfo.start(now);
            this.oceanFilter = oceanFilter;
            this.oceanGain = oceanGain;
        }
        // 2. Abyssal Drone Layer: warm detuned sub-bass + fifth harmonic hull resonance
        const droneFilter = ctx.createBiquadFilter();
        droneFilter.type = 'lowpass';
        droneFilter.frequency.setValueAtTime(this.liveTargets.droneFilterHz, now);
        droneFilter.Q.value = 1.15;
        const droneLfo = ctx.createOscillator();
        droneLfo.type = 'sine';
        droneLfo.frequency.setValueAtTime(0.065, now);
        const droneLfoGain = ctx.createGain();
        droneLfoGain.gain.setValueAtTime(34, now);
        droneLfo.connect(droneLfoGain);
        droneLfoGain.connect(droneFilter.frequency);
        const droneGain = ctx.createGain();
        droneGain.gain.setValueAtTime(0.0001, now);
        const voices = [
            { type: 'sine', hz: 55.0, level: 0.56 },
            { type: 'triangle', hz: 110.35, level: 0.24 },
            { type: 'sine', hz: 164.81, level: 0.16 },
        ];
        for (const v of voices) {
            const osc = ctx.createOscillator();
            const vg = ctx.createGain();
            osc.type = v.type;
            osc.frequency.setValueAtTime(v.hz, now);
            vg.gain.setValueAtTime(v.level, now);
            osc.connect(vg);
            vg.connect(droneFilter);
            osc.start(now);
        }
        droneFilter.connect(droneGain);
        droneGain.connect(this.ambientBus);
        droneLfo.start(now);
        this.droneFilter = droneFilter;
        this.droneGain = droneGain;
        // 3. Depth-Scaled Resonant Hull Creak Audio Filter Bus + Subtle Steel Strain Bed
        const hullCreakFilter = ctx.createBiquadFilter();
        hullCreakFilter.type = 'bandpass';
        hullCreakFilter.frequency.setValueAtTime(this.liveTargets.creakFilterHz, now);
        hullCreakFilter.Q.setValueAtTime(this.liveTargets.creakFilterQ, now);
        const hullCreakBus = ctx.createGain();
        hullCreakBus.gain.setValueAtTime(1, now);
        hullCreakFilter.connect(hullCreakBus);
        hullCreakBus.connect(this.ambientBus);
        // Subtle continuous low-frequency metallic bulkhead tension hum scaled by deep pressure
        if (this.oceanNoiseBuffer) {
            const strainSrc = ctx.createBufferSource();
            strainSrc.buffer = this.oceanNoiseBuffer;
            strainSrc.loop = true;
            const strainRes = ctx.createBiquadFilter();
            strainRes.type = 'bandpass';
            strainRes.frequency.setValueAtTime(210, now);
            strainRes.Q.value = 6.5;
            const strainGain = ctx.createGain();
            strainGain.gain.setValueAtTime(0.0001, now);
            strainSrc.connect(strainRes);
            strainRes.connect(strainGain);
            strainGain.connect(hullCreakFilter);
            strainSrc.start(now);
            this.hullStrainGain = strainGain;
        }
        this.hullCreakFilter = hullCreakFilter;
        this.hullCreakBus = hullCreakBus;
    }
    applyAudioTargets(timeConstant = 0.14) {
        if (!this.ctx)
            return;
        const now = this.ctx.currentTime;
        const t = this.liveTargets;
        const tc = Math.max(0.02, timeConstant);
        if (this.masterGain) {
            this.masterGain.gain.setTargetAtTime(this.muted ? 0 : t.masterGain, now, tc);
        }
        if (this.sfxBus) {
            this.sfxBus.gain.setTargetAtTime(t.sfxGain, now, tc);
        }
        if (this.ambientBus) {
            this.ambientBus.gain.setTargetAtTime(this.muted ? 0 : t.ambientBusGain, now, tc);
        }
        if (this.masterFilter) {
            this.masterFilter.frequency.setTargetAtTime(t.masterLowpassHz, now, tc);
        }
        if (this.oceanGain) {
            this.oceanGain.gain.setTargetAtTime(t.oceanGain, now, tc);
        }
        if (this.oceanFilter) {
            this.oceanFilter.frequency.setTargetAtTime(t.oceanFilterHz, now, tc * 1.4);
        }
        if (this.droneGain) {
            this.droneGain.gain.setTargetAtTime(t.droneGain, now, tc);
        }
        if (this.droneFilter) {
            this.droneFilter.frequency.setTargetAtTime(t.droneFilterHz, now, tc * 1.4);
        }
        if (this.hullCreakFilter) {
            this.hullCreakFilter.frequency.setTargetAtTime(t.creakFilterHz, now, tc * 1.3);
            this.hullCreakFilter.Q.setTargetAtTime(t.creakFilterQ, now, tc * 1.3);
        }
        if (this.hullStrainGain) {
            const strainLevel = this.mixerConfig.enabled && t.pressureIntensity > 0.28
                ? t.creakGain * 0.42 * t.pressureIntensity
                : 0;
            this.hullStrainGain.gain.setTargetAtTime(strainLevel, now, tc * 1.8);
        }
    }
    /**
     * Called each frame from GameEngine to smoothly modulate the procedural deep-sea
     * synth layers and schedule generative hydrophone chimes & tension pulses.
     */
    updateAmbient(dt, telemetry) {
        this.telemetry = telemetry;
        this.liveTargets = computeDynamicAudioTargets(this.mixerConfig, telemetry);
        if (this.creakPulse > 0) {
            this.creakPulse = Math.max(0, this.creakPulse - dt * 1.35);
        }
        // Track procedural hull-creak surge cadence even before audio unlock so visual pulse stays synced
        if (!telemetry.isPaused &&
            !telemetry.isTitle &&
            Number.isFinite(this.liveTargets.creakIntervalSec) &&
            this.liveTargets.pressureIntensity >= 0.22) {
            this.creakTimer += dt;
            if (this.creakTimer >= this.liveTargets.creakIntervalSec) {
                this.creakTimer = 0;
                this.creakStep += 1;
                this.creakPulse = Math.min(1, 0.45 + this.liveTargets.pressureIntensity * 0.55);
                if (!this.muted &&
                    this.ctx &&
                    this.ctx.state === 'running' &&
                    this.mixerConfig.enabled &&
                    this.liveTargets.creakGain > 0.004) {
                    this.ensureAmbientGraph(this.ctx);
                    this.triggerHullCreak(this.ctx, this.liveTargets.creakGain, this.liveTargets.creakPitchHz, this.liveTargets.pressureIntensity, this.creakStep);
                }
            }
        }
        if (this.muted || !this.ctx || this.ctx.state !== 'running')
            return;
        this.ensureAmbientGraph(this.ctx);
        this.applyAudioTargets(0.18);
        if (!this.mixerConfig.enabled || !this.ambientBus)
            return;
        // 3. Generative Hydrophone Chimes
        if (this.liveTargets.chimeGain > 0.004) {
            this.chimeTimer += dt;
            if (this.chimeTimer >= this.liveTargets.chimeIntervalSec) {
                this.chimeTimer = 0;
                const hz = pickNextChimeFrequency(this.liveTargets.activeScale, this.chimeStep, telemetry.depthRatio);
                this.chimeStep += 1;
                this.triggerHydrophoneChime(this.ctx, hz, this.liveTargets.chimeGain);
            }
        }
        // 4. Dynamic Pressure Tension Pulse
        if (this.liveTargets.tensionGain > 0.005 && !telemetry.isPaused) {
            const beatSec = 60 / Math.max(40, this.liveTargets.tensionTempoBpm);
            this.pulseTimer += dt;
            if (this.pulseTimer >= beatSec) {
                this.pulseTimer -= beatSec;
                const isPrimaryBeat = this.pulseBeatIdx % 2 === 0;
                this.pulseBeatIdx += 1;
                this.triggerTensionPulse(this.ctx, this.liveTargets.tensionGain, this.liveTargets.tensionLevel, isPrimaryBeat);
            }
        }
    }
    /**
     * Immediately auditions the active procedural soundscape preset & stem levels
     * when adjusting sliders inside the Audio Mixer settings tab.
     */
    auditionAmbientMix() {
        this.unlock();
        const ctx = this.getReadyContext();
        if (!ctx || !this.ambientBus)
            return;
        this.ensureAmbientGraph(ctx);
        this.applyAudioTargets(0.06);
        const hzA = pickNextChimeFrequency(this.liveTargets.activeScale, this.chimeStep, 0.35);
        const hzB = pickNextChimeFrequency(this.liveTargets.activeScale, this.chimeStep + 2, 0.35);
        this.chimeStep += 1;
        const level = Math.max(0.06, this.liveTargets.chimeGain || 0.075);
        this.triggerHydrophoneChime(ctx, hzA, level);
        this.triggerHydrophoneChime(ctx, hzB, level * 0.72, 0.22);
        if (this.liveTargets.tensionGain > 0.005) {
            this.triggerTensionPulse(ctx, Math.max(0.07, this.liveTargets.tensionGain), 0.6, true);
        }
        if (this.mixerConfig.hullCreaks > 0.05) {
            this.creakPulse = 0.85;
            this.triggerHullCreak(ctx, Math.max(0.08, this.mixerConfig.hullCreaks * 0.11), Math.min(130, this.liveTargets.creakPitchHz || 110), Math.max(0.55, this.liveTargets.pressureIntensity), this.creakStep + 1);
        }
    }
    /**
     * Procedural metallic submarine hull creak / pressure groan routed through
     * the depth-scaled resonant hullCreakFilter bandpass node.
     */
    triggerHullCreak(ctx, peakGain, basePitchHz, pressureIntensity, variantStep) {
        const dest = this.hullCreakFilter ?? this.ambientBus;
        if (!dest)
            return;
        const now = ctx.currentTime;
        const dur = 0.85 + pressureIntensity * 0.95;
        const pitchJitter = 0.88 + ((variantStep * 37) % 25) * 0.01;
        const startHz = Math.max(48, basePitchHz * pitchJitter);
        const bendDown = variantStep % 2 === 0;
        const endHz = bendDown ? startHz * 0.68 : startHz * 1.18;
        // 1. Primary stressed-steel bulkhead groan with stick-slip FM wobble
        const oscA = ctx.createOscillator();
        oscA.type = 'sawtooth';
        oscA.frequency.setValueAtTime(startHz, now);
        oscA.frequency.exponentialRampToValueAtTime(Math.max(36, endHz), now + dur * 0.92);
        const oscB = ctx.createOscillator();
        oscB.type = 'triangle';
        oscB.frequency.setValueAtTime(startHz * 1.49, now);
        oscB.frequency.exponentialRampToValueAtTime(Math.max(48, endHz * 1.47), now + dur * 0.92);
        // Irregular stick-slip metal creak vibrato LFO
        const slipLfo = ctx.createOscillator();
        slipLfo.type = 'sine';
        slipLfo.frequency.setValueAtTime(4.8 + pressureIntensity * 4.5, now);
        const slipDepth = ctx.createGain();
        slipDepth.gain.setValueAtTime(5 + pressureIntensity * 9, now);
        slipLfo.connect(slipDepth);
        slipDepth.connect(oscA.frequency);
        slipDepth.connect(oscB.frequency);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peakGain * 0.82, now + dur * 0.24);
        env.gain.linearRampToValueAtTime(peakGain * 0.48, now + dur * 0.62);
        env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        const oscBGain = ctx.createGain();
        oscBGain.gain.setValueAtTime(0.42, now);
        oscA.connect(env);
        oscB.connect(oscBGain);
        oscBGain.connect(env);
        env.connect(dest);
        oscA.start(now);
        oscB.start(now);
        slipLfo.start(now);
        oscA.stop(now + dur + 0.04);
        oscB.stop(now + dur + 0.04);
        slipLfo.stop(now + dur + 0.04);
        // 2. High-pressure metallic rivet ping transient when deep under load
        if (pressureIntensity > 0.42 && this.ambientBus) {
            const pingTime = now + dur * 0.18;
            const rivet = ctx.createOscillator();
            rivet.type = 'sine';
            rivet.frequency.setValueAtTime(1280 + (variantStep % 4) * 190, pingTime);
            rivet.frequency.exponentialRampToValueAtTime(640, pingTime + 0.24);
            const rg = ctx.createGain();
            rg.gain.setValueAtTime(0.0001, pingTime);
            rg.gain.linearRampToValueAtTime(peakGain * 0.26 * pressureIntensity, pingTime + 0.008);
            rg.gain.exponentialRampToValueAtTime(0.0001, pingTime + 0.26);
            rivet.connect(rg);
            rg.connect(this.ambientBus);
            rivet.start(pingTime);
            rivet.stop(pingTime + 0.28);
        }
    }
    triggerHydrophoneChime(ctx, freqHz, peakGain, delayOffset = 0) {
        if (!this.ambientBus)
            return;
        const now = ctx.currentTime + delayOffset;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1800, now);
        filter.frequency.exponentialRampToValueAtTime(560, now + 1.65);
        const body = ctx.createOscillator();
        body.type = 'sine';
        body.frequency.setValueAtTime(freqHz, now);
        const overtone = ctx.createOscillator();
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(freqHz * 2.003, now);
        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.22, now);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peakGain, now + 0.055);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
        body.connect(filter);
        overtone.connect(overtoneGain);
        overtoneGain.connect(filter);
        filter.connect(env);
        env.connect(this.ambientBus);
        body.start(now);
        overtone.start(now);
        body.stop(now + 1.9);
        overtone.stop(now + 1.9);
        // Subtle underwater acoustic echo tap
        const echoTime = now + 0.36;
        const echoOsc = ctx.createOscillator();
        echoOsc.type = 'sine';
        echoOsc.frequency.setValueAtTime(freqHz * 0.998, echoTime);
        const echoEnv = ctx.createGain();
        echoEnv.gain.setValueAtTime(0.0001, echoTime);
        echoEnv.gain.linearRampToValueAtTime(peakGain * 0.28, echoTime + 0.04);
        echoEnv.gain.exponentialRampToValueAtTime(0.0001, echoTime + 1.2);
        echoOsc.connect(echoEnv);
        echoEnv.connect(this.ambientBus);
        echoOsc.start(echoTime);
        echoOsc.stop(echoTime + 1.25);
    }
    triggerTensionPulse(ctx, peakGain, tensionLevel, isPrimary) {
        if (!this.ambientBus)
            return;
        const now = ctx.currentTime;
        const accent = isPrimary ? 1 : 0.62;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isPrimary ? 66 : 56, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(peakGain * accent, now + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
        osc.connect(g);
        g.connect(this.ambientBus);
        osc.start(now);
        osc.stop(now + 0.28);
        // At elevated tension (>0.45), layer a subtle distant metallic sonar pressure tick
        if (tensionLevel > 0.45 && isPrimary) {
            const tick = ctx.createOscillator();
            tick.type = 'triangle';
            tick.frequency.setValueAtTime(920 + tensionLevel * 320, now + 0.01);
            const tg = ctx.createGain();
            tg.gain.setValueAtTime(0.0001, now + 0.01);
            tg.gain.linearRampToValueAtTime(peakGain * 0.22 * tensionLevel, now + 0.02);
            tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
            tick.connect(tg);
            tg.connect(this.ambientBus);
            tick.start(now + 0.01);
            tick.stop(now + 0.16);
        }
    }
    getSfxBus(ctx) {
        this.ensureMasterGraph(ctx);
        return this.sfxBus ?? ctx.destination;
    }
    getReadyContext() {
        if (this.muted)
            return null;
        if (!this.ctx)
            this.unlock();
        if (!this.ctx || this.ctx.state !== 'running')
            return null;
        this.ensureMasterGraph(this.ctx);
        return this.ctx;
    }
    playUiClick() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.055);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.connect(gain);
        gain.connect(this.getSfxBus(ctx));
        osc.start(now);
        osc.stop(now + 0.075);
    }
    /**
     * Periodic valve pulse while holding inflate (blowing compressed air) or flood (taking on water)
     */
    playBuoyancyTick(direction, density) {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        if (now - this.lastValveTick < 0.095)
            return;
        this.lastValveTick = now;
        const jitter = 0.92 + Math.random() * 0.16;
        // 1. Filtered pressurized air hiss or water intake rumble
        if (this.noiseBuffer) {
            const noise = ctx.createBufferSource();
            noise.buffer = this.noiseBuffer;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.Q.value = direction === -1 ? 2.4 : 1.6;
            const baseFreq = direction === -1 ? 1450 : 420;
            filter.frequency.setValueAtTime(baseFreq * jitter, now);
            filter.frequency.exponentialRampToValueAtTime((direction === -1 ? 2100 : 240) * jitter, now + 0.085);
            const nGain = ctx.createGain();
            nGain.gain.setValueAtTime(0.001, now);
            nGain.gain.linearRampToValueAtTime(direction === -1 ? 0.055 : 0.065, now + 0.015);
            nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
            noise.connect(filter);
            filter.connect(nGain);
            nGain.connect(this.getSfxBus(ctx));
            noise.start(now, Math.random() * 0.5, 0.1);
        }
        // 2. Pitch-mapped bubble / ballast tone
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const normLightness = Math.max(0, Math.min(1, (1.6 - density) / 1.15));
        const startFreq = (direction === -1 ? 300 + normLightness * 340 : 270 - (1 - normLightness) * 110) * jitter;
        const endFreq = direction === -1 ? startFreq * 1.32 : startFreq * 0.78;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startFreq, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(85, endFreq), now + 0.075);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.06, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        osc.connect(gain);
        gain.connect(this.getSfxBus(ctx));
        osc.start(now);
        osc.stop(now + 0.09);
    }
    /**
     * Tactile confirmation chime when an object crosses Floating / Neutral / Sinking buoyancy state
     */
    playBuoyancyStateShift(state) {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const freqs = state === 'floating' ? [440, 622] : state === 'sinking' ? [340, 220] : [392, 523];
        freqs.forEach((f, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = idx === 0 ? 'triangle' : 'sine';
            const t0 = now + idx * 0.045;
            osc.frequency.setValueAtTime(f, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(0.075, t0 + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
            osc.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + 0.15);
        });
    }
    /**
     * Layered water entry/exit splash: bandpass noise burst + low plunge thump + staggered droplet blips
     */
    playWaterSplash(intensity = 0.8) {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const amp = Math.max(0.3, Math.min(1, intensity));
        // Noise spray sweep
        if (this.noiseBuffer) {
            const noise = ctx.createBufferSource();
            noise.buffer = this.noiseBuffer;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.Q.value = 0.9;
            filter.frequency.setValueAtTime(1400 * (0.85 + amp * 0.35), now);
            filter.frequency.exponentialRampToValueAtTime(280, now + 0.28);
            const nGain = ctx.createGain();
            nGain.gain.setValueAtTime(0.001, now);
            nGain.gain.linearRampToValueAtTime(0.18 * amp, now + 0.018);
            nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
            noise.connect(filter);
            filter.connect(nGain);
            nGain.connect(this.getSfxBus(ctx));
            noise.start(now, Math.random() * 0.3, 0.35);
        }
        // Sub-surface water plunge thump
        const thump = ctx.createOscillator();
        const tGain = ctx.createGain();
        thump.type = 'sine';
        thump.frequency.setValueAtTime(165, now);
        thump.frequency.exponentialRampToValueAtTime(52, now + 0.16);
        tGain.gain.setValueAtTime(0.16 * amp, now);
        tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        thump.connect(tGain);
        tGain.connect(this.getSfxBus(ctx));
        thump.start(now);
        thump.stop(now + 0.19);
        // 3 staggered water droplet blips
        for (let i = 0; i < 3; i++) {
            const drop = ctx.createOscillator();
            const dGain = ctx.createGain();
            const t0 = now + 0.04 + i * 0.042 + Math.random() * 0.02;
            const base = 540 + i * 150 + Math.random() * 90;
            drop.type = 'sine';
            drop.frequency.setValueAtTime(base, t0);
            drop.frequency.exponentialRampToValueAtTime(base * 1.48, t0 + 0.055);
            dGain.gain.setValueAtTime(0.045 * amp, t0);
            dGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.065);
            drop.connect(dGain);
            dGain.connect(this.getSfxBus(ctx));
            drop.start(t0);
            drop.stop(t0 + 0.07);
        }
    }
    playWallBump(intensity = 0.5) {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const amp = Math.max(0.2, Math.min(1, intensity));
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(130 + Math.random() * 25, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
        gain.gain.setValueAtTime(0.11 * amp, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(this.getSfxBus(ctx));
        osc.start(now);
        osc.stop(now + 0.13);
    }
    playMineHit() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        // Metallic crunch + deep underwater blast
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(36, now + 0.32);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(750, now);
        lp.frequency.exponentialRampToValueAtTime(120, now + 0.34);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(this.getSfxBus(ctx));
        osc.start(now);
        osc.stop(now + 0.37);
        if (this.noiseBuffer) {
            const noise = ctx.createBufferSource();
            noise.buffer = this.noiseBuffer;
            const nGain = ctx.createGain();
            nGain.gain.setValueAtTime(0.22, now);
            nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
            noise.connect(nGain);
            nGain.connect(this.getSfxBus(ctx));
            noise.start(now, 0, 0.26);
        }
    }
    playBuoyCollect() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const notes = [587.33, 880, 1174.66]; // D5, A5, D6 sonar brass chime
        notes.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = now + i * 0.055;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(0.09, t0 + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
            osc.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + 0.25);
        });
    }
    playSwitchToggle(on) {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const notes = on ? [330, 494, 659] : [440, 294];
        notes.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = now + i * 0.05;
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t0);
            gain.gain.setValueAtTime(0.09, t0);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
            osc.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + 0.17);
        });
    }
    playGateOpen() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(84, now);
        osc.frequency.linearRampToValueAtTime(126, now + 0.35);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(280, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(this.getSfxBus(ctx));
        osc.start(now);
        osc.stop(now + 0.44);
    }
    playGateClose() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(118, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.32);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(260, now);
        gain.gain.setValueAtTime(0.095, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(this.getSfxBus(ctx));
        osc.start(now);
        osc.stop(now + 0.38);
    }
    playTimerTick(urgent = false) {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(urgent ? 980 : 740, now);
        gain.gain.setValueAtTime(urgent ? 0.08 : 0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(gain);
        gain.connect(this.getSfxBus(ctx));
        osc.start(now);
        osc.stop(now + 0.1);
    }
    playPodSwitch() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(480, now);
        osc.frequency.exponentialRampToValueAtTime(720, now + 0.08);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(gain);
        gain.connect(this.getSfxBus(ctx));
        osc.start(now);
        osc.stop(now + 0.12);
    }
    playAirEmptyWarning() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        [320, 240].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = now + i * 0.11;
            osc.type = 'square';
            osc.frequency.setValueAtTime(freq, t0);
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.value = 600;
            gain.gain.setValueAtTime(0.06, t0);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.1);
            osc.connect(lp);
            lp.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + 0.11);
        });
    }
    /**
     * Win State Jingle: bright nautical brass / sonar major arpeggio with harmonic chord sustain
     */
    playVictoryJingle() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const melody = [
            { f: 523.25, t: 0.0, d: 0.16 }, // C5
            { f: 659.25, t: 0.11, d: 0.16 }, // E5
            { f: 783.99, t: 0.22, d: 0.18 }, // G5
            { f: 1046.5, t: 0.34, d: 0.52 }, // C6
            { f: 783.99, t: 0.34, d: 0.52 }, // G5 harmony
            { f: 659.25, t: 0.34, d: 0.52 }, // E5 harmony
        ];
        melody.forEach((n) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = now + n.t;
            osc.type = n.f > 900 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(n.f, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.d);
            osc.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + n.d + 0.02);
        });
    }
    /**
     * Lose State Jingle: descending minor deep-water pressure horn cadence
     */
    playDefeatJingle() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const notes = [
            { f: 329.63, t: 0.0, d: 0.22 }, // E4
            { f: 293.66, t: 0.18, d: 0.22 }, // D4
            { f: 246.94, t: 0.36, d: 0.24 }, // B3
            { f: 196.0, t: 0.56, d: 0.58 }, // G3
            { f: 130.81, t: 0.56, d: 0.62 }, // C3 sub bass
        ];
        notes.forEach((n) => {
            const osc = ctx.createOscillator();
            const lp = ctx.createBiquadFilter();
            const gain = ctx.createGain();
            const t0 = now + n.t;
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(n.f, t0);
            osc.frequency.exponentialRampToValueAtTime(n.f * 0.96, t0 + n.d);
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(620, t0);
            lp.frequency.exponentialRampToValueAtTime(220, t0 + n.d);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(0.085, t0 + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.d);
            osc.connect(lp);
            lp.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + n.d + 0.03);
        });
    }
    /**
     * Active Submarine Sonar Ping: frequency-distinct acoustic signature
     * - wide (1.2 kHz): classic 1180Hz resonant hydrophone ping
     * - low (0.6 kHz): deep resonant 560Hz low-band directional pulse + canyon echo
     * - high (4.2 kHz): crisp 1960Hz->2120Hz directional high-resolution chirp
     */
    playSonarPing(frequency = 'wide') {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const layers = frequency === 'low'
            ? [
                { freq: 560, endFreq: 528, gain: 0.145, dur: 0.82, delay: 0, type: 'sine' },
                { freq: 1120, endFreq: 1068, gain: 0.04, dur: 0.38, delay: 0, type: 'triangle' },
                { freq: 540, endFreq: 512, gain: 0.052, dur: 0.62, delay: 0.28, type: 'sine' },
            ]
            : frequency === 'high'
                ? [
                    { freq: 1960, endFreq: 2140, gain: 0.11, dur: 0.54, delay: 0, type: 'sine' },
                    { freq: 2940, endFreq: 3180, gain: 0.032, dur: 0.26, delay: 0, type: 'triangle' },
                    { freq: 2040, endFreq: 1940, gain: 0.038, dur: 0.42, delay: 0.22, type: 'sine' },
                ]
                : [
                    { freq: 1180, endFreq: 1142, gain: 0.13, dur: 0.72, delay: 0, type: 'sine' },
                    { freq: 2360, endFreq: 2285, gain: 0.035, dur: 0.34, delay: 0, type: 'sine' },
                    { freq: 1152, endFreq: 1126, gain: 0.042, dur: 0.56, delay: 0.28, type: 'sine' },
                ];
        layers.forEach((layer) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = now + layer.delay;
            osc.type = layer.type;
            osc.frequency.setValueAtTime(layer.freq, t0);
            osc.frequency.exponentialRampToValueAtTime(layer.endFreq, t0 + layer.dur);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(layer.gain, t0 + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + layer.dur);
            osc.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + layer.dur + 0.02);
        });
    }
    /**
     * Subtle acoustic return blip when the sonar wavefront locks onto a hidden contact
     */
    playSonarEcho(kind) {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        if (kind === 'cache' || kind === 'beacon') {
            const notes = kind === 'beacon' ? [1174.66, 1567.98] : [1320, 1760];
            notes.forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                const t0 = now + i * 0.06;
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, t0);
                gain.gain.setValueAtTime(0.065, t0);
                gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
                osc.connect(gain);
                gain.connect(this.getSfxBus(ctx));
                osc.start(t0);
                osc.stop(t0 + 0.15);
            });
            return;
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const startFreq = kind === 'hazard' ? 680 : 940;
        const endFreq = kind === 'hazard' ? 540 : 1060;
        osc.frequency.setValueAtTime(startFreq, now);
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.11);
        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(this.getSfxBus(ctx));
        osc.start(now);
        osc.stop(now + 0.13);
    }
    /**
     * Encrypted Salvage Beacon decrypted by a matching directional sonar beam
     */
    playBeaconDecrypt(frequency) {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        const notes = frequency === 'low'
            ? [440, 554.37, 659.25, 880]
            : [659.25, 880, 1174.66, 1567.98];
        notes.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = now + i * 0.055;
            osc.type = i >= 2 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(freq, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(0.095, t0 + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
            osc.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + 0.26);
        });
    }
    /**
     * Brief scrambled static double-blip when a non-matching sonar band grazes an encrypted beacon
     */
    playEncryptedStatic() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        [340, 260].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const lp = ctx.createBiquadFilter();
            const gain = ctx.createGain();
            const t0 = now + i * 0.065;
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, t0);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.85, t0 + 0.055);
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(920, t0);
            gain.gain.setValueAtTime(0.052, t0);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.065);
            osc.connect(lp);
            lp.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + 0.075);
        });
    }
    /**
     * Secret Salvage Cache pickup chime: warm brass-emerald triad
     */
    playSecretCacheCollect() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        [659.25, 880, 1318.5].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = now + i * 0.065;
            osc.type = i === 2 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(freq, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(0.1, t0 + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
            osc.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + 0.26);
        });
    }
    /**
     * Hydrostatic Pressure Shield Deflect: crystalline forcefield impact absorb
     */
    playShieldDeflect() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        // Resonant forcefield sweep
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(980, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.24);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(gain);
        gain.connect(this.getSfxBus(ctx));
        osc.start(now);
        osc.stop(now + 0.28);
        // High cyan harmonic shimmer
        const shimmer = ctx.createOscillator();
        const shimmerGain = ctx.createGain();
        shimmer.type = 'sine';
        shimmer.frequency.setValueAtTime(1640, now);
        shimmer.frequency.exponentialRampToValueAtTime(1180, now + 0.18);
        shimmerGain.gain.setValueAtTime(0.065, now);
        shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        shimmer.connect(shimmerGain);
        shimmerGain.connect(this.getSfxBus(ctx));
        shimmer.start(now);
        shimmer.stop(now + 0.22);
    }
    /**
     * Pressure-Shield Matrix Auto-Recharge chime
     */
    playShieldRecharge() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        [523.25, 783.99, 1046.5].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = now + i * 0.055;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(0.08, t0 + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
            osc.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + 0.22);
        });
    }
    /**
     * Drydock Upgrade Installed: crisp hydraulic lock + warm ascending brass chime
     */
    playUpgradePurchase() {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        [440, 554.37, 659.25, 880].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = now + i * 0.05;
            osc.type = i === 3 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(freq, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(0.09, t0 + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
            osc.connect(gain);
            gain.connect(this.getSfxBus(ctx));
            osc.start(t0);
            osc.stop(t0 + 0.24);
        });
    }
    /**
     * Emergency Ballast Purge: pressurized blow-valve hiss, deep hydraulic clunk,
     * rising rapid-ascent sweep, and metallic cargo-drop chimes when jettisoning cargo credits.
     */
    playEmergencyPurge(mode) {
        const ctx = this.getReadyContext();
        if (!ctx)
            return;
        const now = ctx.currentTime;
        // 1. Deep hydraulic blow-valve thump
        const thump = ctx.createOscillator();
        const thumpGain = ctx.createGain();
        thump.type = 'sine';
        thump.frequency.setValueAtTime(150, now);
        thump.frequency.exponentialRampToValueAtTime(46, now + 0.26);
        thumpGain.gain.setValueAtTime(0.18, now);
        thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        thump.connect(thumpGain);
        thumpGain.connect(this.getSfxBus(ctx));
        thump.start(now);
        thump.stop(now + 0.3);
        // 2. Pressurized compressed-air / ballast blow hiss (filtered noise burst)
        const bufferLen = Math.floor(ctx.sampleRate * 0.45);
        const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
        const ch = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufferLen; i++) {
            ch[i] = (Math.random() * 2 - 1) * (1 - i / bufferLen);
        }
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(mode === 'air' ? 1280 : 880, now);
        bp.frequency.exponentialRampToValueAtTime(280, now + 0.42);
        bp.Q.value = 1.4;
        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.001, now);
        noiseGain.gain.linearRampToValueAtTime(0.18, now + 0.02);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
        noiseSrc.connect(bp);
        bp.connect(noiseGain);
        noiseGain.connect(this.getSfxBus(ctx));
        noiseSrc.start(now);
        // 3. Rising emergency-ascent turbine sweep
        const sweep = ctx.createOscillator();
        const sweepGain = ctx.createGain();
        sweep.type = 'triangle';
        sweep.frequency.setValueAtTime(240, now + 0.03);
        sweep.frequency.exponentialRampToValueAtTime(860, now + 0.36);
        sweepGain.gain.setValueAtTime(0.001, now + 0.03);
        sweepGain.gain.linearRampToValueAtTime(0.09, now + 0.08);
        sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        sweep.connect(sweepGain);
        sweepGain.connect(this.getSfxBus(ctx));
        sweep.start(now + 0.03);
        sweep.stop(now + 0.4);
        // 4. Descending brass ballast release chimes if jettisoning heavy cargo credits
        if (mode === 'cargo') {
            [660, 520, 390].forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                const t0 = now + 0.04 + i * 0.055;
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, t0);
                osc.frequency.exponentialRampToValueAtTime(freq * 0.82, t0 + 0.14);
                g.gain.setValueAtTime(0.085, t0);
                g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.15);
                osc.connect(g);
                g.connect(this.getSfxBus(ctx));
                osc.start(t0);
                osc.stop(t0 + 0.17);
            });
        }
    }
}
export const soundEngine = new SoundEngine();

import { soundEngine } from './audio.js';
import { buildDepthProfileSnapshot } from './depthProfile.js';
import { advanceExpeditionStage, recordExpeditionStageClear, toExpeditionHudSummary, } from './expedition.js';
import { loadHudConfigFromStorage } from './hudTheme.js';
import { LEVELS } from './levels.js';
import { evaluateParMedal, saveExpeditionMedalRecord } from './medals.js';
import { loadParticleConfigFromStorage, saveParticleConfigToStorage, } from './particleConfig.js';
import { ParticlePool } from './particles.js';
import { AIR_DEPLETED_STALL_LIMIT, createWorld, createWorldFromConfig, stepWorld, } from './physics.js';
import { computeDepthPressureState } from './pressureFx.js';
import { HULL_BREACH_LEAK_PRESSURE_ATM, stepHullSafety } from './hullSafety.js';
import { computeViewportTransform, renderGame } from './renderer.js';
import { clearProgressInStorage, loadProgressFromStorage, recordLevelVictory, sanitizePilotName, saveProgressToStorage, } from './storage.js';
import { calculateSalvageCredits, purchaseUpgrade, refundAllUpgrades, sanitizeCredits, } from './upgrades.js';
export class GameEngine {
    canvas;
    ctx;
    onHudUpdate;
    onCodexDiscovery;
    onAchievementTelemetry;
    emittedCodexTriggers = new Set();
    maxReportedDepthM = 0;
    particles = new ParticlePool(640);
    phase = 'title';
    world;
    progress;
    vp;
    rafId = null;
    lastTimestamp = 0;
    hudEmitAccum = 0;
    bubbleSpawnAccum = 0;
    ambientBubbleAccum = 0;
    hazardSparkAccum = 0;
    endBeatTimer = 0;
    pendingEndPhase = null;
    isNewBestScore = false;
    isNewBestTime = false;
    lastCreditsEarned = 0;
    lastCreditBreakdown = null;
    pressureFxIntensity = loadHudConfigFromStorage().pressureFxIntensity;
    latestPressure = computeDepthPressureState({
        capsuleY: 160,
        waterSurfaceY: 120,
        levelNumber: 1,
    });
    overlayOpen = false;
    fxDrawerOpen = false;
    suspended = false;
    customLevelConfig = null;
    expeditionRun = null;
    keysHeld = new Set();
    touchControls = {
        inflate: false,
        flood: false,
        trimLeft: false,
        trimRight: false,
        neutralize: false,
    };
    queuedSwitchPod = false;
    queuedSlot = 0;
    queuedSonar = false;
    sonarFrequency = 'wide';
    sonarAimAngle = 0.35;
    emergencyPurgeMode = 'cargo';
    queuedPurgeMode = null;
    resizeObserver = null;
    constructor(canvas, onHudUpdate, initialLevel = 0, onCodexDiscovery, onAchievementTelemetry) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('Could not acquire 2D canvas context');
        }
        this.ctx = ctx;
        this.onHudUpdate = onHudUpdate;
        this.onCodexDiscovery = onCodexDiscovery;
        this.onAchievementTelemetry = onAchievementTelemetry;
        this.progress = loadProgressFromStorage(LEVELS.length);
        this.particles.setConfig(loadParticleConfigFromStorage());
        this.world = createWorld(initialLevel, this.progress.upgrades);
        this.vp = computeViewportTransform(canvas.clientWidth || 1280, canvas.clientHeight || 720);
    }
    emitCodexTrigger(trigger, sourceLabel) {
        if (!this.onCodexDiscovery || this.emittedCodexTriggers.has(trigger))
            return;
        this.emittedCodexTriggers.add(trigger);
        this.onCodexDiscovery(trigger, sourceLabel);
    }
    emitAchievementTelemetry(delta) {
        this.onAchievementTelemetry?.(delta);
    }
    mount() {
        this.updateCanvasSize();
        this.resizeObserver = new ResizeObserver(() => this.updateCanvasSize());
        if (this.canvas.parentElement) {
            this.resizeObserver.observe(this.canvas.parentElement);
        }
        window.addEventListener('keydown', this.handleKeyDown, { passive: false });
        window.addEventListener('keyup', this.handleKeyUp);
        window.addEventListener('blur', this.handleBlur);
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
        this.canvas.addEventListener('pointerdown', this.handlePointerDown);
        this.canvas.addEventListener('pointermove', this.handlePointerMove);
        this.syncBodyState();
        this.emitHudSnapshot();
        this.lastTimestamp = performance.now();
        this.rafId = requestAnimationFrame(this.loop);
    }
    unmount() {
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        this.resizeObserver?.disconnect();
        window.removeEventListener('keydown', this.handleKeyDown);
        window.removeEventListener('keyup', this.handleKeyUp);
        window.removeEventListener('blur', this.handleBlur);
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
        this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
        this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    }
    setOverlayOpen(open) {
        this.overlayOpen = open;
        if (open) {
            this.clearInputs();
        }
    }
    setFxDrawerOpen(open) {
        this.fxDrawerOpen = open;
        if (open) {
            this.clearInputs();
        }
        else {
            this.lastTimestamp = performance.now();
        }
    }
    getParticleConfig() {
        return this.particles.getConfig();
    }
    setParticleConfig(next) {
        const saved = saveParticleConfigToStorage(next);
        this.particles.setConfig(saved);
        return saved;
    }
    triggerFxPreview(channel) {
        const active = this.world.capsules[this.world.activeCapsuleIndex];
        const cx = active ? Math.min(640, Math.max(360, active.x + 120)) : 460;
        const cy = active ? Math.min(480, Math.max(280, active.y + 40)) : 360;
        this.particles.emitPreviewBurst(channel, cx, cy, this.world.level.waterSurfaceY);
    }
    setSuspended(suspended) {
        this.suspended = suspended;
        if (suspended) {
            this.clearInputs();
        }
        else {
            this.lastTimestamp = performance.now();
        }
    }
    setPilotName(rawName) {
        const cleaned = sanitizePilotName(rawName);
        this.progress = {
            ...this.progress,
            pilotName: cleaned,
        };
        saveProgressToStorage(this.progress);
        this.emitHudSnapshot();
    }
    resetRecords() {
        const preservedPilot = this.progress.pilotName;
        const fresh = clearProgressInStorage();
        this.progress = {
            ...fresh,
            pilotName: preservedPilot,
        };
        saveProgressToStorage(this.progress);
        this.isNewBestScore = false;
        this.isNewBestTime = false;
        this.lastCreditsEarned = 0;
        this.lastCreditBreakdown = null;
        if (this.phase === 'title') {
            const safeIdx = this.world.levelIndex >= 0 ? this.world.levelIndex : 0;
            this.world = createWorld(safeIdx, this.progress.upgrades);
        }
        this.emitHudSnapshot();
    }
    purchaseUpgradeTrack(trackId) {
        soundEngine.unlock();
        const res = purchaseUpgrade(this.progress.salvagedCredits, this.progress.upgrades, trackId);
        if (!res.ok)
            return false;
        this.progress = {
            ...this.progress,
            salvagedCredits: res.credits,
            upgrades: res.upgrades,
        };
        saveProgressToStorage(this.progress);
        soundEngine.playUpgradePurchase();
        if (this.phase === 'title') {
            const safeIdx = this.world.levelIndex >= 0 ? this.world.levelIndex : 0;
            this.world = createWorld(safeIdx, this.progress.upgrades);
        }
        this.emitHudSnapshot();
        return true;
    }
    refundAllUpgradeTracks() {
        soundEngine.unlock();
        const res = refundAllUpgrades(this.progress.salvagedCredits, this.progress.upgrades);
        if (res.refunded <= 0)
            return;
        this.progress = {
            ...this.progress,
            salvagedCredits: res.credits,
            upgrades: res.upgrades,
        };
        saveProgressToStorage(this.progress);
        soundEngine.playUiClick();
        if (this.phase === 'title') {
            const safeIdx = this.world.levelIndex >= 0 ? this.world.levelIndex : 0;
            this.world = createWorld(safeIdx, this.progress.upgrades);
        }
        this.emitHudSnapshot();
    }
    awardSalvageCredits(amount) {
        const safeDelta = Math.max(0, Math.round(amount));
        if (safeDelta <= 0)
            return this.progress.salvagedCredits;
        soundEngine.unlock();
        this.progress = {
            ...this.progress,
            salvagedCredits: sanitizeCredits(this.progress.salvagedCredits + safeDelta),
        };
        saveProgressToStorage(this.progress);
        soundEngine.playUpgradePurchase();
        this.emitHudSnapshot();
        return this.progress.salvagedCredits;
    }
    updateCanvasSize() {
        const parent = this.canvas.parentElement;
        const width = parent ? parent.clientWidth : window.innerWidth;
        const height = parent ? parent.clientHeight : window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this.canvas.width = Math.max(1, Math.floor(width * dpr));
        this.canvas.height = Math.max(1, Math.floor(height * dpr));
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.vp = computeViewportTransform(width, height);
    }
    screenToWorld(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        const localX = clientX - rect.left;
        const localY = clientY - rect.top;
        return {
            x: (localX - this.vp.offsetX) / this.vp.scale,
            y: (localY - this.vp.offsetY) / this.vp.scale,
        };
    }
    syncBodyState() {
        const bodyState = this.phase === 'victory' || this.phase === 'defeat' ? 'gameover' : this.phase;
        document.body.dataset.state = bodyState;
    }
    clearInputs() {
        this.keysHeld.clear();
        this.touchControls = {
            inflate: false,
            flood: false,
            trimLeft: false,
            trimRight: false,
            neutralize: false,
        };
        this.queuedSwitchPod = false;
        this.queuedSlot = 0;
        this.queuedSonar = false;
        this.queuedPurgeMode = null;
    }
    startLevel(levelIndex, fromUserGesture = true) {
        if (fromUserGesture) {
            soundEngine.unlock();
            soundEngine.playUiClick();
        }
        this.customLevelConfig = null;
        this.expeditionRun = null;
        this.suspended = false;
        this.clearInputs();
        this.particles.clear();
        this.pendingEndPhase = null;
        this.endBeatTimer = 0;
        this.isNewBestScore = false;
        this.isNewBestTime = false;
        this.lastCreditsEarned = 0;
        this.lastCreditBreakdown = null;
        this.world = createWorld(levelIndex, this.progress.upgrades);
        this.phase = 'playing';
        this.syncBodyState();
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
        this.emitHudSnapshot();
    }
    startCustomLevel(config, fromUserGesture = true) {
        if (fromUserGesture) {
            soundEngine.unlock();
            soundEngine.playUiClick();
        }
        this.customLevelConfig = config;
        this.expeditionRun = null;
        this.suspended = false;
        this.clearInputs();
        this.particles.clear();
        this.pendingEndPhase = null;
        this.endBeatTimer = 0;
        this.isNewBestScore = false;
        this.isNewBestTime = false;
        this.lastCreditsEarned = 0;
        this.lastCreditBreakdown = null;
        this.world = createWorldFromConfig(config, -1, this.progress.upgrades);
        this.phase = 'playing';
        this.syncBodyState();
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
        this.emitHudSnapshot();
    }
    startCustomExpedition(run, fromUserGesture = true) {
        if (run.stages.length === 0)
            return;
        if (fromUserGesture) {
            soundEngine.unlock();
            soundEngine.playUiClick();
        }
        this.expeditionRun = run;
        const stageCfg = run.stages[run.currentStageIndex] ?? run.stages[0];
        this.customLevelConfig = stageCfg;
        this.suspended = false;
        this.clearInputs();
        this.particles.clear();
        this.pendingEndPhase = null;
        this.endBeatTimer = 0;
        this.isNewBestScore = false;
        this.isNewBestTime = false;
        this.lastCreditsEarned = 0;
        this.lastCreditBreakdown = null;
        this.world = createWorldFromConfig(stageCfg, -1, this.progress.upgrades);
        this.phase = 'playing';
        this.syncBodyState();
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
        this.emitHudSnapshot();
    }
    advanceCustomExpedition() {
        if (!this.expeditionRun)
            return;
        const nextRun = advanceExpeditionStage(this.expeditionRun);
        this.startCustomExpedition(nextRun, true);
    }
    restartCustomExpedition() {
        if (!this.expeditionRun)
            return;
        const resetRun = {
            ...this.expeditionRun,
            currentStageIndex: 0,
            stageResults: [],
            cumulativeScore: 0,
            cumulativeTime: 0,
            cumulativeAirConsumed: 0,
            overallMedal: 'none',
            metTotalParTime: false,
            metTotalParAir: false,
            isNewBestMedal: false,
            completed: false,
        };
        this.startCustomExpedition(resetRun, true);
    }
    restartLevel() {
        if (this.expeditionRun) {
            this.startCustomExpedition(this.expeditionRun, true);
        }
        else if (this.customLevelConfig) {
            this.startCustomLevel(this.customLevelConfig);
        }
        else {
            this.startLevel(this.world.levelIndex);
        }
    }
    togglePause() {
        if (this.phase === 'playing') {
            this.phase = 'paused';
            this.clearInputs();
            this.syncBodyState();
            this.emitHudSnapshot();
        }
        else if (this.phase === 'paused') {
            this.phase = 'playing';
            this.clearInputs();
            this.syncBodyState();
            this.emitHudSnapshot();
        }
    }
    returnToTitle() {
        soundEngine.playUiClick();
        this.customLevelConfig = null;
        this.expeditionRun = null;
        this.suspended = false;
        this.clearInputs();
        this.particles.clear();
        this.pendingEndPhase = null;
        this.endBeatTimer = 0;
        this.isNewBestScore = false;
        this.isNewBestTime = false;
        this.lastCreditsEarned = 0;
        this.lastCreditBreakdown = null;
        const safeIdx = this.world.levelIndex >= 0 ? this.world.levelIndex : 0;
        this.world = createWorld(safeIdx, this.progress.upgrades);
        this.phase = 'title';
        this.syncBodyState();
        this.emitHudSnapshot();
    }
    selectCapsuleSlot(slot) {
        if (this.phase !== 'playing')
            return;
        this.queuedSlot = slot;
    }
    triggerSonar() {
        soundEngine.unlock();
        if (this.phase !== 'playing' || this.overlayOpen || this.suspended)
            return;
        this.queuedSonar = true;
    }
    setSonarFrequency(freq) {
        soundEngine.unlock();
        if (this.sonarFrequency === freq)
            return;
        this.sonarFrequency = freq;
        this.world.sonarFrequency = freq;
        soundEngine.playUiClick();
        this.emitHudSnapshot();
    }
    cycleSonarFrequency() {
        const order = ['wide', 'low', 'high'];
        const next = order[(order.indexOf(this.sonarFrequency) + 1) % order.length];
        this.setSonarFrequency(next);
    }
    setEmergencyPurgeMode(mode) {
        soundEngine.unlock();
        if (this.emergencyPurgeMode === mode)
            return;
        this.emergencyPurgeMode = mode;
        soundEngine.playUiClick();
        this.emitHudSnapshot();
    }
    toggleEmergencyPurgeMode() {
        this.setEmergencyPurgeMode(this.emergencyPurgeMode === 'cargo' ? 'air' : 'cargo');
    }
    triggerEmergencyPurge(overrideMode) {
        soundEngine.unlock();
        if (this.phase !== 'playing' || this.overlayOpen || this.suspended)
            return;
        this.queuedPurgeMode = overrideMode ?? this.emergencyPurgeMode;
    }
    setTouchControl(control, active) {
        soundEngine.unlock();
        this.touchControls[control] = active;
    }
    handleBlur = () => {
        this.clearInputs();
    };
    handleVisibilityChange = () => {
        if (document.hidden) {
            this.clearInputs();
        }
    };
    handlePointerMove = (e) => {
        if (this.phase !== 'playing' || this.overlayOpen || this.suspended)
            return;
        const active = this.world.capsules[this.world.activeCapsuleIndex];
        if (!active)
            return;
        const pt = this.screenToWorld(e.clientX, e.clientY);
        if (Math.hypot(pt.x - active.x, pt.y - active.y) > 8) {
            this.sonarAimAngle = Math.atan2(pt.y - active.y, pt.x - active.x);
            this.world.sonarAimAngle = this.sonarAimAngle;
        }
    };
    handlePointerDown = (e) => {
        soundEngine.unlock();
        if (this.phase !== 'playing' || this.overlayOpen)
            return;
        const pt = this.screenToWorld(e.clientX, e.clientY);
        const active = this.world.capsules[this.world.activeCapsuleIndex];
        if (active && Math.hypot(pt.x - active.x, pt.y - active.y) > 8) {
            this.sonarAimAngle = Math.atan2(pt.y - active.y, pt.x - active.x);
            this.world.sonarAimAngle = this.sonarAimAngle;
        }
        for (let i = 0; i < this.world.capsules.length; i++) {
            const cap = this.world.capsules[i];
            if (Math.hypot(pt.x - cap.x, pt.y - cap.y) <= cap.radius + 16) {
                if (i !== this.world.activeCapsuleIndex) {
                    this.world.activeCapsuleIndex = i;
                    soundEngine.playPodSwitch();
                    this.particles.emitBuoyancyStateBurst(cap.x, cap.y, cap.buoyancyState);
                    this.emitHudSnapshot();
                }
                break;
            }
        }
    };
    handleKeyDown = (e) => {
        const target = e.target;
        if (target &&
            (target.tagName === 'INPUT' ||
                target.tagName === 'TEXTAREA' ||
                target.isContentEditable)) {
            return;
        }
        if (this.overlayOpen || this.suspended) {
            return;
        }
        const code = e.code;
        if ([
            'ArrowUp',
            'ArrowDown',
            'ArrowLeft',
            'ArrowRight',
            'Space',
            'Tab',
        ].includes(code)) {
            e.preventDefault();
        }
        soundEngine.unlock();
        if (code === 'KeyM' && !e.repeat) {
            soundEngine.toggleMute();
            this.emitHudSnapshot();
            return;
        }
        if (this.phase === 'title') {
            if ((code === 'Enter' || code === 'Space') && !e.repeat) {
                this.startLevel(this.world.levelIndex);
            }
            return;
        }
        if (this.phase === 'victory' || this.phase === 'defeat') {
            if (code === 'KeyR' && !e.repeat) {
                this.restartLevel();
            }
            else if (code === 'Enter' && !e.repeat) {
                if (this.phase === 'victory' && this.expeditionRun) {
                    if (this.expeditionRun.currentStageIndex + 1 < this.expeditionRun.stages.length) {
                        this.advanceCustomExpedition();
                    }
                    else {
                        this.restartCustomExpedition();
                    }
                }
                else if (this.phase === 'victory' &&
                    !this.customLevelConfig &&
                    this.world.levelIndex + 1 < LEVELS.length) {
                    this.startLevel(this.world.levelIndex + 1);
                }
                else {
                    this.restartLevel();
                }
            }
            return;
        }
        if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
            this.togglePause();
            return;
        }
        if (code === 'KeyR' && !e.repeat && this.phase === 'playing') {
            this.restartLevel();
            return;
        }
        if (this.phase !== 'playing')
            return;
        if (code === 'Tab' && !e.repeat) {
            this.queuedSwitchPod = true;
        }
        else if (code === 'Digit1' && !e.repeat) {
            this.queuedSlot = 1;
        }
        else if (code === 'Digit2' && !e.repeat) {
            this.queuedSlot = 2;
        }
        else if ((code === 'KeyQ' || code === 'KeyE') && !e.repeat) {
            this.queuedSonar = true;
        }
        else if (code === 'KeyF' && !e.repeat) {
            this.cycleSonarFrequency();
        }
        else if (code === 'KeyX' && !e.repeat) {
            this.queuedPurgeMode = this.emergencyPurgeMode;
        }
        else if (code === 'KeyC' && !e.repeat) {
            this.toggleEmergencyPurgeMode();
        }
        this.keysHeld.add(code);
    };
    handleKeyUp = (e) => {
        this.keysHeld.delete(e.code);
    };
    collectInput() {
        const input = {
            inflate: this.keysHeld.has('KeyW') ||
                this.keysHeld.has('ArrowUp') ||
                this.touchControls.inflate,
            flood: this.keysHeld.has('KeyS') ||
                this.keysHeld.has('ArrowDown') ||
                this.touchControls.flood,
            trimLeft: this.keysHeld.has('KeyA') ||
                this.keysHeld.has('ArrowLeft') ||
                this.touchControls.trimLeft,
            trimRight: this.keysHeld.has('KeyD') ||
                this.keysHeld.has('ArrowRight') ||
                this.touchControls.trimRight,
            neutralize: this.keysHeld.has('Space') || this.touchControls.neutralize,
            switchPodPressed: this.queuedSwitchPod,
            selectSlot: this.queuedSlot,
            sonarPressed: this.queuedSonar,
            sonarFrequency: this.sonarFrequency,
            sonarAimAngle: this.sonarAimAngle,
            emergencyPurgeMode: this.queuedPurgeMode,
        };
        this.queuedSwitchPod = false;
        this.queuedSlot = 0;
        this.queuedSonar = false;
        this.queuedPurgeMode = null;
        return input;
    }
    loop = (now) => {
        const rawDt = (now - this.lastTimestamp) / 1000;
        this.lastTimestamp = now;
        const dt = Math.min(Math.max(rawDt, 0), 0.05);
        if (this.suspended) {
            this.rafId = requestAnimationFrame(this.loop);
            return;
        }
        if (this.phase === 'title') {
            stepWorld(this.world, {
                inflate: false,
                flood: false,
                trimLeft: false,
                trimRight: false,
                neutralize: false,
                switchPodPressed: false,
                selectSlot: 0,
            }, dt, true);
            this.spawnAmbientParticles(dt);
            this.particles.update(dt, this.world.level.waterSurfaceY);
        }
        else if (this.phase === 'playing') {
            if (this.fxDrawerOpen) {
                // Freeze gameplay timer & hazards while keeping live particle previews animating smoothly
                this.spawnAmbientParticles(dt);
                this.particles.update(dt, this.world.level.waterSurfaceY);
            }
            else {
                // Keyboard fine-aim rotation for directional sonar beam ([Z] CCW / [V] CW)
                if (this.keysHeld.has('KeyZ')) {
                    this.sonarAimAngle -= dt * 2.4;
                    this.world.sonarAimAngle = this.sonarAimAngle;
                }
                if (this.keysHeld.has('KeyV')) {
                    this.sonarAimAngle += dt * 2.4;
                    this.world.sonarAimAngle = this.sonarAimAngle;
                }
                const input = this.collectInput();
                stepWorld(this.world, input, dt, false);
                this.latestPressure = this.computeCurrentPressureState();
                this.processEventsAndParticles(dt);
                this.particles.update(dt, this.world.level.waterSurfaceY);
                if (this.pendingEndPhase) {
                    this.endBeatTimer -= dt;
                    if (this.endBeatTimer <= 0) {
                        this.finalizeEndPhase(this.pendingEndPhase);
                    }
                }
                this.hudEmitAccum += dt;
                if (this.hudEmitAccum >= 0.08) {
                    this.hudEmitAccum = 0;
                    this.emitHudSnapshot();
                }
            }
        }
        else if (this.phase === 'victory' || this.phase === 'defeat' || this.phase === 'paused') {
            this.particles.update(dt, this.world.level.waterSurfaceY);
        }
        const pressure = this.computeCurrentPressureState();
        this.latestPressure = pressure;
        soundEngine.updateAmbient(dt, this.buildAmbientTelemetry(pressure));
        renderGame(this.ctx, this.world, this.particles, this.vp, this.phase === 'title', pressure);
        this.rafId = requestAnimationFrame(this.loop);
    };
    setPressureFxIntensity(intensity) {
        this.pressureFxIntensity = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0.85));
    }
    computeCurrentPressureState() {
        const w = this.world;
        const active = w.capsules[w.activeCapsuleIndex] ?? w.capsules[0];
        const inLowVisibility = Boolean(active &&
            w.level.lowVisibilityZones?.some((z) => active.x >= z.x &&
                active.x <= z.x + z.w &&
                active.y >= z.y &&
                active.y <= z.y + z.h));
        const hullRatio = w.maxHull > 0 ? Math.max(0, Math.min(1, w.hull / w.maxHull)) : 1;
        const activeZone = active && w.level.waterZones
            ? w.level.waterZones.find((z) => active.x >= z.x &&
                active.x <= z.x + z.w &&
                active.y >= z.y &&
                active.y <= z.y + z.h)
            : undefined;
        const localWaterDensity = activeZone ? activeZone.density : 1.0;
        let activeShockwaveStrength = 0;
        for (let i = 0; i < w.hullShockwaves.length; i++) {
            const sw = w.hullShockwaves[i];
            activeShockwaveStrength = Math.max(activeShockwaveStrength, sw.alpha * sw.intensity);
        }
        return computeDepthPressureState({
            capsuleY: active ? active.y : w.level.waterSurfaceY,
            waterSurfaceY: w.level.waterSurfaceY,
            worldHeight: 720,
            levelNumber: w.level.levelNumber,
            localWaterDensity,
            hullRatio,
            hullPlatingTier: w.upgrades.hullPlating,
            inLowVisibility,
            userFxScale: this.pressureFxIntensity,
            creakPulse: soundEngine.getCreakPulse(),
            damageVignette: w.damageVignette,
            impactChromaticPulse: w.impactChromaticPulse,
            activeShockwaveStrength,
        });
    }
    buildAmbientTelemetry(pressure) {
        const w = this.world;
        const active = w.capsules[w.activeCapsuleIndex] ?? w.capsules[0];
        const speedRatio = active
            ? Math.max(0, Math.min(1, Math.hypot(active.vx, active.vy) / 260))
            : 0;
        const airRatio = w.maxAir > 0 ? Math.max(0, Math.min(1, w.air / w.maxAir)) : 1;
        const hullRatio = w.maxHull > 0 ? Math.max(0, Math.min(1, w.hull / w.maxHull)) : 1;
        const inLowVisibility = Boolean(active &&
            w.level.lowVisibilityZones?.some((z) => active.x >= z.x &&
                active.x <= z.x + z.w &&
                active.y >= z.y &&
                active.y <= z.y + z.h));
        const hasActiveTimer = w.switches.some((s) => Boolean(s.timerDuration && s.activated && s.timeRemaining > 0));
        return {
            depthRatio: pressure.depthRatio,
            speedRatio,
            airRatio,
            hullRatio,
            inLowVisibility,
            hasActiveTimer,
            isPaused: this.phase === 'paused',
            isTitle: this.phase === 'title',
            pressureAtm: pressure.pressureAtm,
            pressureIntensity: pressure.pressureIntensity,
            hullCreakStress: pressure.hullCreakStress,
            pressureMuffleHz: pressure.pressureMuffleHz,
            creakFilterHz: pressure.creakFilterHz,
            creakFilterQ: pressure.creakFilterQ,
            creakPitchHz: pressure.creakPitchHz,
            creakIntervalSec: pressure.creakIntervalSec,
            creakBaseGain: pressure.creakBaseGain,
        };
    }
    spawnAmbientParticles(dt) {
        const density = this.particles.getConfig().bubbleDensity;
        const interval = Math.max(0.055, 0.14 / Math.max(0.3, density));
        this.ambientBubbleAccum += dt;
        if (this.ambientBubbleAccum >= interval) {
            this.ambientBubbleAccum = 0;
            const x = 60 + Math.random() * 1160;
            const y = 180 + Math.random() * 480;
            this.particles.emitBubble(x, y, 18 + Math.random() * 25, -35 - Math.random() * 35, 1.8 + Math.random() * 2.5, 2.2);
        }
    }
    processEventsAndParticles(dt) {
        const fxCfg = this.particles.getConfig();
        const hullSafety = stepHullSafety(this.world, this.latestPressure.pressureAtm, dt);
        for (const leak of hullSafety.leakBursts) {
            this.particles.emitHullLeak(leak.x, leak.y, leak.severity);
        }
        this.world.events.push(...hullSafety.events);
        const ambientInterval = Math.max(0.08, 0.22 / Math.max(0.3, fxCfg.bubbleDensity));
        this.ambientBubbleAccum += dt;
        if (this.ambientBubbleAccum >= ambientInterval) {
            this.ambientBubbleAccum = 0;
            const rx = 60 + Math.random() * 1160;
            this.particles.emitBubble(rx, 650, 12, -40 - Math.random() * 30, 1.6 + Math.random() * 1.9, 2.4);
        }
        for (const vent of this.world.vents) {
            if (vent.hidden && vent.revealTimer <= 0)
                continue;
            if (vent.phase === 'telegraph' && Math.random() < dt * 18 * fxCfg.ventIntensity) {
                this.particles.emitVentPlume(vent.x, vent.y - 14, true);
            }
            else if (vent.phase === 'active' && Math.random() < dt * 42 * fxCfg.ventIntensity) {
                this.particles.emitVentPlume(vent.x, vent.y - 14, false);
                if (Math.random() < 0.22 * fxCfg.sparkIntensity) {
                    this.particles.emitAmbientHazardSpark(vent.x + (Math.random() - 0.5) * vent.width * 0.7, vent.y - 18 - Math.random() * 28, 'vent');
                }
            }
        }
        // Subtle live ambient sparks on armed proximity mines & hazard spikes
        this.hazardSparkAccum += dt;
        const sparkInterval = Math.max(0.11, 0.28 / Math.max(0.3, fxCfg.sparkIntensity));
        if (this.hazardSparkAccum >= sparkInterval) {
            this.hazardSparkAccum = 0;
            for (const mine of this.world.mines) {
                if (mine.warningPulse > 0.15 && Math.random() < 0.5 + mine.warningPulse * 0.45) {
                    const a = Math.random() * Math.PI * 2;
                    this.particles.emitAmbientHazardSpark(mine.x + Math.cos(a) * (mine.radius + 3), mine.y + Math.sin(a) * (mine.radius + 3), 'mine');
                }
            }
            if (this.world.level.spikes && this.world.level.spikes.length > 0 && Math.random() < 0.45) {
                const sp = this.world.level.spikes[Math.floor(Math.random() * this.world.level.spikes.length)];
                this.particles.emitAmbientHazardSpark(sp.x + Math.random() * sp.w, sp.y + Math.random() * sp.h, 'spike');
            }
        }
        this.bubbleSpawnAccum += dt;
        const active = this.world.capsules[this.world.activeCapsuleIndex];
        if (active && active.ventDir !== 0 && active.inWater) {
            soundEngine.playBuoyancyTick(active.ventDir, active.density);
            const ventInterval = Math.max(0.022, 0.036 / Math.max(0.45, fxCfg.ventIntensity));
            if (this.bubbleSpawnAccum >= ventInterval) {
                this.bubbleSpawnAccum = 0;
                this.particles.emitBallastVent(active.x, active.y, active.radius, active.ventDir, active.vx, active.vy);
            }
        }
        if (this.phase === 'playing') {
            const depthM = Math.floor(this.latestPressure.depthMeters);
            if (depthM >= 25) {
                this.emitCodexTrigger('depth_25m', 'Deep Descent');
            }
            if (depthM >= 45) {
                this.emitCodexTrigger('depth_45m', 'Abyssal Dive');
            }
            if (depthM >= this.maxReportedDepthM + 5 || (depthM >= 40 && this.maxReportedDepthM < 40)) {
                this.maxReportedDepthM = Math.max(this.maxReportedDepthM, depthM);
                this.emitAchievementTelemetry({ maxDepthMeters: this.maxReportedDepthM });
            }
        }
        for (const ev of this.world.events) {
            switch (ev.type) {
                case 'hull_breach':
                    if (this.latestPressure.pressureAtm >= HULL_BREACH_LEAK_PRESSURE_ATM) {
                        this.particles.emitHullLeak(ev.x, ev.y, 0.8);
                    }
                    break;
                case 'bulkhead_sealing':
                    soundEngine.playGateClose();
                    this.emitHudSnapshot();
                    break;
                case 'bulkhead_sealed':
                    this.particles.emitHazardSparks(ev.x, ev.y, 'gate', 0.8);
                    soundEngine.playWallBump(0.55);
                    this.emitHudSnapshot();
                    break;
                case 'splash':
                    this.particles.emitWaterSplash(ev.x, ev.y, ev.intensity ?? 0.8);
                    soundEngine.playWaterSplash(ev.intensity ?? 0.8);
                    break;
                case 'buoyancy_state_change':
                    if (ev.buoyancyState) {
                        this.particles.emitBuoyancyStateBurst(ev.x, ev.y, ev.buoyancyState);
                        soundEngine.playBuoyancyStateShift(ev.buoyancyState);
                    }
                    break;
                case 'wall_bump':
                    this.particles.emitHazardSparks(ev.x, ev.y, 'wall', Math.max(0.45, ev.intensity ?? 0.55));
                    soundEngine.playWallBump(ev.intensity ?? 0.5);
                    break;
                case 'mine_hit':
                    this.particles.emitHazardSparks(ev.x, ev.y, 'mine', 1.15);
                    this.particles.emitWaterSplash(ev.x, Math.max(this.world.level.waterSurfaceY, ev.y - 12), 0.72);
                    soundEngine.playMineHit();
                    this.emitHudSnapshot();
                    break;
                case 'hazard_air_drain':
                    if (ev.hazardKind === 'whirlpool') {
                        this.particles.emitBubble(ev.x, ev.y, 0, -30, 2.8, 0.9);
                        soundEngine.playWallBump(0.3);
                    }
                    this.emitHudSnapshot();
                    break;
                case 'vent_hit':
                    this.particles.emitHazardSparks(ev.x, ev.y, 'vent', 1.0);
                    soundEngine.playMineHit();
                    this.emitCodexTrigger('vent_encounter', 'Hydrothermal Vent');
                    this.emitHudSnapshot();
                    break;
                case 'spike_hit':
                    this.particles.emitHazardSparks(ev.x, ev.y, 'spike', 1.05);
                    soundEngine.playMineHit();
                    this.emitHudSnapshot();
                    break;
                case 'shield_hit':
                    this.particles.emitShieldDeflect(ev.x, ev.y);
                    soundEngine.playShieldDeflect();
                    this.emitHudSnapshot();
                    break;
                case 'shield_recharge':
                    this.particles.emitShieldRecharge(ev.x, ev.y);
                    soundEngine.playShieldRecharge();
                    this.emitHudSnapshot();
                    break;
                case 'emergency_purge':
                    this.particles.emitEmergencyPurge(ev.x, ev.y, ev.purgeMode ?? 'cargo');
                    soundEngine.playEmergencyPurge(ev.purgeMode ?? 'cargo');
                    this.emitAchievementTelemetry({ emergencyPurges: 1 });
                    this.emitHudSnapshot();
                    break;
                case 'buoy_collect':
                    this.particles.emitEmeraldCelebration(ev.x, ev.y, 16);
                    soundEngine.playBuoyCollect();
                    this.emitCodexTrigger('buoy_salvage', 'Salvage Buoy');
                    this.emitAchievementTelemetry({ salvageItemsRecovered: 1 });
                    this.emitHudSnapshot();
                    break;
                case 'cache_collect':
                    this.particles.emitEmeraldCelebration(ev.x, ev.y, 26);
                    soundEngine.playSecretCacheCollect();
                    this.emitCodexTrigger('cache_salvage', 'Secret Cache');
                    this.emitAchievementTelemetry({ salvageItemsRecovered: 1 });
                    this.emitHudSnapshot();
                    break;
                case 'beacon_collect':
                    this.particles.emitEmeraldCelebration(ev.x, ev.y, 28);
                    soundEngine.playSecretCacheCollect();
                    this.emitCodexTrigger('beacon_decrypt', 'Encrypted Beacon');
                    this.emitAchievementTelemetry({ salvageItemsRecovered: 1 });
                    this.emitHudSnapshot();
                    break;
                case 'beacon_decrypt':
                    this.particles.emitBeaconDecrypt(ev.x, ev.y, ev.beaconFrequency ?? 'low');
                    soundEngine.playBeaconDecrypt(ev.beaconFrequency ?? 'low');
                    this.emitCodexTrigger('beacon_decrypt', 'Beacon Decryption');
                    this.emitAchievementTelemetry({ beaconsDecrypted: 1 });
                    this.emitHudSnapshot();
                    break;
                case 'beacon_hint':
                    this.particles.emitEncryptedHint(ev.x, ev.y, ev.beaconFrequency ?? 'low');
                    soundEngine.playEncryptedStatic();
                    break;
                case 'sonar_ping':
                    this.particles.emitSonarPulseShimmer(ev.x, ev.y, ev.sonarFrequency ?? 'wide', this.world.sonar.angle, this.world.sonar.halfArc);
                    soundEngine.playSonarPing(ev.sonarFrequency ?? 'wide');
                    this.emitCodexTrigger('sonar_scan', 'Active Sonar');
                    this.emitAchievementTelemetry({ sonarPings: 1 });
                    this.emitHudSnapshot();
                    break;
                case 'sonar_reveal':
                    this.particles.emitSonarBlip(ev.x, ev.y, ev.revealKind ?? 'hazard');
                    soundEngine.playSonarEcho(ev.revealKind ?? 'hazard');
                    if (ev.revealKind === 'hazard' &&
                        this.world.vents.some((v) => Math.hypot(v.x - ev.x, v.y - 36 - ev.y) < 42)) {
                        this.emitCodexTrigger('vent_encounter', 'Sonar Vent Scan');
                    }
                    break;
                case 'switch_on':
                    this.particles.emitEmeraldCelebration(ev.x, ev.y, 14);
                    soundEngine.playSwitchToggle(true);
                    this.emitHudSnapshot();
                    break;
                case 'switch_off':
                    soundEngine.playSwitchToggle(false);
                    this.emitHudSnapshot();
                    break;
                case 'gate_open':
                    this.particles.emitBubble(ev.x, ev.y, 0, -60, 4, 1.2);
                    soundEngine.playGateOpen();
                    break;
                case 'gate_close':
                    this.particles.emitHazardSparks(ev.x, ev.y, 'gate', 0.85);
                    soundEngine.playGateClose();
                    this.emitHudSnapshot();
                    break;
                case 'timer_tick':
                    soundEngine.playTimerTick((ev.intensity ?? 0) >= 0.9);
                    break;
                case 'pod_switch':
                    soundEngine.playPodSwitch();
                    this.emitHudSnapshot();
                    break;
                case 'air_empty':
                    soundEngine.playAirEmptyWarning();
                    this.emitHudSnapshot();
                    break;
                case 'victory':
                    this.particles.emitEmeraldCelebration(ev.x, ev.y, 32);
                    soundEngine.playVictoryJingle();
                    this.pendingEndPhase = 'victory';
                    this.endBeatTimer = 0.42;
                    break;
                case 'defeat':
                    soundEngine.playDefeatJingle();
                    this.pendingEndPhase = 'defeat';
                    this.endBeatTimer = 0.52;
                    break;
            }
        }
    }
    finalizeEndPhase(result) {
        this.pendingEndPhase = null;
        this.phase = result;
        this.clearInputs();
        if (result === 'victory' && this.expeditionRun) {
            const updated = recordExpeditionStageClear(this.expeditionRun, {
                score: this.world.score,
                clearTime: this.world.elapsed,
                airConsumed: this.world.airConsumed,
                hullRemaining: this.world.hull,
                airRemaining: this.world.air,
            });
            let nextRun = updated.nextRun;
            if (nextRun.completed) {
                const saved = saveExpeditionMedalRecord({
                    expeditionId: nextRun.expeditionId,
                    medal: nextRun.overallMedal,
                    totalTime: nextRun.cumulativeTime,
                    totalAirUsed: nextRun.cumulativeAirConsumed,
                    totalScore: nextRun.cumulativeScore,
                });
                nextRun = {
                    ...nextRun,
                    isNewBestMedal: saved.isNewBestMedal,
                };
            }
            this.expeditionRun = nextRun;
        }
        else if (result === 'victory' && !this.customLevelConfig) {
            const recorded = recordLevelVictory(this.progress, {
                levelIndex: this.world.levelIndex,
                levelNumber: this.world.level.levelNumber,
                levelName: this.world.level.shortName,
                difficulty: this.world.level.difficulty,
                score: this.world.score,
                clearTime: this.world.elapsed,
                hullRemaining: this.world.hull,
                airRemaining: this.world.air,
                totalLevels: LEVELS.length,
            });
            this.progress = recorded.progress;
            this.isNewBestScore = recorded.isNewBestScore;
            this.isNewBestTime = recorded.isNewBestTime;
            saveProgressToStorage(this.progress);
        }
        // Award Salvaged Credits on stage clear (or partial salvage from buoys/caches on defeat)
        const creditBreakdown = calculateSalvageCredits({
            outcome: result,
            levelNumber: this.world.level.levelNumber,
            difficulty: this.world.level.difficulty,
            buoysCollected: this.world.buoysCollected,
            cachesCollected: this.world.cachesCollected,
            beaconCredits: this.world.beaconCreditsCollected,
            hullRemaining: this.world.hull,
            isCustomLevel: Boolean(this.customLevelConfig),
            cargoJettisoned: this.world.cargoCreditsJettisoned,
        });
        this.lastCreditsEarned = creditBreakdown.total;
        this.lastCreditBreakdown = creditBreakdown;
        if (creditBreakdown.total > 0) {
            this.progress = {
                ...this.progress,
                salvagedCredits: this.progress.salvagedCredits + creditBreakdown.total,
            };
            saveProgressToStorage(this.progress);
        }
        this.syncBodyState();
        this.emitHudSnapshot();
    }
    emitHudSnapshot() {
        const w = this.world;
        const activeTimers = w.switches
            .filter((s) => Boolean(s.timerDuration && s.activated && s.timeRemaining > 0))
            .map((s) => {
            const linkedGate = w.gates.find((g) => g.id === s.targetGateId);
            return {
                id: s.id,
                label: linkedGate?.label ?? s.label.split('·')[0].trim(),
                timeRemaining: s.timeRemaining,
                duration: s.timerDuration ?? 1,
            };
        });
        const parTime = typeof w.level.parTime === 'number' ? w.level.parTime : null;
        const parAir = typeof w.level.parAir === 'number' ? w.level.parAir : null;
        const hasParTargets = parTime !== null && parAir !== null;
        const parEval = hasParTargets
            ? evaluateParMedal(w.elapsed, w.airConsumed, { parTime, parAir })
            : null;
        this.onHudUpdate({
            phase: this.phase,
            isCustomLevel: Boolean(this.customLevelConfig),
            expedition: toExpeditionHudSummary(this.expeditionRun),
            levelIndex: w.levelIndex,
            levelNumber: w.level.levelNumber,
            difficulty: w.level.difficulty,
            levelName: w.level.name,
            objectiveHint: w.level.objectiveHint,
            elapsed: w.elapsed,
            timeRemaining: w.timeRemaining,
            parTime,
            hull: w.hull,
            maxHull: w.maxHull,
            shield: w.shield,
            maxShield: w.maxShield,
            shieldRechargeRatio: w.maxShield > 0 && w.shield < w.maxShield && w.shieldRechargeInterval > 0
                ? Math.max(0, Math.min(1, w.shieldRechargeTimer / w.shieldRechargeInterval))
                : 0,
            air: w.air,
            maxAir: w.maxAir,
            airConsumed: w.airConsumed,
            parAir,
            stageMedal: this.phase === 'victory' && parEval ? parEval.medal : 'none',
            metParTime: parEval ? parEval.metParTime : false,
            metParAir: parEval ? parEval.metParAir : false,
            strictAirCap: w.strictAirCap,
            airStallRatio: Math.min(1, w.airDepletedStallTimer / AIR_DEPLETED_STALL_LIMIT),
            score: w.score,
            buoysCollected: w.buoysCollected,
            totalBuoys: w.totalBuoys,
            cachesCollected: w.cachesCollected,
            totalCaches: w.totalCaches,
            beaconsCollected: w.beaconsCollected,
            totalBeacons: w.totalBeacons,
            sonarCooldown: w.sonarCooldown,
            sonarMaxCooldown: w.sonarMaxCooldown,
            sonarActive: w.sonar.active,
            sonarFrequency: this.sonarFrequency,
            hasLowVisibility: (w.level.lowVisibilityZones?.length ?? 0) > 0,
            cargoCredits: w.cargoCredits,
            cargoCreditsJettisoned: w.cargoCreditsJettisoned,
            emergencyPurgeMode: this.emergencyPurgeMode,
            emergencyPurgeCooldown: w.emergencyPurgeCooldown,
            emergencyPurgeMaxCooldown: w.emergencyPurgeMaxCooldown,
            emergencyAscentActive: w.emergencyAscentTimer > 0,
            activeCapsuleIndex: w.activeCapsuleIndex,
            capsules: w.capsules.map((c) => ({
                id: c.id,
                label: c.label,
                slotNumber: c.slotNumber,
                role: c.role,
                density: c.density,
                minDensity: c.minDensity,
                maxDensity: c.maxDensity,
                netBuoyancyAccel: c.netBuoyancyAccel,
            })),
            switchesActivated: w.switches.filter((s) => s.activated).length,
            totalSwitches: w.switches.length,
            activeTimers,
            outcome: w.outcome,
            defeatReason: w.defeatReason,
            scoreBreakdown: w.scoreBreakdown,
            isNewBestScore: this.isNewBestScore,
            isNewBestTime: this.isNewBestTime,
            pilotName: this.progress.pilotName,
            records: { ...this.progress.records },
            leaderboard: [...this.progress.leaderboard],
            highestUnlockedLevel: this.progress.highestUnlockedLevel,
            salvagedCredits: this.progress.salvagedCredits,
            lastCreditsEarned: this.lastCreditsEarned,
            lastCreditBreakdown: this.lastCreditBreakdown,
            upgrades: { ...this.progress.upgrades },
            depthMeters: this.latestPressure.depthMeters,
            pressureAtm: this.latestPressure.pressureAtm,
            pressureIntensity: this.latestPressure.pressureIntensity,
            pressureZone: this.latestPressure.pressureZone,
            depthProfile: buildDepthProfileSnapshot(w, this.latestPressure),
        });
    }
}

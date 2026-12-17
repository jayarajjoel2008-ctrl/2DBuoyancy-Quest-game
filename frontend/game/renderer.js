import { getCurrentState, getGateRect, getSonarBandSpec } from './physics.js';
import { computeImpactChromaticPulse, } from './pressureFx.js';
import { computeSonarDistortionBands, sampleHarmonicRippleRadius, } from './radarRipples.js';
import { WORLD_HEIGHT, WORLD_WIDTH, } from './types.js';
const DEPTH_TINTS = [
    [107, 214, 230],
    [112, 195, 247],
    [113, 226, 194],
    [148, 193, 244],
    [174, 193, 226],
    [101, 190, 216],
    [127, 210, 232],
    [139, 179, 226],
    [98, 181, 219],
    [170, 190, 229],
];
const AMBIENT_MOTES = Array.from({ length: 76 }, (_, index) => {
    const seed = index + 1;
    const fraction = (value) => value - Math.floor(value);
    return {
        x: fraction(Math.sin(seed * 127.1) * 43758.5453) * WORLD_WIDTH,
        depth: fraction(Math.sin(seed * 311.7) * 24634.6345),
        speed: 2 + fraction(Math.sin(seed * 74.7) * 12515.873) * 8,
        phase: fraction(Math.sin(seed * 19.3) * 7391.331) * Math.PI * 2,
        radius: 0.55 + fraction(Math.sin(seed * 51.9) * 9571.221) * 1.65,
    };
});

export function computeViewportTransform(canvasWidth, canvasHeight) {
    const safeW = Math.max(1, canvasWidth);
    const safeH = Math.max(1, canvasHeight);
    const scale = Math.min(safeW / WORLD_WIDTH, safeH / WORLD_HEIGHT);
    const offsetX = (safeW - WORLD_WIDTH * scale) * 0.5;
    const offsetY = (safeH - WORLD_HEIGHT * scale) * 0.5;
    return { scale, offsetX, offsetY, canvasWidth: safeW, canvasHeight: safeH };
}
function drawAtmosphericDepth(ctx, world, waterY, t, pressure) {
    const zones = world.level.waterZones;
    if (zones && zones.length === 0)
        return;
    const levelNumber = Math.max(1, Number(world.level.levelNumber) || 1);
    const palette = pressure?.pressureZone === 'abyssal'
        ? [122, 172, 224]
        : DEPTH_TINTS[(levelNumber - 1) % DEPTH_TINTS.length];
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (zones) {
        ctx.beginPath();
        for (const zone of zones) {
            ctx.rect(zone.x, zone.y, zone.w, zone.h);
        }
        ctx.clip();
    }
    if (!zones) {
        const depthRatio = Math.max(0, Math.min(1, pressure?.pressureIntensity ?? 0));
        for (let i = 0; i < 3; i++) {
            const x = 170 + i * 430 + Math.sin(t * (0.13 + i * 0.025) + i) * 34;
            const width = 72 + i * 16;
            const beam = ctx.createLinearGradient(x, waterY, x + 110, WORLD_HEIGHT);
            beam.addColorStop(0, `rgba(${palette.join(',')}, ${(0.045 - depthRatio * 0.014).toFixed(3)})`);
            beam.addColorStop(0.55, `rgba(${palette.join(',')}, ${(0.018 - depthRatio * 0.006).toFixed(3)})`);
            beam.addColorStop(1, `rgba(${palette.join(',')}, 0)`);
            ctx.fillStyle = beam;
            ctx.beginPath();
            ctx.moveTo(x - width * 0.5, waterY + 2);
            ctx.lineTo(x + width * 0.5, waterY + 2);
            ctx.lineTo(x + 150 + width, WORLD_HEIGHT);
            ctx.lineTo(x + 150 - width, WORLD_HEIGHT);
            ctx.closePath();
            ctx.fill();
        }
    }
    for (let i = 0; i < AMBIENT_MOTES.length; i++) {
        const mote = AMBIENT_MOTES[i];
        let x;
        let y;
        if (zones) {
            const zone = zones[i % zones.length];
            const u = ((mote.x / WORLD_WIDTH + t * mote.speed * 0.0015) % 1 + 1) % 1;
            x = zone.x + u * zone.w;
            y = zone.y + mote.depth * zone.h + Math.sin(t * 0.24 + mote.phase) * Math.min(9, zone.h * 0.025);
        }
        else {
            x = ((mote.x + t * mote.speed + Math.sin(t * 0.31 + mote.phase) * 14) % WORLD_WIDTH + WORLD_WIDTH) % WORLD_WIDTH;
            y = waterY + 8 + mote.depth * Math.max(8, WORLD_HEIGHT - waterY - 16);
        }
        const depthRatio = zones ? mote.depth : (y - waterY) / Math.max(1, WORLD_HEIGHT - waterY);
        const alpha = (0.055 + mote.radius * 0.018) * (1 - depthRatio * 0.38);
        const radius = mote.radius * (0.72 + depthRatio * 0.42);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = `rgb(${palette.join(',')})`;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        if (mote.radius > 1.65) {
            ctx.globalAlpha = alpha * 0.7;
            ctx.strokeStyle = `rgb(${palette.join(',')})`;
            ctx.lineWidth = Math.max(0.6, radius * 0.45);
            ctx.beginPath();
            ctx.moveTo(x - radius * 2.4, y + radius * 0.9);
            ctx.lineTo(x + radius * 1.5, y - radius * 0.8);
            ctx.stroke();
        }
    }
    if (!zones) {
        for (let band = 0; band < 5; band++) {
            const y = waterY + 18 + band * 23;
            ctx.globalAlpha = 0.12 - band * 0.014;
            ctx.strokeStyle = `rgb(${palette.join(',')})`;
            ctx.lineWidth = band === 0 ? 2 : 1;
            ctx.beginPath();
            for (let x = 0; x <= WORLD_WIDTH; x += 32) {
                const waveY = y + Math.sin(x * 0.021 + t * (1.1 + band * 0.08) + band) * (2 + band * 0.4);
                if (x === 0)
                    ctx.moveTo(x, waveY);
                else
                    ctx.lineTo(x, waveY);
            }
            ctx.stroke();
        }
    }
    ctx.restore();
}
function drawWaterCaustics(ctx, world, waterY, t, pressure) {
    const zones = world.level.waterZones ?? [
        { x: 0, y: waterY, w: WORLD_WIDTH, h: WORLD_HEIGHT - waterY, density: 1 },
    ];
    const pressureDim = Math.max(0.28, 1 - (pressure?.pressureIntensity ?? 0) * 0.62);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const zone of zones) {
        if (zone.w <= 0 || zone.h <= 0)
            continue;
        const color = zone.density < 0.88
            ? '173, 235, 255'
            : zone.density > 1.08
                ? '117, 255, 220'
                : '164, 232, 247';
        const shimmer = 0.72 + Math.sin(t * 1.35 + zone.x * 0.012) * 0.28;
        ctx.save();
        ctx.beginPath();
        ctx.rect(zone.x, zone.y, zone.w, zone.h);
        ctx.clip();
        ctx.lineCap = 'round';
        for (let row = 0; row < 5; row++) {
            const baseY = zone.y + zone.h * (0.12 + row * 0.18);
            ctx.strokeStyle = `rgba(${color}, ${(0.105 * pressureDim * shimmer).toFixed(3)})`;
            ctx.lineWidth = row % 2 === 0 ? 1.4 : 0.9;
            ctx.beginPath();
            for (let x = 0; x <= zone.w; x += 24) {
                const y = baseY +
                    Math.sin(x * 0.018 + t * 0.72 + row * 1.7) * 3.2 +
                    Math.sin(x * 0.043 - t * 0.46 + row) * 1.45;
                if (x === 0)
                    ctx.moveTo(zone.x + x, y);
                else
                    ctx.lineTo(zone.x + x, y);
            }
            ctx.stroke();
        }
        for (let column = 0; column < 6; column++) {
            const baseX = zone.x + zone.w * ((column + 0.5) / 6);
            ctx.strokeStyle = `rgba(${color}, ${(0.067 * pressureDim * shimmer).toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            for (let y = 0; y <= zone.h; y += 22) {
                const x = baseX +
                    Math.sin(y * 0.022 - t * 0.61 + column * 1.3) * 3.6 +
                    Math.sin(y * 0.047 + t * 0.38 + column) * 1.25;
                if (y === 0)
                    ctx.moveTo(x, zone.y + y);
                else
                    ctx.lineTo(x, zone.y + y);
            }
            ctx.stroke();
        }
        ctx.restore();
    }
    ctx.restore();
}
function drawCapsuleShadow(ctx, cap, world, t, pressure) {
    const zones = world.level.waterZones;
    const submerged = zones
        ? zones.some((zone) => cap.x >= zone.x &&
            cap.x <= zone.x + zone.w &&
            cap.y >= zone.y &&
            cap.y <= zone.y + zone.h)
        : cap.y >= world.level.waterSurfaceY;
    if (!submerged)
        return;
    const depth = Math.max(0, cap.y - world.level.waterSurfaceY);
    const light = Math.max(0.3, 1 - (pressure?.pressureIntensity ?? 0) * 0.58);
    const radiusX = cap.radius * (1.7 + Math.min(0.35, depth / WORLD_HEIGHT));
    const radiusY = Math.max(4, cap.radius * 0.48);
    const x = cap.x + 12 + Math.sin(t * 0.42 + cap.x * 0.01) * 4;
    const y = cap.y + cap.radius + 11 + Math.min(10, depth * 0.025);
    const shadow = ctx.createRadialGradient(x, y, 1, x, y, radiusX);
    shadow.addColorStop(0, `rgba(1, 8, 14, ${(0.24 * light).toFixed(3)})`);
    shadow.addColorStop(0.55, `rgba(2, 12, 18, ${(0.12 * light).toFixed(3)})`);
    shadow.addColorStop(1, 'rgba(2, 12, 18, 0)');
    ctx.save();
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}
export function renderGame(ctx, world, particles, vp, isTitleMode, pressure) {
    const { canvasWidth, canvasHeight, scale, offsetX, offsetY } = vp;
    const t = world.elapsed;
    // 1. Full-bleed outer architectural hull backdrop (eliminates bare black letterbox bars)
    ctx.fillStyle = '#07141F';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    // Subtle architectural grid lines on outer bezel
    ctx.strokeStyle = 'rgba(130, 195, 224, 0.035)';
    ctx.lineWidth = 1;
    const gridStep = 48;
    ctx.beginPath();
    for (let gx = (offsetX % gridStep); gx < canvasWidth; gx += gridStep) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, canvasHeight);
    }
    for (let gy = (offsetY % gridStep); gy < canvasHeight; gy += gridStep) {
        ctx.moveTo(0, gy);
        ctx.lineTo(canvasWidth, gy);
    }
    ctx.stroke();
    ctx.save();
    // Camera trauma shake + deep hydrostatic hull-compression micro-tremor
    const shakePower = world.shakeTrauma * world.shakeTrauma;
    const tremor = !isTitleMode && pressure ? pressure.microTremorPx : 0;
    const shakeX = (shakePower > 0.001 ? Math.sin(t * 71.3) * 11 * shakePower : 0) +
        (tremor > 0.02 ? Math.sin(t * 53.7) * tremor : 0);
    const shakeY = (shakePower > 0.001 ? Math.cos(t * 89.7) * 9 * shakePower : 0) +
        (tremor > 0.02 ? Math.cos(t * 67.1) * tremor * 0.75 : 0);
    ctx.translate(offsetX + shakeX * scale, offsetY + shakeY * scale);
    ctx.scale(scale, scale);
    // Clip strictly to logical hydro-basin frame
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.clip();
    const waterY = world.level.waterSurfaceY;
    const customZones = world.level.waterZones;
    if (customZones) {
        // Pressurized laboratory chamber backdrop (dry air wherever no WaterZone is placed)
        const chamberGrad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
        chamberGrad.addColorStop(0, '#0E202E');
        chamberGrad.addColorStop(0.5, '#0B1A26');
        chamberGrad.addColorStop(1, '#08141E');
        ctx.fillStyle = chamberGrad;
        ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        // Subtle structural vertical ribs on dry chamber wall
        ctx.fillStyle = 'rgba(130, 195, 224, 0.035)';
        for (let gx = 90; gx < WORLD_WIDTH; gx += 180) {
            ctx.fillRect(gx, 0, 10, WORLD_HEIGHT);
        }
        // Draw each placed custom Water Zone with density-coded tint and surface wave
        for (const zone of customZones) {
            drawWaterZone(ctx, zone, t);
        }
    }
    else {
        // 2. Above-water overhead laboratory chamber
        const airGrad = ctx.createLinearGradient(0, 0, 0, waterY);
        airGrad.addColorStop(0, '#102433');
        airGrad.addColorStop(1, '#1A3B4F');
        ctx.fillStyle = airGrad;
        ctx.fillRect(0, 0, WORLD_WIDTH, waterY + 8);
        // Subtle overhead chamber ceiling girders
        ctx.fillStyle = 'rgba(8, 20, 29, 0.45)';
        for (let gx = 90; gx < WORLD_WIDTH; gx += 180) {
            ctx.fillRect(gx, 0, 12, waterY);
        }
        // 3. Underwater bathymetric column gradient
        const waterGrad = ctx.createLinearGradient(0, waterY, 0, WORLD_HEIGHT);
        waterGrad.addColorStop(0, '#175B73');
        waterGrad.addColorStop(0.22, '#0E4259');
        waterGrad.addColorStop(0.65, '#092B3E');
        waterGrad.addColorStop(1, '#051825');
        ctx.fillStyle = waterGrad;
        ctx.fillRect(0, waterY, WORLD_WIDTH, WORLD_HEIGHT - waterY);
        // 4. Sunlit volumetric caustic rays descending from the surface
        for (let i = 0; i < 5; i++) {
            const baseX = 140 + i * 245 + Math.sin(t * 0.45 + i * 1.4) * 34;
            const topW = 52 + (i % 3) * 20;
            const botW = topW * 2.2;
            ctx.fillStyle = 'rgba(138, 232, 255, 0.055)';
            ctx.beginPath();
            ctx.moveTo(baseX - topW * 0.5, waterY);
            ctx.lineTo(baseX + topW * 0.5, waterY);
            ctx.lineTo(baseX + 105 + botW * 0.5, WORLD_HEIGHT);
            ctx.lineTo(baseX + 105 - botW * 0.5, WORLD_HEIGHT);
            ctx.closePath();
            ctx.fill();
        }
    }
    drawAtmosphericDepth(ctx, world, waterY, t, pressure);
    drawWaterCaustics(ctx, world, waterY, t, pressure);
    // 5. Architectural depth elevation markings on back wall
    drawDepthScale(ctx, waterY);
    // 6. Diegetic stencil guides on backwall (hidden on title screen for clean composition)
    if (!isTitleMode) {
        drawGuideStencils(ctx, world);
    }
    // 7. Animated laminar hydro-current channels (non-hidden currents; hidden ones stay shrouded until sonar reveal)
    for (const rawCur of world.level.currents) {
        const revTimer = world.currentRevealTimers[rawCur.id] ?? 0;
        const activeCur = getCurrentState(rawCur, t, revTimer);
        if (!activeCur.hidden) {
            drawCurrentZone(ctx, activeCur, t, false);
        }
    }
    // 8. Hydraulic conduit pipes linking switches to gates (background layer)
    for (const sw of world.switches) {
        drawSwitchConduit(ctx, sw, t);
    }
    // 9. Extraction Dock bay
    drawExtractionDock(ctx, world.level.dock, world, t);
    // 10. Structural riveted steel/masonry walls
    for (const wall of world.level.walls) {
        drawWall(ctx, wall);
    }
    // 11. Environmental Switches (Weight Plates & Buoyancy Valves)
    for (const sw of world.switches) {
        drawSwitch(ctx, sw, t);
    }
    // 12. Sliding Hydraulic Gates
    for (const gate of world.gates) {
        drawGate(ctx, gate);
    }
    // 13. Thermal Steam Vents (visible ones normally; hidden unrevealed ones as faint shadow under murk)
    for (const vent of world.vents) {
        if (!vent.hidden) {
            drawThermalVent(ctx, vent, t);
        }
        else if (vent.revealTimer <= 0) {
            ctx.save();
            ctx.globalAlpha = 0.14;
            drawThermalVent(ctx, vent, t);
            ctx.restore();
        }
    }
    // 13b. Hazard Spike Strips (sandbox / custom puzzles)
    if (world.level.spikes && world.level.spikes.length > 0) {
        for (const sp of world.level.spikes) {
            const spRev = world.spikeRevealTimers[sp.id] ?? 0;
            if (!sp.hidden) {
                drawSpikeStrip(ctx, sp);
            }
            else if (spRev <= 0) {
                ctx.save();
                ctx.globalAlpha = 0.14;
                drawSpikeStrip(ctx, sp);
                ctx.restore();
            }
        }
    }
    // 14. Naval Contact Mines (visible ones normally; hidden unrevealed ones faint shadow under murk)
    for (const mine of world.mines) {
        if (!mine.hidden) {
            drawMine(ctx, mine, t);
        }
        else if (mine.revealTimer <= 0) {
            ctx.save();
            ctx.globalAlpha = 0.12;
            drawMine(ctx, mine, t);
            ctx.restore();
        }
    }
    // 15. Bonus Brass Data Buoys
    for (const buoy of world.buoys) {
        if (buoy.collected)
            continue;
        drawBuoy(ctx, buoy.x, buoy.y + Math.sin(buoy.bobPhase) * 5, buoy.radius, t);
    }
    // 15b. Low-Visibility Abyssal Silt Zones (obscures hidden threats & secret caches until sonar pinged)
    const activeCap = world.capsules[world.activeCapsuleIndex];
    if (world.level.lowVisibilityZones && world.level.lowVisibilityZones.length > 0) {
        for (const zone of world.level.lowVisibilityZones) {
            drawLowVisibilityZone(ctx, zone, activeCap ?? null, isTitleMode, t);
        }
    }
    // 15c. Sonar-Revealed Entities (rendered crisply above the low-visibility shroud with sonar reticles)
    for (const rawCur of world.level.currents) {
        const revTimer = world.currentRevealTimers[rawCur.id] ?? 0;
        if (!rawCur.hidden || revTimer <= 0)
            continue;
        const activeCur = getCurrentState(rawCur, t, revTimer);
        const revAlpha = Math.min(1, revTimer / 1.5);
        ctx.save();
        ctx.globalAlpha = revAlpha;
        drawCurrentZone(ctx, activeCur, t, true);
        ctx.restore();
    }
    for (const vent of world.vents) {
        if (!vent.hidden || vent.revealTimer <= 0)
            continue;
        const revAlpha = Math.min(1, vent.revealTimer / 1.5);
        ctx.save();
        ctx.globalAlpha = revAlpha;
        drawThermalVent(ctx, vent, t);
        drawSonarReticle(ctx, vent.x, vent.y - 26, 26, '#FF5C8A', 'VENT', t);
        ctx.restore();
    }
    if (world.level.spikes && world.level.spikes.length > 0) {
        for (const sp of world.level.spikes) {
            const spRev = world.spikeRevealTimers[sp.id] ?? 0;
            if (!sp.hidden || spRev <= 0)
                continue;
            const revAlpha = Math.min(1, spRev / 1.5);
            ctx.save();
            ctx.globalAlpha = revAlpha;
            drawSpikeStrip(ctx, sp);
            drawSonarReticle(ctx, sp.x + sp.w * 0.5, sp.y + sp.h * 0.5, Math.max(20, Math.min(sp.w, sp.h) * 0.6), '#FF5C8A', 'SPIKES', t);
            ctx.restore();
        }
    }
    for (const mine of world.mines) {
        if (!mine.hidden || mine.revealTimer <= 0)
            continue;
        const revAlpha = Math.min(1, mine.revealTimer / 1.5);
        ctx.save();
        ctx.globalAlpha = revAlpha;
        drawMine(ctx, mine, t);
        drawSonarReticle(ctx, mine.x, mine.y, mine.radius + 13, '#FF5C8A', 'MINE', t);
        ctx.restore();
    }
    // 15d. Sonar-Discovered Secret Salvage Caches
    for (const cache of world.secretCaches) {
        if (cache.collected || !cache.revealed)
            continue;
        drawSecretCache(ctx, cache, t);
    }
    // 15e. Hidden Encrypted Salvage Beacons (scrambled hint on wrong band; crystalline unlocked on matching directional beam)
    for (const beacon of world.encryptedBeacons) {
        if (beacon.collected)
            continue;
        if (!beacon.decrypted && beacon.hintTimer <= 0)
            continue;
        drawEncryptedBeacon(ctx, beacon, t);
    }
    // 16. Salvage Capsules (draw inactive first, active on top)
    const shieldRechargeRatio = world.maxShield > 0 && world.shield < world.maxShield && world.shieldRechargeInterval > 0
        ? Math.max(0, Math.min(1, world.shieldRechargeTimer / world.shieldRechargeInterval))
        : 0;
    for (const capsule of world.capsules) {
        drawCapsuleShadow(ctx, capsule, world, t, pressure);
    }
    for (let i = 0; i < world.capsules.length; i++) {
        if (i === world.activeCapsuleIndex)
            continue;
        drawCapsule(ctx, world.capsules[i], false, isTitleMode, t, world.upgrades.hullPlating, world.shield, world.maxShield, shieldRechargeRatio);
    }
    if (activeCap) {
        // Diegetic directional sonar aiming cone guide when tuned to Low (0.6k) or High (4.2k) beam
        if (!isTitleMode && world.sonarFrequency !== 'wide') {
            drawSonarAimGuide(ctx, activeCap, world.sonarFrequency, world.sonarAimAngle, t);
        }
        drawCapsule(ctx, activeCap, true, isTitleMode, t, world.upgrades.hullPlating, world.shield, world.maxShield, shieldRechargeRatio, world.emergencyAscentTimer);
    }
    for (const breach of world.hullBreaches ?? []) {
        drawHullBreach(ctx, breach, t);
    }
    // 17. Animated Water Surface Line & Shimmer (global surface on campaign levels)
    if (!customZones) {
        drawWaterSurface(ctx, waterY, t);
    }
    // 17b. Radial Sonar Ripple Refraction Distortion, Scanning Pulse, Radar Ripples & Holographic Echoes
    if (!isTitleMode && world.sonar.active) {
        applySonarRadialRippleDistortion(ctx, vp, world.sonar, t);
    }
    if (world.sonar.active) {
        drawSonarWave(ctx, world.sonar, t);
    }
    if (world.radarRipples.length > 0) {
        drawSonarRadarRipples(ctx, world.radarRipples, t);
    }
    if (world.holographicEchoes.length > 0) {
        drawHolographicEchoes(ctx, world.holographicEchoes, t);
    }
    // 18. Pooled Particle System (bubbles, flood mist, water splashes, foam ripples, rings, steam, sparks)
    drawParticles(ctx, particles);
    // 19. Subtle basin brass border frame
    ctx.strokeStyle = 'rgba(204, 162, 89, 0.42)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, WORLD_WIDTH - 2, WORLD_HEIGHT - 2);
    // 20. Peripheral damage vignette on hull impact
    if (world.damageVignette > 0.01) {
        const vigGrad = ctx.createRadialGradient(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.5, WORLD_WIDTH * 0.28, WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.5, WORLD_WIDTH * 0.62);
        vigGrad.addColorStop(0, 'rgba(239, 71, 111, 0)');
        vigGrad.addColorStop(1, `rgba(239, 71, 111, ${(world.damageVignette * 0.42).toFixed(3)})`);
        ctx.fillStyle = vigGrad;
        ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }
    // 21. Dynamic depth-pressure underwater distortion, hull shockwaves, RGB chromatic aberration & crush vignette
    const hasShockwaves = world.hullShockwaves.length > 0 && pressure && pressure.userFxScale > 0.01;
    if (!isTitleMode &&
        pressure &&
        (pressure.distortionStrength > 0.025 ||
            pressure.edgeVignetteAlpha > 0.02 ||
            pressure.chromaticOffsetPx > 0.2 ||
            hasShockwaves)) {
        applyDepthPressurePostFx(ctx, vp, pressure, world.hullShockwaves, t);
    }
    ctx.restore();
}
let cachedPressureBuffers = null;
function getPressurePostBuffers() {
    if (typeof document === 'undefined')
        return null;
    if (cachedPressureBuffers)
        return cachedPressureBuffers;
    const postCanvas = document.createElement('canvas');
    postCanvas.width = WORLD_WIDTH;
    postCanvas.height = WORLD_HEIGHT;
    const postCtx = postCanvas.getContext('2d');
    const redCanvas = document.createElement('canvas');
    redCanvas.width = 640;
    redCanvas.height = 360;
    const redCtx = redCanvas.getContext('2d');
    const cyanCanvas = document.createElement('canvas');
    cyanCanvas.width = 640;
    cyanCanvas.height = 360;
    const cyanCtx = cyanCanvas.getContext('2d');
    if (!postCtx || !redCtx || !cyanCtx)
        return null;
    cachedPressureBuffers = { postCanvas, postCtx, redCanvas, redCtx, cyanCanvas, cyanCtx };
    return cachedPressureBuffers;
}
function captureBasinFrameToPostCanvas(ctx, vp) {
    const sourceCanvas = ctx.canvas;
    const buffers = sourceCanvas && sourceCanvas.width > 0 && sourceCanvas.height > 0
        ? getPressurePostBuffers()
        : null;
    if (!buffers)
        return null;
    const dprX = sourceCanvas.width / Math.max(1, vp.canvasWidth);
    const dprY = sourceCanvas.height / Math.max(1, vp.canvasHeight);
    const sx = Math.max(0, Math.round(vp.offsetX * dprX));
    const sy = Math.max(0, Math.round(vp.offsetY * dprY));
    const sw = Math.min(sourceCanvas.width - sx, Math.round(WORLD_WIDTH * vp.scale * dprX));
    const sh = Math.min(sourceCanvas.height - sy, Math.round(WORLD_HEIGHT * vp.scale * dprY));
    if (sw <= 16 || sh <= 16)
        return null;
    const { postCanvas, postCtx } = buffers;
    const pw = postCanvas.width;
    const ph = postCanvas.height;
    postCtx.globalCompositeOperation = 'source-over';
    postCtx.clearRect(0, 0, pw, ph);
    postCtx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, pw, ph);
    return { buffers, pw, ph };
}
/**
 * Applies concentric optical radial ripple distortion (wavefront refraction crest +
 * counter-refraction trough) across the underwater scene as an active sonar pulse expands.
 */
function applySonarRadialRippleDistortion(ctx, vp, sonar, t) {
    const bands = computeSonarDistortionBands(sonar);
    if (bands.length === 0)
        return;
    const captured = captureBasinFrameToPostCanvas(ctx, vp);
    if (!captured)
        return;
    const { buffers, pw, ph } = captured;
    const { postCanvas } = buffers;
    const isOmni = sonar.halfArc >= Math.PI - 0.01 || sonar.frequency === 'wide';
    for (let b = 0; b < bands.length; b++) {
        const band = bands[b];
        const span = Math.max(0.05, band.endAngle - band.startAngle);
        const steps = isOmni ? 84 : Math.max(28, Math.round(span * 42));
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
            const theta = band.startAngle + (span * i) / steps;
            const rOut = sampleHarmonicRippleRadius(band.outerRadius, theta, sonar.frequency, t + (band.isCrest ? 0 : 0.35), band.isCrest ? 0 : 1);
            const px = sonar.x + Math.cos(theta) * rOut;
            const py = sonar.y + Math.sin(theta) * rOut;
            if (i === 0)
                ctx.moveTo(px, py);
            else
                ctx.lineTo(px, py);
        }
        for (let i = steps; i >= 0; i--) {
            const theta = band.startAngle + (span * i) / steps;
            const rIn = sampleHarmonicRippleRadius(band.innerRadius, theta, sonar.frequency, t + (band.isCrest ? 0.15 : 0.5), band.isCrest ? 1 : 2);
            ctx.lineTo(sonar.x + Math.cos(theta) * rIn, sonar.y + Math.sin(theta) * rIn);
        }
        ctx.closePath();
        ctx.clip();
        // Radial lens refraction around the sonar emitter origin
        ctx.globalAlpha = band.alpha;
        ctx.translate(sonar.x, sonar.y);
        ctx.scale(band.scaleFactor, band.scaleFactor);
        ctx.translate(-sonar.x, -sonar.y);
        ctx.drawImage(postCanvas, 0, 0, pw, ph, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        // Subtle caustic chromatic shimmer along the leading distortion crest
        if (band.isCrest) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = Math.min(0.4, sonar.alpha * 0.35);
            ctx.strokeStyle =
                sonar.frequency === 'low'
                    ? 'rgba(253, 230, 138, 0.45)'
                    : sonar.frequency === 'high'
                        ? 'rgba(192, 132, 252, 0.45)'
                        : 'rgba(103, 232, 249, 0.45)';
            ctx.lineWidth = 2.4;
            traceHarmonicSonarArc(ctx, sonar.x, sonar.y, (band.innerRadius + band.outerRadius) * 0.5, band.startAngle, band.endAngle, sonar.frequency, t + 0.18, isOmni, 0, 1);
            ctx.stroke();
        }
        ctx.restore();
    }
}
function applyHullShockwaveDistortion(ctx, postCanvas, pw, ph, shockwaves, fxScale, t) {
    if (fxScale <= 0.01 || shockwaves.length === 0)
        return;
    for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        if (sw.alpha <= 0.02 || sw.radius <= 4)
            continue;
        const a = sw.alpha * fxScale;
        const outerR = sw.radius;
        const innerR = Math.max(4, outerR - sw.bandWidth);
        const troughInnerR = Math.max(4, innerR - sw.bandWidth * 0.72);
        // 1. Primary expanding radial lens refraction ring (outward shockwave bulge)
        ctx.save();
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, outerR, 0, Math.PI * 2);
        ctx.arc(sw.x, sw.y, innerR, Math.PI * 2, 0, true);
        ctx.closePath();
        ctx.clip();
        const crestScale = 1 + sw.distortionPx * a * 0.0026;
        ctx.globalAlpha = Math.min(0.95, 0.72 + a * 0.25);
        ctx.translate(sw.x, sw.y);
        ctx.scale(crestScale, crestScale);
        ctx.translate(-sw.x, -sw.y);
        ctx.drawImage(postCanvas, 0, 0, pw, ph, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        ctx.restore();
        // 2. Trailing counter-compression trough ring
        if (innerR > troughInnerR + 4) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(sw.x, sw.y, innerR, 0, Math.PI * 2);
            ctx.arc(sw.x, sw.y, troughInnerR, Math.PI * 2, 0, true);
            ctx.closePath();
            ctx.clip();
            const troughScale = 1 - sw.distortionPx * a * 0.0017;
            ctx.globalAlpha = Math.min(0.85, 0.55 + a * 0.28);
            ctx.translate(sw.x, sw.y);
            ctx.scale(troughScale, troughScale);
            ctx.translate(-sw.x, -sw.y);
            ctx.drawImage(postCanvas, 0, 0, pw, ph, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
            ctx.restore();
        }
        // 3. Additive chromatic shockwave ring + hull-stress refraction arcs
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const primaryRgb = sw.kind === 'hull_damage'
            ? '255, 64, 108'
            : sw.kind === 'shield_impact'
                ? '103, 232, 249'
                : '255, 194, 92';
        const splitRgb = sw.kind === 'shield_impact' ? '192, 132, 252' : '0, 229, 255';
        // Outer chromatic dispersion edge
        ctx.strokeStyle = `rgba(${primaryRgb}, ${(0.48 * a).toFixed(3)})`;
        ctx.lineWidth = Math.max(2, 5.2 * a);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, outerR, 0, Math.PI * 2);
        ctx.stroke();
        // Inner counter-phase chromatic fringe
        ctx.strokeStyle = `rgba(${splitRgb}, ${(0.42 * a).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, 2.6 * a);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, Math.max(4, outerR - 4.5), 0, Math.PI * 2);
        ctx.stroke();
        // Sharp hull-stress fracture sparks on hull damage
        if (sw.kind === 'hull_damage') {
            ctx.strokeStyle = `rgba(255, 226, 235, ${(0.55 * a).toFixed(3)})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2 + sw.id * 0.7 + t * 0.4;
                const r0 = Math.max(6, outerR - 10);
                const r1 = outerR + 7;
                ctx.moveTo(sw.x + Math.cos(ang) * r0, sw.y + Math.sin(ang) * r0);
                ctx.lineTo(sw.x + Math.cos(ang) * r1, sw.y + Math.sin(ang) * r1);
            }
            ctx.stroke();
        }
        ctx.restore();
    }
}
function applyDepthPressurePostFx(ctx, vp, pressure, hullShockwaves, t) {
    const chromaticPulse = computeImpactChromaticPulse(pressure, hullShockwaves, pressure.userFxScale, t);
    const hasActiveShockwaves = pressure.userFxScale > 0.01 && hullShockwaves.some((sw) => sw.alpha > 0.02);
    const captured = pressure.barrelWarpPx > 0.12 || chromaticPulse.offsetPx > 0.2 || hasActiveShockwaves
        ? captureBasinFrameToPostCanvas(ctx, vp)
        : null;
    if (captured) {
        const { buffers, pw, ph } = captured;
        const { postCanvas, redCanvas, redCtx, cyanCanvas, cyanCtx } = buffers;
        if (pw > 16 && ph > 16) {
            // A. Hydrostatic underwater pressure wave refraction slices (keeps center ultra-legible, warps depth/perimeter)
            if (pressure.barrelWarpPx > 0.14) {
                const slices = 24;
                const srcSliceH = ph / slices;
                const dstSliceH = WORLD_HEIGHT / slices;
                const pad = Math.ceil(pressure.barrelWarpPx) + 3;
                ctx.save();
                for (let i = 0; i < slices; i++) {
                    const normY = (i + 0.5) / slices;
                    const distFromCenter = Math.abs(normY - 0.5) * 2;
                    const edgeWeight = 0.24 + 0.76 * Math.pow(distFromCenter, 1.35);
                    const wave = Math.sin(normY * Math.PI * 2.8 + t * pressure.waveSpeed) +
                        Math.cos(normY * Math.PI * 5.2 - t * pressure.waveSpeed * 0.72) * 0.36;
                    const dx = wave * pressure.barrelWarpPx * edgeWeight;
                    const pinch = 1 + edgeWeight * pressure.distortionStrength * 0.014;
                    const drawW = (WORLD_WIDTH + pad * 2) * pinch;
                    const drawX = dx - (drawW - WORLD_WIDTH) * 0.5;
                    ctx.drawImage(postCanvas, 0, i * srcSliceH, pw, srcSliceH + 0.5, drawX, i * dstSliceH, drawW, dstSliceH + 0.9);
                }
                ctx.restore();
            }
            // A2. Real-time hull stress shockwave radial screen distortion
            if (hasActiveShockwaves) {
                applyHullShockwaveDistortion(ctx, postCanvas, pw, ph, hullShockwaves, pressure.userFxScale, t);
            }
            // B. True RGB Chromatic Aberration + Dynamic Impact Chromatic Pulses
            if (chromaticPulse.offsetPx > 0.22 && chromaticPulse.alpha > 0.018) {
                const cw = redCanvas.width;
                const ch = redCanvas.height;
                // Isolate Red optical channel
                redCtx.globalCompositeOperation = 'source-over';
                redCtx.clearRect(0, 0, cw, ch);
                redCtx.drawImage(postCanvas, 0, 0, cw, ch);
                redCtx.globalCompositeOperation = 'multiply';
                redCtx.fillStyle = '#FF2A58';
                redCtx.fillRect(0, 0, cw, ch);
                redCtx.globalCompositeOperation = 'source-over';
                // Isolate Cyan optical channel
                cyanCtx.globalCompositeOperation = 'source-over';
                cyanCtx.clearRect(0, 0, cw, ch);
                cyanCtx.drawImage(postCanvas, 0, 0, cw, ch);
                cyanCtx.globalCompositeOperation = 'multiply';
                cyanCtx.fillStyle = '#00E5FF';
                cyanCtx.fillRect(0, 0, cw, ch);
                cyanCtx.globalCompositeOperation = 'source-over';
                const offX = chromaticPulse.offsetX;
                const offY = chromaticPulse.offsetY;
                ctx.save();
                ctx.globalCompositeOperation = 'screen';
                ctx.globalAlpha = chromaticPulse.alpha * 0.65;
                ctx.drawImage(redCanvas, -offX, -offY, WORLD_WIDTH, WORLD_HEIGHT);
                ctx.drawImage(cyanCanvas, offX, offY, WORLD_WIDTH, WORLD_HEIGHT);
                ctx.restore();
                // Crisp prismatic red/cyan optical viewport rim fringes along outer basin edges
                ctx.save();
                const rimAlpha = Math.min(0.62, chromaticPulse.alpha * 0.92);
                const absOffX = Math.abs(offX);
                const absOffY = Math.abs(offY);
                ctx.lineWidth = Math.max(1.5, chromaticPulse.offsetPx * 0.72);
                ctx.strokeStyle = `rgba(255, 42, 88, ${rimAlpha.toFixed(3)})`;
                ctx.strokeRect(absOffX * 0.65, absOffY * 0.65, WORLD_WIDTH - absOffX * 1.3, WORLD_HEIGHT - absOffY * 1.3);
                ctx.strokeStyle = `rgba(0, 229, 255, ${rimAlpha.toFixed(3)})`;
                ctx.strokeRect(absOffX * 1.4, absOffY * 1.4, WORLD_WIDTH - absOffX * 2.8, WORLD_HEIGHT - absOffY * 2.8);
                ctx.restore();
            }
        }
    }
    // C. Hydrostatic abyssal crush vignette & bathyscaphe viewport corner stress arcs
    if (pressure.edgeVignetteAlpha > 0.015) {
        const innerR = WORLD_WIDTH * (0.34 - pressure.pressureIntensity * 0.08);
        const outerR = WORLD_WIDTH * 0.64;
        const vig = ctx.createRadialGradient(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.5, innerR, WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.5, outerR);
        vig.addColorStop(0, 'rgba(2, 10, 19, 0)');
        vig.addColorStop(0.7, `rgba(2, 12, 24, ${(pressure.edgeVignetteAlpha * 0.42).toFixed(3)})`);
        vig.addColorStop(1, `rgba(1, 6, 14, ${pressure.edgeVignetteAlpha.toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        // Subtle refracted curved viewport stress arcs at twilight & abyssal pressure
        if (pressure.pressureIntensity > 0.38 && pressure.distortionStrength > 0.15) {
            const arcAlpha = Math.min(0.32, (pressure.pressureIntensity - 0.32) * 0.45);
            const pulse = 1 + Math.sin(t * 2.6) * 0.04;
            ctx.save();
            ctx.strokeStyle =
                pressure.pressureZone === 'abyssal'
                    ? `rgba(255, 84, 118, ${arcAlpha.toFixed(3)})`
                    : `rgba(103, 232, 249, ${arcAlpha.toFixed(3)})`;
            ctx.lineWidth = 1.6;
            const r = 135 * pulse;
            const corners = [
                [24, 24, 0, Math.PI * 0.5],
                [WORLD_WIDTH - 24, 24, Math.PI * 0.5, Math.PI],
                [WORLD_WIDTH - 24, WORLD_HEIGHT - 24, Math.PI, Math.PI * 1.5],
                [24, WORLD_HEIGHT - 24, Math.PI * 1.5, Math.PI * 2],
            ];
            for (const [cx, cy, a0, a1] of corners) {
                ctx.beginPath();
                ctx.arc(cx, cy, r, a0, a1);
                ctx.stroke();
            }
            ctx.restore();
        }
    }
}
function drawWaterZone(ctx, zone, t) {
    const isBrine = zone.density >= 1.12;
    const isAerated = zone.density <= 0.88;
    ctx.save();
    const grad = ctx.createLinearGradient(zone.x, zone.y, zone.x, zone.y + zone.h);
    if (isBrine) {
        grad.addColorStop(0, 'rgba(24, 114, 110, 0.82)');
        grad.addColorStop(0.55, 'rgba(13, 74, 78, 0.88)');
        grad.addColorStop(1, 'rgba(8, 42, 48, 0.94)');
    }
    else if (isAerated) {
        grad.addColorStop(0, 'rgba(54, 138, 170, 0.56)');
        grad.addColorStop(0.6, 'rgba(28, 92, 124, 0.64)');
        grad.addColorStop(1, 'rgba(14, 52, 76, 0.72)');
    }
    else {
        grad.addColorStop(0, 'rgba(23, 91, 115, 0.78)');
        grad.addColorStop(0.55, 'rgba(13, 59, 82, 0.84)');
        grad.addColorStop(1, 'rgba(7, 30, 46, 0.9)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
    // Subtle side & bottom containment border
    ctx.strokeStyle = isBrine
        ? 'rgba(84, 232, 198, 0.35)'
        : isAerated
            ? 'rgba(160, 234, 255, 0.35)'
            : 'rgba(126, 214, 240, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(zone.x + 0.75, zone.y + 0.75, zone.w - 1.5, zone.h - 1.5);
    // Animated top meniscus wave along the top edge of this water zone
    ctx.beginPath();
    ctx.moveTo(zone.x, zone.y);
    const steps = Math.max(4, Math.floor(zone.w / 20));
    for (let i = 0; i <= steps; i++) {
        const px = zone.x + (zone.w * i) / steps;
        const wave = Math.sin(px * 0.024 + t * 2.8) * 2.2 + Math.cos(px * 0.05 - t * 2) * 1.0;
        ctx.lineTo(px, zone.y + wave);
    }
    ctx.strokeStyle = isBrine
        ? 'rgba(138, 255, 224, 0.85)'
        : isAerated
            ? 'rgba(218, 250, 255, 0.9)'
            : 'rgba(182, 245, 255, 0.82)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Density stencil badge in bottom-left corner of water zone
    ctx.fillStyle = isBrine
        ? 'rgba(138, 255, 224, 0.65)'
        : isAerated
            ? 'rgba(204, 244, 255, 0.68)'
            : 'rgba(164, 224, 244, 0.52)';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    const tag = `${zone.label ? `${zone.label} · ` : ''}ρ ${zone.density.toFixed(2)}`;
    ctx.fillText(tag, zone.x + 10, zone.y + 18);
    ctx.restore();
}
function drawSpikeStrip(ctx, sp) {
    ctx.save();
    const baseThickness = 6;
    const isHorizontal = sp.orientation === 'up' || sp.orientation === 'down';
    const toothSpacing = 18;
    // Cast-iron mounting bar
    ctx.fillStyle = '#2B3A46';
    ctx.strokeStyle = '#101820';
    ctx.lineWidth = 1.4;
    if (sp.orientation === 'up') {
        ctx.fillRect(sp.x, sp.y + sp.h - baseThickness, sp.w, baseThickness);
        const count = Math.max(2, Math.floor(sp.w / toothSpacing));
        const step = sp.w / count;
        for (let i = 0; i < count; i++) {
            const tx = sp.x + i * step;
            ctx.beginPath();
            ctx.moveTo(tx + 1, sp.y + sp.h - baseThickness);
            ctx.lineTo(tx + step * 0.5, sp.y);
            ctx.lineTo(tx + step - 1, sp.y + sp.h - baseThickness);
            ctx.closePath();
            ctx.fillStyle = '#4B6070';
            ctx.fill();
            ctx.stroke();
            // Crimson hazard tip highlight
            ctx.beginPath();
            ctx.moveTo(tx + step * 0.34, sp.y + sp.h * 0.36);
            ctx.lineTo(tx + step * 0.5, sp.y);
            ctx.lineTo(tx + step * 0.66, sp.y + sp.h * 0.36);
            ctx.closePath();
            ctx.fillStyle = '#EF476F';
            ctx.fill();
        }
    }
    else if (sp.orientation === 'down') {
        ctx.fillRect(sp.x, sp.y, sp.w, baseThickness);
        const count = Math.max(2, Math.floor(sp.w / toothSpacing));
        const step = sp.w / count;
        for (let i = 0; i < count; i++) {
            const tx = sp.x + i * step;
            ctx.beginPath();
            ctx.moveTo(tx + 1, sp.y + baseThickness);
            ctx.lineTo(tx + step * 0.5, sp.y + sp.h);
            ctx.lineTo(tx + step - 1, sp.y + baseThickness);
            ctx.closePath();
            ctx.fillStyle = '#4B6070';
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(tx + step * 0.34, sp.y + sp.h * 0.64);
            ctx.lineTo(tx + step * 0.5, sp.y + sp.h);
            ctx.lineTo(tx + step * 0.66, sp.y + sp.h * 0.64);
            ctx.closePath();
            ctx.fillStyle = '#EF476F';
            ctx.fill();
        }
    }
    else if (sp.orientation === 'left') {
        ctx.fillRect(sp.x + sp.w - baseThickness, sp.y, baseThickness, sp.h);
        const count = Math.max(2, Math.floor(sp.h / toothSpacing));
        const step = sp.h / count;
        for (let i = 0; i < count; i++) {
            const ty = sp.y + i * step;
            ctx.beginPath();
            ctx.moveTo(sp.x + sp.w - baseThickness, ty + 1);
            ctx.lineTo(sp.x, ty + step * 0.5);
            ctx.lineTo(sp.x + sp.w - baseThickness, ty + step - 1);
            ctx.closePath();
            ctx.fillStyle = '#4B6070';
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sp.x + sp.w * 0.36, ty + step * 0.34);
            ctx.lineTo(sp.x, ty + step * 0.5);
            ctx.lineTo(sp.x + sp.w * 0.36, ty + step * 0.66);
            ctx.closePath();
            ctx.fillStyle = '#EF476F';
            ctx.fill();
        }
    }
    else if (!isHorizontal) {
        // right
        ctx.fillRect(sp.x, sp.y, baseThickness, sp.h);
        const count = Math.max(2, Math.floor(sp.h / toothSpacing));
        const step = sp.h / count;
        for (let i = 0; i < count; i++) {
            const ty = sp.y + i * step;
            ctx.beginPath();
            ctx.moveTo(sp.x + baseThickness, ty + 1);
            ctx.lineTo(sp.x + sp.w, ty + step * 0.5);
            ctx.lineTo(sp.x + baseThickness, ty + step - 1);
            ctx.closePath();
            ctx.fillStyle = '#4B6070';
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sp.x + sp.w * 0.64, ty + step * 0.34);
            ctx.lineTo(sp.x + sp.w, ty + step * 0.5);
            ctx.lineTo(sp.x + sp.w * 0.64, ty + step * 0.66);
            ctx.closePath();
            ctx.fillStyle = '#EF476F';
            ctx.fill();
        }
    }
    ctx.restore();
}
function drawDepthScale(ctx, waterY) {
    ctx.save();
    ctx.strokeStyle = 'rgba(152, 214, 236, 0.08)';
    ctx.fillStyle = 'rgba(152, 214, 236, 0.18)';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    for (let d = 1; d <= 5; d++) {
        const y = waterY + d * 105;
        if (y >= WORLD_HEIGHT - 54)
            break;
        ctx.beginPath();
        ctx.setLineDash([4, 8]);
        ctx.moveTo(46, y);
        ctx.lineTo(WORLD_WIDTH - 46, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillText(`-${d * 10}m`, 46, y - 5);
    }
    ctx.restore();
}
function drawGuideStencils(ctx, world) {
    ctx.save();
    ctx.textAlign = 'center';
    for (const g of world.level.guides) {
        ctx.fillStyle = 'rgba(190, 236, 250, 0.34)';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillText(g.title, g.x, g.y);
        ctx.fillStyle = 'rgba(190, 236, 250, 0.24)';
        ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(g.detail, g.x, g.y + 15);
    }
    ctx.restore();
}
function drawCurrentZone(ctx, cur, t, sonarHighlighted = false) {
    const isCounter = cur.vx < -10;
    const isUp = cur.vy < -20;
    const flash = cur.reversingSoon ? 0.5 + 0.5 * Math.sin(t * 22) : 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cur.x, cur.y, cur.w, cur.h);
    ctx.clip();
    // Translucent laminar water band tint (flashes amber-coral just before tidal reversal, cyan-emerald on sonar lock)
    ctx.fillStyle = sonarHighlighted
        ? 'rgba(56, 232, 245, 0.14)'
        : cur.reversingSoon
            ? `rgba(255, 145, 77, ${(0.09 + flash * 0.09).toFixed(3)})`
            : isCounter
                ? 'rgba(245, 166, 35, 0.085)'
                : isUp
                    ? 'rgba(46, 230, 166, 0.085)'
                    : 'rgba(126, 224, 255, 0.08)';
    ctx.fillRect(cur.x, cur.y, cur.w, cur.h);
    // Flow boundary rails (solid bright corners on moving currents or sonar-detected streams)
    ctx.strokeStyle = sonarHighlighted
        ? 'rgba(103, 232, 249, 0.72)'
        : cur.reversingSoon
            ? `rgba(255, 160, 86, ${(0.45 + flash * 0.4).toFixed(3)})`
            : isCounter
                ? 'rgba(245, 166, 35, 0.28)'
                : isUp
                    ? 'rgba(46, 230, 166, 0.28)'
                    : cur.isMoving
                        ? 'rgba(155, 236, 255, 0.34)'
                        : 'rgba(148, 232, 255, 0.18)';
    ctx.lineWidth = sonarHighlighted || cur.isMoving || cur.reversingSoon ? 1.8 : 1;
    ctx.setLineDash(sonarHighlighted ? [6, 5] : cur.isMoving ? [10, 6] : [8, 10]);
    ctx.strokeRect(cur.x + 1, cur.y + 1, cur.w - 2, cur.h - 2);
    ctx.setLineDash([]);
    if (cur.whirlpool) {
        drawWhirlpoolCurrent(ctx, cur, t, sonarHighlighted);
        ctx.restore();
        return;
    }
    // Batched flowing streamlines + directional chevrons (1 stroke call per zone)
    const mag = Math.hypot(cur.vx, cur.vy) || 1;
    const dx = cur.vx / mag;
    const dy = cur.vy / mag;
    const pxNorm = -dy;
    const pyNorm = dx;
    const spacingX = 84;
    const spacingY = 48;
    const speed = Math.max(45, mag * 0.62);
    ctx.strokeStyle = sonarHighlighted
        ? 'rgba(128, 248, 255, 0.85)'
        : cur.reversingSoon
            ? 'rgba(255, 206, 130, 0.62)'
            : isCounter
                ? 'rgba(255, 198, 105, 0.4)'
                : isUp
                    ? 'rgba(110, 248, 200, 0.42)'
                    : 'rgba(176, 242, 255, 0.36)';
    ctx.lineWidth = sonarHighlighted ? 2.2 : 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const spanX = cur.w + spacingX;
    const spanY = cur.h + spacingY;
    const cols = Math.ceil(cur.w / spacingX) + 1;
    const rows = Math.ceil(cur.h / spacingY) + 1;
    ctx.beginPath();
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const lx = (((c * spacingX + dx * t * speed + r * 23) % spanX) + spanX) % spanX -
                spacingX * 0.4;
            const ly = (((r * spacingY + dy * t * speed) % spanY) + spanY) % spanY -
                spacingY * 0.4;
            const x = cur.x + lx;
            const y = cur.y + ly;
            // Tail line
            ctx.moveTo(x - dx * 20, y - dy * 20);
            ctx.lineTo(x + dx * 4, y + dy * 4);
            // Chevron wings
            const tipX = x + dx * 5;
            const tipY = y + dy * 5;
            const backX = x - dx * 2;
            const backY = y - dy * 2;
            ctx.moveTo(backX + pxNorm * 4.5, backY + pyNorm * 4.5);
            ctx.lineTo(tipX, tipY);
            ctx.lineTo(backX - pxNorm * 4.5, backY - pyNorm * 4.5);
        }
    }
    ctx.stroke();
    // Subtle corner tag on moving, reversing, or sonar-revealed currents
    if (sonarHighlighted || cur.isMoving || cur.reversingSoon || cur.isReversing) {
        ctx.fillStyle = sonarHighlighted
            ? 'rgba(130, 252, 255, 0.94)'
            : cur.reversingSoon
                ? 'rgba(255, 190, 110, 0.85)'
                : isCounter
                    ? 'rgba(255, 198, 105, 0.58)'
                    : 'rgba(176, 242, 255, 0.52)';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        const badge = sonarHighlighted
            ? `SONAR · ${cur.label ?? 'CURRENT'}`
            : cur.reversingSoon
                ? 'REVERSING'
                : cur.isReversing
                    ? 'COUNTER FLOW'
                    : cur.label ?? 'SHIFTING';
        ctx.fillText(badge, cur.x + 8, cur.y + 14);
    }
    ctx.restore();
}
function drawWhirlpoolCurrent(ctx, cur, t, sonarHighlighted) {
    const cx = cur.x + cur.w * 0.5;
    const cy = cur.y + cur.h * 0.5;
    const rx = cur.w * 0.43;
    const ry = cur.h * 0.43;
    const direction = cur.swirlDirection ?? 1;
    const pulse = 0.78 + Math.sin(t * 2.4) * 0.12;
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(rx, ry));
    glow.addColorStop(0, `rgba(37, 91, 147, ${(0.2 * pulse).toFixed(3)})`);
    glow.addColorStop(0.7, `rgba(60, 137, 194, ${(0.09 * pulse).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(60, 137, 194, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cur.x, cur.y, cur.w, cur.h);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let ring = 0; ring < 3; ring++) {
        const radiusScale = 0.4 + ring * 0.25 + Math.sin(t * 1.8 + ring) * 0.035;
        ctx.strokeStyle = sonarHighlighted
            ? `rgba(132, 248, 255, ${(0.66 - ring * 0.13).toFixed(2)})`
            : `rgba(145, 211, 255, ${(0.45 - ring * 0.1).toFixed(2)})`;
        ctx.lineWidth = ring === 0 ? 1.8 : 1.2;
        ctx.setLineDash([12 - ring * 2, 8 + ring * 2]);
        ctx.beginPath();
        ctx.ellipse(
            cx,
            cy,
            rx * radiusScale,
            ry * radiusScale,
            t * direction * (0.18 + ring * 0.04),
            0,
            Math.PI * 2
        );
        ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 3; arm++) {
        ctx.strokeStyle = sonarHighlighted
            ? 'rgba(190, 255, 255, 0.74)'
            : 'rgba(173, 226, 255, 0.58)';
        ctx.beginPath();
        for (let step = 0; step <= 72; step++) {
            const progress = step / 72;
            const angle = progress * Math.PI * 4 + t * 1.25 * direction + arm * (Math.PI * 2 / 3);
            const radius = 0.08 + progress * 0.86;
            const x = cx + Math.cos(angle) * rx * radius;
            const y = cy + Math.sin(angle) * ry * radius;
            if (step === 0)
                ctx.moveTo(x, y);
            else
                ctx.lineTo(x, y);
        }
        ctx.stroke();
    }
    const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, 18);
    core.addColorStop(0, 'rgba(221, 248, 255, 0.78)');
    core.addColorStop(0.35, 'rgba(95, 190, 245, 0.46)');
    core.addColorStop(1, 'rgba(66, 152, 220, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = sonarHighlighted ? 'rgba(130, 252, 255, 0.96)' : 'rgba(192, 225, 255, 0.78)';
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${cur.label ?? 'WHIRLPOOL'} · AIR DRAIN`, cur.x + 8, cur.y + 14);
}
function drawSwitchConduit(ctx, sw, t) {
    if (sw.conduitPoints.length < 2)
        return;
    ctx.save();
    // Outer brass pipe casing
    ctx.strokeStyle = '#1B2D3A';
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    sw.conduitPoints.forEach((pt, idx) => {
        if (idx === 0)
            ctx.moveTo(pt.x, pt.y);
        else
            ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    // Inner fluid pressure line (amber dormant -> pulsing emerald active)
    ctx.strokeStyle = sw.activated ? '#2EE6A6' : 'rgba(205, 155, 75, 0.45)';
    ctx.lineWidth = sw.activated ? 4 : 3;
    ctx.stroke();
    if (sw.activated) {
        ctx.strokeStyle = 'rgba(220, 255, 240, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 14]);
        ctx.lineDashOffset = -t * 68;
        ctx.stroke();
        ctx.setLineDash([]);
    }
    ctx.restore();
}
function drawExtractionDock(ctx, dock, world, t) {
    const core = world.capsules.find((c) => c.role === 'core') ?? world.capsules[0];
    const progress = core?.dockedProgress ?? 0;
    ctx.save();
    // Soft emerald sonar glow inside bay
    const grad = ctx.createLinearGradient(dock.x, dock.y, dock.x + dock.w, dock.y);
    grad.addColorStop(0, 'rgba(46, 230, 166, 0.06)');
    grad.addColorStop(1, 'rgba(46, 230, 166, 0.26)');
    ctx.fillStyle = grad;
    ctx.fillRect(dock.x, dock.y, dock.w, dock.h);
    // Diagonal docking stripes along left entry lip
    ctx.strokeStyle = 'rgba(46, 230, 166, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -t * 24;
    ctx.strokeRect(dock.x + 2, dock.y + 2, dock.w - 4, dock.h - 4);
    ctx.setLineDash([]);
    // Center pulsing beacon target
    const cx = dock.x + dock.w * 0.52;
    const cy = dock.y + dock.h * 0.5;
    const pulse = (t * 0.9) % 1;
    ctx.strokeStyle = `rgba(46, 230, 166, ${(1 - pulse) * 0.65})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 14 + pulse * 26, 0, Math.PI * 2);
    ctx.stroke();
    // Dock label
    ctx.fillStyle = '#8CF7CF';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('EXTRACT', cx, dock.y + 20);
    ctx.fillText('DOCK', cx, dock.y + dock.h - 10);
    // Docking lock-in progress ring
    if (progress > 0.01) {
        ctx.strokeStyle = '#2EE6A6';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
        ctx.stroke();
    }
    ctx.restore();
}
function drawWall(ctx, wall) {
    // Cast-iron & slate masonry block
    ctx.fillStyle = '#243542';
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    // Subtle top bevel highlight
    ctx.fillStyle = 'rgba(170, 218, 240, 0.16)';
    ctx.fillRect(wall.x, wall.y, wall.w, Math.min(4, wall.h));
    // Deep bottom inner shadow
    ctx.fillStyle = 'rgba(4, 10, 15, 0.42)';
    ctx.fillRect(wall.x, wall.y + wall.h - 4, wall.w, 4);
    // Crisp riveted border
    ctx.strokeStyle = '#475F70';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(wall.x + 0.75, wall.y + 0.75, wall.w - 1.5, wall.h - 1.5);
    // Corner brass rivets on interior bulkheads
    if (wall.w >= 26 && wall.h >= 26) {
        ctx.fillStyle = 'rgba(204, 162, 89, 0.48)';
        const inset = 8;
        const rivets = [
            [wall.x + inset, wall.y + inset],
            [wall.x + wall.w - inset, wall.y + inset],
            [wall.x + inset, wall.y + wall.h - inset],
            [wall.x + wall.w - inset, wall.y + wall.h - inset],
        ];
        ctx.beginPath();
        for (const [rx, ry] of rivets) {
            ctx.moveTo(rx + 2.2, ry);
            ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
        }
        ctx.fill();
    }
}
function drawSwitch(ctx, sw, t) {
    ctx.save();
    const isWeight = sw.kind === 'weight_plate';
    const shift = sw.depressProgress * (isWeight ? 7 : -7);
    const isTimed = Boolean(sw.timerDuration && sw.timerDuration > 0);
    const urgent = isTimed && sw.activated && sw.timeRemaining <= 2.5;
    // Base housing
    ctx.fillStyle = '#1E2E3A';
    ctx.fillRect(sw.x - 4, sw.y, sw.w + 8, sw.h);
    // Moving brass/emerald/urgent actuator plate
    const plateColor = urgent ? '#EF476F' : sw.activated ? '#2EE6A6' : '#E5A135';
    ctx.fillStyle = plateColor;
    ctx.fillRect(sw.x + 4, sw.y + shift + (isWeight ? 2 : 4), sw.w - 8, sw.h - 6);
    // Draining countdown progress bar on timed switches
    if (isTimed && sw.activated && sw.timerDuration) {
        const ratio = Math.max(0, Math.min(1, sw.timeRemaining / sw.timerDuration));
        const barY = isWeight ? sw.y - 6 : sw.y + sw.h + 2;
        ctx.fillStyle = 'rgba(6, 17, 26, 0.85)';
        ctx.fillRect(sw.x, barY, sw.w, 4);
        ctx.fillStyle = urgent ? '#EF476F' : '#2EE6A6';
        ctx.fillRect(sw.x, barY, sw.w * ratio, 4);
    }
    else {
        const pulse = 0.7 + 0.3 * Math.sin(t * 5);
        ctx.fillStyle = sw.activated
            ? `rgba(180, 255, 225, ${pulse})`
            : 'rgba(255, 224, 150, 0.75)';
        ctx.fillRect(sw.x + 14, sw.y + shift + sw.h * 0.4, sw.w - 28, 3);
    }
    // Crisp label with live countdown readout when timed switch is ticking
    ctx.fillStyle = urgent ? '#FF8AA5' : sw.activated ? '#7EF7CC' : '#F4C97A';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    const labelY = isWeight ? sw.y - 12 : sw.y + sw.h + 18;
    const labelText = isTimed && sw.activated
        ? `OPEN · ${sw.timeRemaining.toFixed(1)}s`
        : sw.activated
            ? `${sw.label.split(' ')[0]} OPEN`
            : sw.label;
    ctx.fillText(labelText, sw.x + sw.w * 0.5, labelY);
    ctx.restore();
}
function drawGate(ctx, gate) {
    const r = getGateRect(gate);
    ctx.save();
    // Hydraulic rail groove behind gate
    ctx.fillStyle = 'rgba(7, 16, 24, 0.75)';
    ctx.fillRect(gate.x + gate.w * 0.35, gate.y, gate.w * 0.3, gate.h);
    // Heavy bronze-iron sliding gate slab
    const grad = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y);
    grad.addColorStop(0, '#5E4B2E');
    grad.addColorStop(0.5, '#9A7B46');
    grad.addColorStop(1, '#4B3C24');
    ctx.fillStyle = grad;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    // Hazard chevrons on gate body
    ctx.fillStyle = 'rgba(14, 22, 29, 0.45)';
    for (let sy = r.y + 10; sy < r.y + r.h - 14; sy += 22) {
        ctx.fillRect(r.x + 4, sy, r.w - 8, 8);
    }
    ctx.strokeStyle = gate.isOpen ? '#2EE6A6' : '#E5A135';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    ctx.restore();
}
function drawThermalVent(ctx, vent, t) {
    ctx.save();
    // Active jet column
    if (vent.phase === 'active') {
        const jetGrad = ctx.createLinearGradient(vent.x, vent.y, vent.x, vent.y - vent.jetHeight);
        jetGrad.addColorStop(0, 'rgba(255, 110, 75, 0.78)');
        jetGrad.addColorStop(0.45, 'rgba(255, 195, 120, 0.48)');
        jetGrad.addColorStop(1, 'rgba(255, 240, 210, 0.04)');
        ctx.fillStyle = jetGrad;
        const wobble = Math.sin(t * 28) * 3;
        ctx.beginPath();
        ctx.moveTo(vent.x - vent.width * 0.45, vent.y - 10);
        ctx.lineTo(vent.x - vent.width * 0.56 + wobble, vent.y - vent.jetHeight);
        ctx.lineTo(vent.x + vent.width * 0.56 + wobble, vent.y - vent.jetHeight);
        ctx.lineTo(vent.x + vent.width * 0.45, vent.y - 10);
        ctx.closePath();
        ctx.fill();
    }
    else if (vent.phase === 'telegraph') {
        // Warning telegraph zone column
        const pulse = 0.5 + 0.5 * Math.sin(t * 22);
        ctx.fillStyle = `rgba(255, 159, 67, ${(0.08 + pulse * 0.14).toFixed(3)})`;
        ctx.fillRect(vent.x - vent.width * 0.48, vent.y - vent.jetHeight, vent.width * 0.96, vent.jetHeight);
        ctx.strokeStyle = `rgba(255, 159, 67, ${(0.35 + pulse * 0.45).toFixed(3)})`;
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(vent.x - vent.width * 0.48, vent.y - vent.jetHeight, vent.width * 0.96, vent.jetHeight);
        ctx.setLineDash([]);
    }
    // Cast-iron chimney nozzle on floor
    ctx.fillStyle = '#2B3A45';
    ctx.beginPath();
    ctx.moveTo(vent.x - vent.width * 0.62, vent.y);
    ctx.lineTo(vent.x - vent.width * 0.44, vent.y - 16);
    ctx.lineTo(vent.x + vent.width * 0.44, vent.y - 16);
    ctx.lineTo(vent.x + vent.width * 0.62, vent.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle =
        vent.phase === 'active'
            ? '#EF476F'
            : vent.phase === 'telegraph'
                ? '#FF9F43'
                : '#556D7D';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
}
function drawMine(ctx, mine, t) {
    ctx.save();
    // Tether chain from seabed/deck anchor
    ctx.strokeStyle = 'rgba(72, 94, 110, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(mine.anchorX, mine.anchorY);
    ctx.lineTo(mine.x, mine.y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Proximity warning ring telegraph
    if (mine.warningPulse > 0.02) {
        ctx.strokeStyle = `rgba(239, 71, 111, ${(mine.warningPulse * 0.75).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mine.x, mine.y, mine.radius + 8 + mine.warningPulse * 14, 0, Math.PI * 2);
        ctx.stroke();
    }
    // Contact spikes
    const spikeCount = 8;
    ctx.strokeStyle = '#3B4D5B';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < spikeCount; i++) {
        const a = (i / spikeCount) * Math.PI * 2 + t * 0.25;
        ctx.beginPath();
        ctx.moveTo(mine.x + Math.cos(a) * (mine.radius - 2), mine.y + Math.sin(a) * (mine.radius - 2));
        ctx.lineTo(mine.x + Math.cos(a) * (mine.radius + 7), mine.y + Math.sin(a) * (mine.radius + 7));
        ctx.stroke();
    }
    // Cast-iron mine sphere
    const sphereGrad = ctx.createRadialGradient(mine.x - 5, mine.y - 5, 2, mine.x, mine.y, mine.radius);
    sphereGrad.addColorStop(0, '#506474');
    sphereGrad.addColorStop(0.6, '#23313D');
    sphereGrad.addColorStop(1, '#111920');
    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, mine.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#10181F';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Pulsing coral-crimson detonator eye
    const eyePulse = 0.55 + 0.45 * Math.sin(t * (4 + mine.warningPulse * 9));
    ctx.fillStyle = `rgba(239, 71, 111, ${eyePulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}
function drawBuoy(ctx, x, y, r, t) {
    ctx.save();
    const glow = 0.35 + 0.25 * Math.sin(t * 4);
    ctx.fillStyle = `rgba(255, 209, 102, ${glow.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r + 7, 0, Math.PI * 2);
    ctx.fill();
    // Brass diamond salvage buoy
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 2.2) * 0.14);
    ctx.fillStyle = '#FFD166';
    ctx.strokeStyle = '#2B1F0A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.85, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF5D6';
    ctx.beginPath();
    ctx.arc(0, -2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}
function drawLowVisibilityZone(ctx, zone, activeCap, isTitleMode, t) {
    const opacity = Math.max(0.5, Math.min(0.92, zone.opacity ?? 0.84));
    ctx.save();
    ctx.beginPath();
    ctx.rect(zone.x, zone.y, zone.w, zone.h);
    ctx.clip();
    // Deep abyssal murky water shroud
    const grad = ctx.createLinearGradient(zone.x, zone.y, zone.x, zone.y + zone.h);
    grad.addColorStop(0, `rgba(4, 14, 23, ${(opacity * 0.78).toFixed(3)})`);
    grad.addColorStop(0.28, `rgba(2, 10, 17, ${(opacity * 0.96).toFixed(3)})`);
    grad.addColorStop(1, `rgba(1, 7, 13, ${Math.min(0.95, opacity + 0.06).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
    // Slow drifting abyssal silt bands for atmospheric texture
    ctx.fillStyle = 'rgba(24, 68, 86, 0.14)';
    for (let i = 0; i < 4; i++) {
        const bandY = zone.y + ((i + 0.5) / 4) * zone.h + Math.sin(t * 0.55 + i * 1.9) * 14;
        const bandX = zone.x + ((t * (14 + i * 4) + i * 130) % (zone.w + 180)) - 140;
        ctx.beginPath();
        ctx.ellipse(bandX, bandY, 96 + i * 18, 18 + (i % 2) * 8, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    // Subtle short-range capsule headlamp clearing halo when active capsule enters/approaches zone
    if (activeCap && !isTitleMode) {
        const distX = Math.max(zone.x - activeCap.x, 0, activeCap.x - (zone.x + zone.w));
        const distY = Math.max(zone.y - activeCap.y, 0, activeCap.y - (zone.y + zone.h));
        if (Math.hypot(distX, distY) < 130) {
            const lamp = ctx.createRadialGradient(activeCap.x, activeCap.y, 14, activeCap.x, activeCap.y, 118);
            lamp.addColorStop(0, 'rgba(130, 236, 255, 0.18)');
            lamp.addColorStop(0.6, 'rgba(72, 196, 224, 0.06)');
            lamp.addColorStop(1, 'rgba(72, 196, 224, 0)');
            ctx.fillStyle = lamp;
            ctx.beginPath();
            ctx.arc(activeCap.x, activeCap.y, 118, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    // Crisp survey zone dashed perimeter
    ctx.strokeStyle = 'rgba(78, 212, 236, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([7, 7]);
    ctx.strokeRect(zone.x + 1, zone.y + 1, zone.w - 2, zone.h - 2);
    ctx.setLineDash([]);
    // Subtle corner survey brackets
    const bLen = 12;
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(zone.x + 2, zone.y + bLen);
    ctx.lineTo(zone.x + 2, zone.y + 2);
    ctx.lineTo(zone.x + bLen, zone.y + 2);
    ctx.moveTo(zone.x + zone.w - bLen, zone.y + 2);
    ctx.lineTo(zone.x + zone.w - 2, zone.y + 2);
    ctx.lineTo(zone.x + zone.w - 2, zone.y + bLen);
    ctx.moveTo(zone.x + 2, zone.y + zone.h - bLen);
    ctx.lineTo(zone.x + 2, zone.y + zone.h - 2);
    ctx.lineTo(zone.x + bLen, zone.y + zone.h - 2);
    ctx.moveTo(zone.x + zone.w - bLen, zone.y + zone.h - 2);
    ctx.lineTo(zone.x + zone.w - 2, zone.y + zone.h - 2);
    ctx.lineTo(zone.x + zone.w - 2, zone.y + zone.h - bLen);
    ctx.stroke();
    // Diegetic sonar hint stencil along top edge of zone
    if (!isTitleMode) {
        ctx.fillStyle = 'rgba(130, 232, 248, 0.56)';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        const label = `${zone.label ?? 'LOW VISIBILITY'} · SONAR [Q]`;
        ctx.fillText(label, zone.x + 12, zone.y + 16);
    }
    ctx.restore();
}
function drawSonarReticle(ctx, x, y, r, color, tag, t) {
    const pulse = 1 + Math.sin(t * 7.5) * 0.06;
    const br = r * pulse;
    const corner = Math.max(6, Math.min(11, br * 0.34));
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    // Top-left bracket
    ctx.moveTo(x - br, y - br + corner);
    ctx.lineTo(x - br, y - br);
    ctx.lineTo(x - br + corner, y - br);
    // Top-right bracket
    ctx.moveTo(x + br - corner, y - br);
    ctx.lineTo(x + br, y - br);
    ctx.lineTo(x + br, y - br + corner);
    // Bottom-left bracket
    ctx.moveTo(x - br, y + br - corner);
    ctx.lineTo(x - br, y + br);
    ctx.lineTo(x - br + corner, y + br);
    // Bottom-right bracket
    ctx.moveTo(x + br - corner, y + br);
    ctx.lineTo(x + br, y + br);
    ctx.lineTo(x + br, y + br - corner);
    ctx.stroke();
    // Subtle dashed lock ring
    ctx.strokeStyle = 'rgba(128, 248, 255, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(x, y, br + 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Contact classification tag
    ctx.fillStyle = color;
    ctx.font = '800 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(tag, x, y - br - 5);
    ctx.restore();
}
function drawSecretCache(ctx, cache, t) {
    const x = cache.x;
    const y = cache.y + Math.sin(cache.bobPhase) * 4;
    const r = cache.radius;
    const hotReveal = cache.revealTimer > 0;
    const pulse = 0.55 + 0.45 * Math.sin(t * 5.2);
    ctx.save();
    // Soft emerald-gold sonar aura
    const auraR = r + (hotReveal ? 16 : 10);
    const auraGrad = ctx.createRadialGradient(x, y, 2, x, y, auraR);
    auraGrad.addColorStop(0, `rgba(46, 230, 166, ${(0.42 + pulse * 0.22).toFixed(3)})`);
    auraGrad.addColorStop(0.55, `rgba(255, 209, 102, ${(0.22 + pulse * 0.12).toFixed(3)})`);
    auraGrad.addColorStop(1, 'rgba(46, 230, 166, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(x, y, auraR, 0, Math.PI * 2);
    ctx.fill();
    // Hexagonal deep-sea brass salvage cache pod
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 1.8 + cache.bobPhase) * 0.08);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0)
            ctx.moveTo(px, py);
        else
            ctx.lineTo(px, py);
    }
    ctx.closePath();
    const bodyGrad = ctx.createLinearGradient(-r, -r, r, r);
    bodyGrad.addColorStop(0, '#FFE08A');
    bodyGrad.addColorStop(0.5, '#D49A3A');
    bodyGrad.addColorStop(1, '#7F5415');
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = '#142029';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Emerald-cyan core beacon inside the cache
    ctx.fillStyle = '#2EE6A6';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ECFFF8';
    ctx.beginPath();
    ctx.arc(-1.8, -1.8, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Corner sonar lock reticle + label
    const tag = cache.airBonus ? `CACHE +${cache.airBonus} AIR` : 'SECRET CACHE';
    drawSonarReticle(ctx, x, y, r + (hotReveal ? 11 : 8), hotReveal ? '#2EE6A6' : '#FFD166', tag, t);
    ctx.restore();
}
function drawEncryptedBeacon(ctx, beacon, t) {
    const x = beacon.x;
    const y = beacon.y + Math.sin(beacon.bobPhase) * 4;
    const r = beacon.radius;
    const isLow = beacon.frequency === 'low';
    const primary = isLow ? '#F59E0B' : '#C084FC';
    const bright = isLow ? '#FDE68A' : '#67E8F9';
    const bandCode = isLow ? '0.6kHz LO' : '4.2kHz HI';
    ctx.save();
    if (!beacon.decrypted) {
        // Scrambled static hint silhouette (shows required frequency to unlock)
        const fade = Math.min(1, beacon.hintTimer / 1.4);
        const flicker = 0.68 + 0.32 * Math.sin(t * 22 + beacon.x * 0.1);
        ctx.globalAlpha = fade * flicker;
        // Interference static halo
        const staticGrad = ctx.createRadialGradient(x, y, 2, x, y, r + 18);
        staticGrad.addColorStop(0, isLow ? 'rgba(245, 158, 11, 0.36)' : 'rgba(192, 132, 252, 0.38)');
        staticGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = staticGrad;
        ctx.beginPath();
        ctx.arc(x, y, r + 18, 0, Math.PI * 2);
        ctx.fill();
        // Dashed encrypted diamond ghost
        ctx.save();
        ctx.translate(x, y);
        ctx.strokeStyle = bright;
        ctx.fillStyle = isLow ? 'rgba(56, 34, 8, 0.72)' : 'rgba(42, 20, 62, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(0, -r - 2);
        ctx.lineTo(r + 2, 0);
        ctx.lineTo(0, r + 2);
        ctx.lineTo(-r - 2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        // Minimal lock glyph inside the diamond
        ctx.strokeStyle = bright;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, -2.5, 4, Math.PI, 0);
        ctx.stroke();
        ctx.fillStyle = primary;
        ctx.fillRect(-5, -2.5, 10, 7.5);
        // Subtle glitch scanline ticks
        const jitter = Math.sin(t * 37) * 3;
        ctx.strokeStyle = bright;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-r - 7 + jitter, -4);
        ctx.lineTo(-r - 2 + jitter, -4);
        ctx.moveTo(r + 2 - jitter, 4);
        ctx.lineTo(r + 7 - jitter, 4);
        ctx.stroke();
        ctx.restore();
        drawSonarReticle(ctx, x, y, r + 11, primary, `LOCKED · ${bandCode}`, t);
        ctx.restore();
        return;
    }
    // Decrypted cryptographic salvage beacon crystal (collectible!)
    const pulse = 0.55 + 0.45 * Math.sin(t * 6.0);
    const auraR = r + 19;
    const auraGrad = ctx.createRadialGradient(x, y, 2, x, y, auraR);
    auraGrad.addColorStop(0, isLow
        ? `rgba(253, 230, 138, ${(0.52 + pulse * 0.24).toFixed(3)})`
        : `rgba(103, 232, 249, ${(0.52 + pulse * 0.24).toFixed(3)})`);
    auraGrad.addColorStop(0.55, isLow
        ? `rgba(245, 158, 11, ${(0.28 + pulse * 0.14).toFixed(3)})`
        : `rgba(192, 132, 252, ${(0.28 + pulse * 0.14).toFixed(3)})`);
    auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(x, y, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 2.2 + beacon.bobPhase) * 0.1);
    // Outer faceted octahedron crystal
    ctx.beginPath();
    ctx.moveTo(0, -r - 3);
    ctx.lineTo(r + 1, 0);
    ctx.lineTo(0, r + 3);
    ctx.lineTo(-r - 1, 0);
    ctx.closePath();
    const crystalGrad = ctx.createLinearGradient(-r, -r, r, r);
    if (isLow) {
        crystalGrad.addColorStop(0, '#FEF3C7');
        crystalGrad.addColorStop(0.5, '#F59E0B');
        crystalGrad.addColorStop(1, '#92400E');
    }
    else {
        crystalGrad.addColorStop(0, '#E0F2FE');
        crystalGrad.addColorStop(0.5, '#C084FC');
        crystalGrad.addColorStop(1, '#581C87');
    }
    ctx.fillStyle = crystalGrad;
    ctx.fill();
    ctx.strokeStyle = '#0D1720';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Inner luminous core diamond
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.48);
    ctx.lineTo(r * 0.44, 0);
    ctx.lineTo(0, r * 0.48);
    ctx.lineTo(-r * 0.44, 0);
    ctx.closePath();
    ctx.fillStyle = bright;
    ctx.fill();
    // Specular glint
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-2, -3, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawSonarReticle(ctx, x, y, r + 12, bright, `DECRYPTED · +${beacon.creditBonus} CR`, t);
    ctx.restore();
}
function drawSonarAimGuide(ctx, cap, frequency, aimAngle, t) {
    const spec = getSonarBandSpec(frequency);
    if (spec.halfArc >= Math.PI - 0.01)
        return;
    const isLow = frequency === 'low';
    const reach = 128;
    const startA = aimAngle - spec.halfArc;
    const endA = aimAngle + spec.halfArc;
    const pulse = 0.72 + 0.28 * Math.sin(t * 5.4);
    ctx.save();
    ctx.translate(cap.x, cap.y);
    // Subtle translucent aiming wedge fan
    const coneGrad = ctx.createRadialGradient(0, 0, cap.radius + 8, 0, 0, reach);
    if (isLow) {
        coneGrad.addColorStop(0, `rgba(245, 158, 11, ${(0.22 * pulse).toFixed(3)})`);
        coneGrad.addColorStop(0.75, `rgba(253, 230, 138, ${(0.1 * pulse).toFixed(3)})`);
        coneGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    }
    else {
        coneGrad.addColorStop(0, `rgba(192, 132, 252, ${(0.24 * pulse).toFixed(3)})`);
        coneGrad.addColorStop(0.75, `rgba(103, 232, 249, ${(0.1 * pulse).toFixed(3)})`);
        coneGrad.addColorStop(1, 'rgba(192, 132, 252, 0)');
    }
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, reach, startA, endA);
    ctx.closePath();
    ctx.fill();
    // Crisp radial cone boundaries
    ctx.strokeStyle = isLow ? 'rgba(253, 230, 138, 0.48)' : 'rgba(192, 132, 252, 0.52)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(Math.cos(startA) * (cap.radius + 10), Math.sin(startA) * (cap.radius + 10));
    ctx.lineTo(Math.cos(startA) * reach, Math.sin(startA) * reach);
    ctx.moveTo(Math.cos(endA) * (cap.radius + 10), Math.sin(endA) * (cap.radius + 10));
    ctx.lineTo(Math.cos(endA) * reach, Math.sin(endA) * reach);
    ctx.stroke();
    ctx.setLineDash([]);
    // Outer aim arc
    ctx.strokeStyle = isLow ? 'rgba(253, 230, 138, 0.65)' : 'rgba(103, 232, 249, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, reach, startA, endA);
    ctx.stroke();
    // Center aim bearing pointer + tiny frequency tag
    const tipX = Math.cos(aimAngle) * (reach + 10);
    const tipY = Math.sin(aimAngle) * (reach + 10);
    ctx.strokeStyle = isLow ? '#FDE68A' : '#67E8F9';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(aimAngle) * (cap.radius + 14), Math.sin(aimAngle) * (cap.radius + 14));
    ctx.lineTo(Math.cos(aimAngle) * (reach + 4), Math.sin(aimAngle) * (reach + 4));
    ctx.stroke();
    ctx.fillStyle = isLow ? '#FDE68A' : '#E9D5FF';
    ctx.font = '800 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isLow ? '0.6k LO' : '4.2k HI', tipX, tipY);
    ctx.restore();
}
function traceHarmonicSonarArc(ctx, x, y, baseRadius, startA, endA, frequency, phase, isFullCircle, radialOffset = 0, ringIndex = 0) {
    const span = Math.max(0.05, endA - startA);
    const steps = isFullCircle ? 108 : Math.max(32, Math.round(span * 52));
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
        const theta = startA + (span * i) / steps;
        const r = Math.max(1, sampleHarmonicRippleRadius(baseRadius, theta, frequency, phase, ringIndex) + radialOffset);
        const px = x + Math.cos(theta) * r;
        const py = y + Math.sin(theta) * r;
        if (i === 0) {
            ctx.moveTo(px, py);
        }
        else {
            ctx.lineTo(px, py);
        }
    }
    if (isFullCircle) {
        ctx.closePath();
    }
}
function drawSonarWave(ctx, sonar, t) {
    const { x, y, radius, alpha, frequency, angle, halfArc, sweepPhase } = sonar;
    if (radius <= 1 || alpha <= 0.01)
        return;
    const isOmni = halfArc >= Math.PI - 0.01 || frequency === 'wide';
    ctx.save();
    if (isOmni) {
        // Full 360° Wide Omni Radial Scanning Ripple (emerald-cyan + holographic chromatic shimmer)
        const innerR = Math.max(0, radius - 96);
        const washGrad = ctx.createRadialGradient(x, y, innerR, x, y, radius);
        washGrad.addColorStop(0, 'rgba(46, 230, 166, 0)');
        washGrad.addColorStop(0.58, `rgba(46, 230, 166, ${(0.1 * alpha).toFixed(3)})`);
        washGrad.addColorStop(0.88, `rgba(56, 189, 248, ${(0.22 * alpha).toFixed(3)})`);
        washGrad.addColorStop(0.97, `rgba(165, 252, 255, ${(0.3 * alpha).toFixed(3)})`);
        washGrad.addColorStop(1, 'rgba(180, 252, 255, 0)');
        ctx.fillStyle = washGrad;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        // Etched polar radial scanning grid (concentric range rings + 8 azimuth spokes inside swept disk)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const rangeSteps = [120, 240, 360, 480, 600];
        ctx.strokeStyle = `rgba(103, 232, 249, ${(0.18 * alpha).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 7]);
        for (const stepR of rangeSteps) {
            if (stepR >= radius - 16)
                break;
            ctx.beginPath();
            ctx.arc(x, y, stepR, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.setLineDash([]);
        if (radius > 44) {
            ctx.strokeStyle = `rgba(46, 230, 166, ${(0.13 * alpha).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let k = 0; k < 8; k++) {
                const spokeA = (k / 8) * Math.PI * 2;
                ctx.moveTo(x + Math.cos(spokeA) * 20, y + Math.sin(spokeA) * 20);
                ctx.lineTo(x + Math.cos(spokeA) * (radius - 6), y + Math.sin(spokeA) * (radius - 6));
            }
            ctx.stroke();
        }
        // 360° Rotating Holographic Radial Scanner Sweep Arm + Phosphor Persistence Wedge
        const scanArmAngle = angle + sweepPhase * Math.PI * 2.6;
        const trailArc = 0.56;
        const armGrad = ctx.createRadialGradient(x, y, 14, x, y, radius);
        armGrad.addColorStop(0, `rgba(46, 230, 166, ${(0.05 * alpha).toFixed(3)})`);
        armGrad.addColorStop(0.65, `rgba(56, 189, 248, ${(0.18 * alpha).toFixed(3)})`);
        armGrad.addColorStop(1, `rgba(186, 254, 255, ${(0.32 * alpha).toFixed(3)})`);
        ctx.fillStyle = armGrad;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, radius, scanArmAngle - trailArc, scanArmAngle);
        ctx.closePath();
        ctx.fill();
        const beamGrad = ctx.createLinearGradient(x, y, x + Math.cos(scanArmAngle) * radius, y + Math.sin(scanArmAngle) * radius);
        beamGrad.addColorStop(0, 'rgba(165, 252, 255, 0.12)');
        beamGrad.addColorStop(0.7, `rgba(103, 232, 249, ${(0.76 * alpha).toFixed(3)})`);
        beamGrad.addColorStop(1, `rgba(255, 255, 255, ${(0.98 * alpha).toFixed(3)})`);
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(scanArmAngle) * radius, y + Math.sin(scanArmAngle) * radius);
        ctx.stroke();
        // Holographic Chromatic Ghost Harmonic Ripple (trailing electric violet-cyan interference crest)
        ctx.strokeStyle = `rgba(192, 132, 252, ${(0.34 * alpha).toFixed(3)})`;
        ctx.lineWidth = 2.2;
        traceHarmonicSonarArc(ctx, x, y, radius, 0, Math.PI * 2, frequency, t + 0.25, true, -5.5);
        ctx.stroke();
        // Primary Harmonic Radial Scanning Ripple Wavefront (glowing outer bloom + crisp modulated core)
        ctx.strokeStyle = `rgba(46, 230, 166, ${(0.38 * alpha).toFixed(3)})`;
        ctx.lineWidth = 8.5;
        traceHarmonicSonarArc(ctx, x, y, radius, 0, Math.PI * 2, frequency, t, true, 0);
        ctx.stroke();
        ctx.strokeStyle = `rgba(186, 254, 255, ${(0.96 * alpha).toFixed(3)})`;
        ctx.lineWidth = 2.8;
        traceHarmonicSonarArc(ctx, x, y, radius, 0, Math.PI * 2, frequency, t, true, 0);
        ctx.stroke();
        ctx.restore();
        if (radius > 28) {
            ctx.strokeStyle = `rgba(46, 230, 166, ${(0.48 * alpha).toFixed(3)})`;
            ctx.lineWidth = 1.4;
            ctx.setLineDash([10, 12]);
            ctx.lineDashOffset = -t * 36;
            ctx.beginPath();
            ctx.arc(x, y, radius * 0.86, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        ctx.strokeStyle = `rgba(210, 254, 255, ${(0.6 * alpha).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2 + t * 0.25;
            const cos = Math.cos(a);
            const sin = Math.sin(a);
            const isMajor = i % 4 === 0;
            ctx.moveTo(x + cos * (radius - (isMajor ? 9 : 5)), y + sin * (radius - (isMajor ? 9 : 5)));
            ctx.lineTo(x + cos * (radius + (isMajor ? 6 : 3)), y + sin * (radius + (isMajor ? 6 : 3)));
        }
        ctx.stroke();
        ctx.restore();
        return;
    }
    // Directional Sweeping Wave Sector ('low' = amber-gold, 'high' = electric violet-cyan)
    const isLow = frequency === 'low';
    const startA = angle - halfArc;
    const endA = angle + halfArc;
    const innerR = Math.max(0, radius - 118);
    // 1. Sector acoustic scan wash
    const washGrad = ctx.createRadialGradient(x, y, innerR, x, y, radius);
    if (isLow) {
        washGrad.addColorStop(0, 'rgba(245, 158, 11, 0)');
        washGrad.addColorStop(0.55, `rgba(245, 158, 11, ${(0.16 * alpha).toFixed(3)})`);
        washGrad.addColorStop(0.92, `rgba(253, 230, 138, ${(0.34 * alpha).toFixed(3)})`);
        washGrad.addColorStop(1, 'rgba(255, 251, 235, 0)');
    }
    else {
        washGrad.addColorStop(0, 'rgba(192, 132, 252, 0)');
        washGrad.addColorStop(0.55, `rgba(192, 132, 252, ${(0.17 * alpha).toFixed(3)})`);
        washGrad.addColorStop(0.92, `rgba(103, 232, 249, ${(0.34 * alpha).toFixed(3)})`);
        washGrad.addColorStop(1, 'rgba(224, 251, 255, 0)');
    }
    ctx.fillStyle = washGrad;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, radius, startA, endA);
    ctx.closePath();
    ctx.fill();
    // 2. Radial sector edge beams
    ctx.strokeStyle = isLow
        ? `rgba(253, 230, 138, ${(0.56 * alpha).toFixed(3)})`
        : `rgba(192, 132, 252, ${(0.62 * alpha).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(startA) * radius, y + Math.sin(startA) * radius);
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(endA) * radius, y + Math.sin(endA) * radius);
    ctx.stroke();
    // 3. Harmonic-modulated leading wavefront + chromatic holographic ghost crest
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = isLow
        ? `rgba(103, 232, 249, ${(0.34 * alpha).toFixed(3)})`
        : `rgba(244, 114, 182, ${(0.34 * alpha).toFixed(3)})`;
    ctx.lineWidth = 2.4;
    traceHarmonicSonarArc(ctx, x, y, radius, startA, endA, frequency, t + 0.2, false, -5);
    ctx.stroke();
    ctx.strokeStyle = isLow
        ? `rgba(245, 158, 11, ${(0.44 * alpha).toFixed(3)})`
        : `rgba(192, 132, 252, ${(0.46 * alpha).toFixed(3)})`;
    ctx.lineWidth = 9;
    traceHarmonicSonarArc(ctx, x, y, radius, startA, endA, frequency, t, false, 0);
    ctx.stroke();
    ctx.strokeStyle = isLow
        ? `rgba(254, 243, 199, ${(0.98 * alpha).toFixed(3)})`
        : `rgba(165, 243, 252, ${(0.98 * alpha).toFixed(3)})`;
    ctx.lineWidth = 3.1;
    traceHarmonicSonarArc(ctx, x, y, radius, startA, endA, frequency, t, false, 0);
    ctx.stroke();
    ctx.restore();
    // 4. Inner dashed harmonic echo arc
    if (radius > 34) {
        ctx.strokeStyle = isLow
            ? `rgba(251, 191, 36, ${(0.54 * alpha).toFixed(3)})`
            : `rgba(103, 232, 249, ${(0.56 * alpha).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([9, 10]);
        ctx.lineDashOffset = -t * 48;
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.84, startA, endA);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    // 4b. Faint etched tactical radar range arcs inside the active directional sweep
    const rangeSteps = [130, 260, 390, 520];
    ctx.strokeStyle = isLow
        ? `rgba(253, 230, 138, ${(0.18 * alpha).toFixed(3)})`
        : `rgba(165, 243, 252, ${(0.2 * alpha).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    for (const stepR of rangeSteps) {
        if (stepR >= radius - 18)
            break;
        ctx.beginPath();
        ctx.arc(x, y, stepR, startA, endA);
        ctx.stroke();
    }
    ctx.setLineDash([]);
    // 5. Animated oscillating internal sweeper scanline ray + phosphor persistence afterglow wedge
    const sweepOsc = Math.sin(sweepPhase * Math.PI * 2.4);
    const sweepDir = Math.cos(sweepPhase * Math.PI * 2.4) >= 0 ? 1 : -1;
    const sweepAngle = angle + sweepOsc * halfArc * 0.92;
    const trailSpan = Math.min(halfArc * 0.65, 0.28);
    const trailEdge = Math.max(startA, Math.min(endA, sweepAngle - sweepDir * trailSpan));
    const wedgeStart = Math.min(sweepAngle, trailEdge);
    const wedgeEnd = Math.max(sweepAngle, trailEdge);
    if (wedgeEnd - wedgeStart > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const phosphorGrad = ctx.createRadialGradient(x, y, 16, x, y, radius);
        if (isLow) {
            phosphorGrad.addColorStop(0, `rgba(253, 230, 138, ${(0.06 * alpha).toFixed(3)})`);
            phosphorGrad.addColorStop(0.65, `rgba(245, 158, 11, ${(0.2 * alpha).toFixed(3)})`);
            phosphorGrad.addColorStop(1, `rgba(255, 251, 235, ${(0.28 * alpha).toFixed(3)})`);
        }
        else {
            phosphorGrad.addColorStop(0, `rgba(192, 132, 252, ${(0.06 * alpha).toFixed(3)})`);
            phosphorGrad.addColorStop(0.65, `rgba(103, 232, 249, ${(0.2 * alpha).toFixed(3)})`);
            phosphorGrad.addColorStop(1, `rgba(243, 232, 255, ${(0.28 * alpha).toFixed(3)})`);
        }
        ctx.fillStyle = phosphorGrad;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, radius, wedgeStart, wedgeEnd);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }
    const sweepGrad = ctx.createLinearGradient(x, y, x + Math.cos(sweepAngle) * radius, y + Math.sin(sweepAngle) * radius);
    sweepGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    sweepGrad.addColorStop(0.72, isLow
        ? `rgba(253, 230, 138, ${(0.82 * alpha).toFixed(3)})`
        : `rgba(103, 232, 249, ${(0.84 * alpha).toFixed(3)})`);
    sweepGrad.addColorStop(1, `rgba(255, 255, 255, ${(0.98 * alpha).toFixed(3)})`);
    ctx.strokeStyle = sweepGrad;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(sweepAngle) * radius, y + Math.sin(sweepAngle) * radius);
    ctx.stroke();
    // 6. Frequency telemetry badge riding the leading arc center once clear of the pod
    if (radius > 95) {
        const labelR = radius + 16;
        const lx = x + Math.cos(angle) * labelR;
        const ly = y + Math.sin(angle) * labelR;
        ctx.fillStyle = isLow
            ? `rgba(253, 230, 138, ${(0.92 * alpha).toFixed(3)})`
            : `rgba(224, 242, 254, ${(0.92 * alpha).toFixed(3)})`;
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isLow ? '0.6 kHz · LOW BEAM' : '4.2 kHz · HIGH BEAM', lx, ly);
    }
    ctx.restore();
}
function getRadarToneRgb(tone) {
    switch (tone) {
        case 'low':
            return { outer: '245, 158, 11', mid: '253, 230, 138', core: '255, 251, 235', holoAlt: '103, 232, 249' };
        case 'high':
            return { outer: '192, 132, 252', mid: '103, 232, 249', core: '243, 232, 255', holoAlt: '244, 114, 182' };
        case 'hazard':
            return { outer: '255, 92, 138', mid: '255, 163, 189', core: '255, 240, 245', holoAlt: '103, 232, 249' };
        case 'cache':
            return { outer: '46, 230, 166', mid: '255, 209, 102', core: '255, 250, 230', holoAlt: '103, 232, 249' };
        case 'current':
            return { outer: '56, 189, 248', mid: '103, 232, 249', core: '224, 248, 255', holoAlt: '192, 132, 252' };
        case 'beacon':
            return { outer: '251, 191, 36', mid: '165, 243, 252', core: '255, 255, 255', holoAlt: '192, 132, 252' };
        case 'hint':
            return { outer: '251, 191, 36', mid: '253, 224, 71', core: '254, 249, 195', holoAlt: '244, 114, 182' };
        case 'structure':
            return { outer: '56, 189, 248', mid: '125, 211, 252', core: '224, 248, 255', holoAlt: '46, 230, 166' };
        case 'wide':
        default:
            return { outer: '46, 230, 166', mid: '103, 232, 249', core: '224, 254, 255', holoAlt: '192, 132, 252' };
    }
}
function drawSonarRadarRipples(ctx, ripples, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < ripples.length; i++) {
        const r = ripples[i];
        if (r.delay > 0 || r.alpha <= 0.015 || r.radius <= 1)
            continue;
        const rgb = getRadarToneRgb(r.tone);
        const a = r.alpha;
        const glow = r.glowStrength;
        if (r.kind === 'origin_flash') {
            // Luminous transducer bloom + crisp inner shock ring + 4 cardinal flare ticks
            const flashGrad = ctx.createRadialGradient(r.x, r.y, 2, r.x, r.y, r.radius);
            flashGrad.addColorStop(0, `rgba(${rgb.core}, ${(0.65 * a).toFixed(3)})`);
            flashGrad.addColorStop(0.45, `rgba(${rgb.mid}, ${(0.32 * a).toFixed(3)})`);
            flashGrad.addColorStop(1, `rgba(${rgb.outer}, 0)`);
            ctx.fillStyle = flashGrad;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = `rgba(${rgb.core}, ${(0.88 * a).toFixed(3)})`;
            ctx.lineWidth = r.lineWidth;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius * 0.72, 0, Math.PI * 2);
            ctx.stroke();
            // 4 crisp flare spikes radiating from emitter
            const spikeInner = Math.max(8, r.radius * 0.35);
            const spikeOuter = r.radius * 1.08;
            ctx.strokeStyle = `rgba(${rgb.mid}, ${(0.72 * a).toFixed(3)})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            for (let k = 0; k < 4; k++) {
                const ang = r.angle + (k * Math.PI) / 2;
                ctx.moveTo(r.x + Math.cos(ang) * spikeInner, r.y + Math.sin(ang) * spikeInner);
                ctx.lineTo(r.x + Math.cos(ang) * spikeOuter, r.y + Math.sin(ang) * spikeOuter);
            }
            ctx.stroke();
            continue;
        }
        if (r.kind === 'radar_ring') {
            // Full-360° dynamic expanding radar ring with luminous ripple ribbon + compass graduations
            const bandInner = Math.max(0, r.radius - 34);
            const rippleWash = ctx.createRadialGradient(r.x, r.y, bandInner, r.x, r.y, r.radius + 4);
            rippleWash.addColorStop(0, `rgba(${rgb.outer}, 0)`);
            rippleWash.addColorStop(0.72, `rgba(${rgb.outer}, ${(0.1 * a * glow).toFixed(3)})`);
            rippleWash.addColorStop(0.95, `rgba(${rgb.mid}, ${(0.22 * a * glow).toFixed(3)})`);
            rippleWash.addColorStop(1, `rgba(${rgb.core}, 0)`);
            ctx.fillStyle = rippleWash;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius + 4, 0, Math.PI * 2);
            ctx.fill();
            // Multi-pass additive luminous glow halo -> mid aura -> bright core with harmonic radial ripple distortion
            const ringFreq = r.tone === 'low' || r.tone === 'high' ? r.tone : 'wide';
            if (r.ringIndex >= 1) {
                ctx.setLineDash([14, 10]);
                ctx.lineDashOffset = -t * (38 + r.ringIndex * 14);
            }
            ctx.strokeStyle = `rgba(${rgb.outer}, ${(0.24 * a * glow).toFixed(3)})`;
            ctx.lineWidth = r.lineWidth * 4.4;
            traceHarmonicSonarArc(ctx, r.x, r.y, r.radius, 0, Math.PI * 2, ringFreq, t, true, 0, r.ringIndex);
            ctx.stroke();
            ctx.strokeStyle = `rgba(${rgb.mid}, ${(0.52 * a * glow).toFixed(3)})`;
            ctx.lineWidth = r.lineWidth * 2.0;
            traceHarmonicSonarArc(ctx, r.x, r.y, r.radius, 0, Math.PI * 2, ringFreq, t, true, 0, r.ringIndex);
            ctx.stroke();
            ctx.strokeStyle = `rgba(${rgb.core}, ${(0.92 * a).toFixed(3)})`;
            ctx.lineWidth = r.lineWidth;
            traceHarmonicSonarArc(ctx, r.x, r.y, r.radius, 0, Math.PI * 2, ringFreq, t, true, 0, r.ringIndex);
            ctx.stroke();
            // Subtle holographic chromatic ghost echo trailing just inside the ring
            if (r.radius > 20) {
                ctx.strokeStyle = `rgba(${rgb.holoAlt}, ${(0.34 * a * glow).toFixed(3)})`;
                ctx.lineWidth = Math.max(1, r.lineWidth * 0.76);
                traceHarmonicSonarArc(ctx, r.x, r.y, r.radius, 0, Math.PI * 2, ringFreq, t + 0.22, true, -3.6, r.ringIndex + 1);
                ctx.stroke();
            }
            if (r.ringIndex >= 1) {
                ctx.setLineDash([]);
            }
            // Rotating radar compass graduation ticks along the lead ring
            if (r.ringIndex === 0 && r.radius > 36) {
                const spin = t * 0.45;
                ctx.strokeStyle = `rgba(${rgb.mid}, ${(0.58 * a).toFixed(3)})`;
                ctx.lineWidth = 1.3;
                ctx.beginPath();
                for (let k = 0; k < 24; k++) {
                    const tickA = spin + (k / 24) * Math.PI * 2;
                    const isMajor = k % 6 === 0;
                    const inR = r.radius - (isMajor ? 9 : 4.5);
                    const outR = r.radius + (isMajor ? 5 : 2.5);
                    ctx.moveTo(r.x + Math.cos(tickA) * inR, r.y + Math.sin(tickA) * inR);
                    ctx.lineTo(r.x + Math.cos(tickA) * outR, r.y + Math.sin(tickA) * outR);
                }
                ctx.stroke();
            }
            continue;
        }
        if (r.kind === 'directional_ripple') {
            // Staggered glowing ripple wave crests riding downrange inside the directional sonar cone
            const startA = r.angle - r.halfArc;
            const endA = r.angle + r.halfArc;
            const bandInner = Math.max(0, r.radius - (32 - r.ringIndex * 5));
            // Luminous curved ripple band fill inside sector
            const bandGrad = ctx.createRadialGradient(r.x, r.y, bandInner, r.x, r.y, r.radius + 5);
            bandGrad.addColorStop(0, `rgba(${rgb.outer}, 0)`);
            bandGrad.addColorStop(0.62, `rgba(${rgb.outer}, ${(0.16 * a * glow).toFixed(3)})`);
            bandGrad.addColorStop(0.92, `rgba(${rgb.mid}, ${(0.32 * a * glow).toFixed(3)})`);
            bandGrad.addColorStop(1, `rgba(${rgb.core}, 0)`);
            ctx.fillStyle = bandGrad;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius + 5, startA, endA);
            ctx.arc(r.x, r.y, bandInner, endA, startA, true);
            ctx.closePath();
            ctx.fill();
            // 3-pass additive glowing ripple crest arc with harmonic radial distortion
            const sectorFreq = r.tone === 'low' || r.tone === 'high' ? r.tone : 'wide';
            ctx.lineCap = 'round';
            ctx.strokeStyle = `rgba(${rgb.outer}, ${(0.3 * a * glow).toFixed(3)})`;
            ctx.lineWidth = r.lineWidth * 4.8;
            traceHarmonicSonarArc(ctx, r.x, r.y, r.radius, startA, endA, sectorFreq, t, false, 0, r.ringIndex);
            ctx.stroke();
            ctx.strokeStyle = `rgba(${rgb.holoAlt}, ${(0.34 * a * glow).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.2, r.lineWidth * 0.9);
            traceHarmonicSonarArc(ctx, r.x, r.y, r.radius, startA, endA, sectorFreq, t + 0.18, false, -3.5, r.ringIndex + 1);
            ctx.stroke();
            ctx.strokeStyle = `rgba(${rgb.mid}, ${(0.62 * a * glow).toFixed(3)})`;
            ctx.lineWidth = r.lineWidth * 2.1;
            traceHarmonicSonarArc(ctx, r.x, r.y, r.radius, startA, endA, sectorFreq, t, false, 0, r.ringIndex);
            ctx.stroke();
            ctx.strokeStyle = `rgba(${rgb.core}, ${(0.96 * a).toFixed(3)})`;
            ctx.lineWidth = r.lineWidth;
            traceHarmonicSonarArc(ctx, r.x, r.y, r.radius, startA, endA, sectorFreq, t, false, 0, r.ringIndex);
            ctx.stroke();
            // Glowing corner energy nodes where the ripple crest kisses the cone edge beams
            if (r.ringIndex <= 1) {
                const nodeR = r.ringIndex === 0 ? 7.5 : 5.2;
                const corners = [startA, endA];
                for (const cornerA of corners) {
                    const cx = r.x + Math.cos(cornerA) * r.radius;
                    const cy = r.y + Math.sin(cornerA) * r.radius;
                    const nodeGrad = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, nodeR);
                    nodeGrad.addColorStop(0, `rgba(${rgb.core}, ${(0.95 * a).toFixed(3)})`);
                    nodeGrad.addColorStop(0.5, `rgba(${rgb.mid}, ${(0.55 * a).toFixed(3)})`);
                    nodeGrad.addColorStop(1, `rgba(${rgb.outer}, 0)`);
                    ctx.fillStyle = nodeGrad;
                    ctx.beginPath();
                    ctx.arc(cx, cy, nodeR, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            // Bearing center reticle tick along the crest apex
            if (r.ringIndex <= 1 && r.radius > 30) {
                const cos = Math.cos(r.angle);
                const sin = Math.sin(r.angle);
                ctx.strokeStyle = `rgba(${rgb.core}, ${(0.82 * a).toFixed(3)})`;
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(r.x + cos * (r.radius - 7), r.y + sin * (r.radius - 7));
                ctx.lineTo(r.x + cos * (r.radius + 7), r.y + sin * (r.radius + 7));
                ctx.stroke();
            }
            continue;
        }
        if (r.kind === 'contact_echo') {
            // Glowing acoustic bounce-back ripple blooming from a discovered contact
            ctx.strokeStyle = `rgba(${rgb.outer}, ${(0.3 * a * glow).toFixed(3)})`;
            ctx.lineWidth = r.lineWidth * 3.8;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = `rgba(${rgb.mid}, ${(0.62 * a * glow).toFixed(3)})`;
            ctx.lineWidth = r.lineWidth * 1.8;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = `rgba(${rgb.core}, ${(0.95 * a).toFixed(3)})`;
            ctx.lineWidth = r.lineWidth;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.stroke();
            // 4 diagonal acoustic ping ticks on primary echo ring + nested harmonic ghost ring
            if (r.ringIndex === 0) {
                ctx.strokeStyle = `rgba(${rgb.holoAlt}, ${(0.42 * a).toFixed(3)})`;
                ctx.lineWidth = 1.25;
                ctx.beginPath();
                ctx.arc(r.x, r.y, Math.max(2, r.radius * 0.74), 0, Math.PI * 2);
                ctx.stroke();
                ctx.strokeStyle = `rgba(${rgb.core}, ${(0.75 * a).toFixed(3)})`;
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                for (let k = 0; k < 4; k++) {
                    const da = Math.PI * 0.25 + (k * Math.PI) / 2;
                    ctx.moveTo(r.x + Math.cos(da) * (r.radius - 4), r.y + Math.sin(da) * (r.radius - 4));
                    ctx.lineTo(r.x + Math.cos(da) * (r.radius + 5), r.y + Math.sin(da) * (r.radius + 5));
                }
                ctx.stroke();
            }
            continue;
        }
        if (r.kind === 'hazard_flash') {
            // High-contrast sonar echo flash animation on detected marine hazards
            if (r.ringIndex === 0) {
                const flashGrad = ctx.createRadialGradient(r.x, r.y, 1, r.x, r.y, r.radius);
                flashGrad.addColorStop(0, `rgba(255, 250, 252, ${(0.92 * a).toFixed(3)})`);
                flashGrad.addColorStop(0.28, `rgba(${rgb.mid}, ${(0.72 * a * glow).toFixed(3)})`);
                flashGrad.addColorStop(0.62, `rgba(${rgb.outer}, ${(0.36 * a * glow).toFixed(3)})`);
                flashGrad.addColorStop(1, `rgba(${rgb.outer}, 0)`);
                ctx.fillStyle = flashGrad;
                ctx.beginPath();
                ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
                ctx.fill();
                // Crisp inner strobe ring + rotating diamond lock-flash frame
                ctx.strokeStyle = `rgba(255, 250, 252, ${(0.95 * a).toFixed(3)})`;
                ctx.lineWidth = r.lineWidth * 0.9;
                ctx.beginPath();
                ctx.arc(r.x, r.y, r.radius * 0.68, 0, Math.PI * 2);
                ctx.stroke();
                const rot = r.age * 3.4;
                const dRad = r.radius * 0.88;
                ctx.strokeStyle = `rgba(${rgb.mid}, ${(0.85 * a).toFixed(3)})`;
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                for (let k = 0; k < 4; k++) {
                    const va = rot + (k * Math.PI) / 2;
                    const vx = r.x + Math.cos(va) * dRad;
                    const vy = r.y + Math.sin(va) * dRad;
                    if (k === 0)
                        ctx.moveTo(vx, vy);
                    else
                        ctx.lineTo(vx, vy);
                }
                ctx.closePath();
                ctx.stroke();
                // 8 radiating warning flash rays
                ctx.strokeStyle = `rgba(${rgb.core}, ${(0.88 * a).toFixed(3)})`;
                ctx.lineWidth = 1.7;
                ctx.beginPath();
                for (let k = 0; k < 8; k++) {
                    const fa = rot * 0.5 + (k * Math.PI) / 4;
                    const innerF = r.radius * 0.34;
                    const outerF = r.radius * (k % 2 === 0 ? 1.18 : 0.88);
                    ctx.moveTo(r.x + Math.cos(fa) * innerF, r.y + Math.sin(fa) * innerF);
                    ctx.lineTo(r.x + Math.cos(fa) * outerF, r.y + Math.sin(fa) * outerF);
                }
                ctx.stroke();
            }
            else {
                // Secondary chromatic hazard echo shockwave ring
                ctx.strokeStyle = `rgba(${rgb.outer}, ${(0.34 * a * glow).toFixed(3)})`;
                ctx.lineWidth = r.lineWidth * 3.6;
                ctx.beginPath();
                ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.strokeStyle = `rgba(${rgb.holoAlt}, ${(0.48 * a * glow).toFixed(3)})`;
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.arc(r.x, r.y, Math.max(4, r.radius - 3), 0, Math.PI * 2);
                ctx.stroke();
                ctx.strokeStyle = `rgba(${rgb.core}, ${(0.95 * a).toFixed(3)})`;
                ctx.lineWidth = r.lineWidth;
                ctx.beginPath();
                ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
                ctx.stroke();
            }
        }
    }
    ctx.restore();
}
function traceHolographicShape(ctx, echo, ox, oy, scale = 1) {
    const cx = echo.x + ox;
    const cy = echo.y + oy;
    ctx.beginPath();
    if (echo.shape === 'hex') {
        const rad = echo.radius * scale;
        for (let i = 0; i < 6; i++) {
            const a = echo.angle - Math.PI / 6 + (i * Math.PI) / 3;
            const px = cx + Math.cos(a) * rad;
            const py = cy + Math.sin(a) * rad;
            if (i === 0)
                ctx.moveTo(px, py);
            else
                ctx.lineTo(px, py);
        }
        ctx.closePath();
    }
    else if (echo.shape === 'diamond') {
        const rad = echo.radius * scale;
        ctx.moveTo(cx, cy - rad);
        ctx.lineTo(cx + rad * 0.88, cy);
        ctx.lineTo(cx, cy + rad);
        ctx.lineTo(cx - rad * 0.88, cy);
        ctx.closePath();
    }
    else if (echo.shape === 'rect') {
        const rw = echo.w * scale;
        const rh = echo.h * scale;
        ctx.rect(cx - rw * 0.5, cy - rh * 0.5, rw, rh);
    }
    else {
        // 'circle' or 'ring'
        ctx.arc(cx, cy, echo.radius * scale, 0, Math.PI * 2);
    }
}
function drawHolographicEchoes(ctx, echoes, t) {
    ctx.save();
    for (let i = 0; i < echoes.length; i++) {
        const e = echoes[i];
        if (e.alpha <= 0.015)
            continue;
        const rgb = getRadarToneRgb(e.tone);
        const a = e.alpha * e.flicker;
        const progress = Math.min(1, e.age / Math.max(0.05, e.duration));
        const hazardFlash = e.tone === 'hazard' && e.age < 0.45 ? Math.pow(1 - e.age / 0.45, 1.6) : 0;
        const flashScale = 1 + hazardFlash * 0.14;
        // 1. Acoustic Return-Vector Tether Beam + Traveling Data Packet racing back to the submarine
        const tetherDur = 0.72;
        if (e.age < tetherDur) {
            const tetherAlpha = (1 - e.age / tetherDur) * a * 0.72;
            const dx = e.originX - e.x;
            const dy = e.originY - e.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 28) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                const rayGrad = ctx.createLinearGradient(e.x, e.y, e.originX, e.originY);
                rayGrad.addColorStop(0, `rgba(${rgb.mid}, ${(0.7 * tetherAlpha).toFixed(3)})`);
                rayGrad.addColorStop(0.55, `rgba(${rgb.outer}, ${(0.28 * tetherAlpha).toFixed(3)})`);
                rayGrad.addColorStop(1, `rgba(${rgb.holoAlt}, 0)`);
                ctx.strokeStyle = rayGrad;
                ctx.lineWidth = e.isHiddenContact ? 1.8 : 1.25;
                ctx.setLineDash([6, 8]);
                ctx.lineDashOffset = e.age * 160;
                ctx.beginPath();
                ctx.moveTo(e.x, e.y);
                ctx.lineTo(e.originX, e.originY);
                ctx.stroke();
                ctx.setLineDash([]);
                // Traveling glowing holographic acoustic return packet moving from contact -> submarine
                const returnFrac = Math.min(1, e.age / (tetherDur * 0.85));
                const px = e.x + dx * returnFrac;
                const py = e.y + dy * returnFrac;
                const pktGrad = ctx.createRadialGradient(px, py, 0.5, px, py, 8.5);
                pktGrad.addColorStop(0, `rgba(${rgb.core}, ${(0.98 * tetherAlpha).toFixed(3)})`);
                pktGrad.addColorStop(0.45, `rgba(${rgb.mid}, ${(0.62 * tetherAlpha).toFixed(3)})`);
                pktGrad.addColorStop(1, `rgba(${rgb.outer}, 0)`);
                ctx.fillStyle = pktGrad;
                ctx.beginPath();
                ctx.arc(px, py, 8.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }
        // 2. Nested Glowing Holographic Echo-of-Echo Ripple Waves blooming outward from the struck contact
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const maxWaveR = Math.max(e.radius, Math.max(e.w, e.h) * 0.5) + (e.isHiddenContact ? 48 : 34);
        for (let wIdx = 0; wIdx < e.echoWaveCount; wIdx++) {
            const waveDelay = wIdx * 0.16;
            const waveAge = e.age - waveDelay;
            const waveDur = 0.86;
            if (waveAge <= 0 || waveAge >= waveDur)
                continue;
            const wp = waveAge / waveDur;
            const eased = 1 - Math.pow(1 - wp, 1.7);
            const wr = Math.max(8, e.radius * 0.55) + (maxWaveR - e.radius * 0.55) * eased;
            const wa = Math.pow(1 - wp, 1.35) * a * (wIdx === 0 ? 0.92 : 0.62);
            // Outer glowing bloom
            ctx.strokeStyle = `rgba(${rgb.outer}, ${(0.28 * wa).toFixed(3)})`;
            ctx.lineWidth = wIdx === 0 ? 5.6 : 3.6;
            ctx.beginPath();
            ctx.arc(e.x, e.y, wr, 0, Math.PI * 2);
            ctx.stroke();
            // Chromatic ghost echo ring offset slightly
            ctx.strokeStyle = `rgba(${rgb.holoAlt}, ${(0.38 * wa).toFixed(3)})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(e.x, e.y, Math.max(4, wr - 2.6), 0, Math.PI * 2);
            ctx.stroke();
            // Luminous core echo ripple
            ctx.strokeStyle = `rgba(${rgb.core}, ${(0.88 * wa).toFixed(3)})`;
            ctx.lineWidth = wIdx === 0 ? 1.85 : 1.2;
            ctx.beginPath();
            ctx.arc(e.x, e.y, wr, 0, Math.PI * 2);
            ctx.stroke();
        }
        // 3. Soft Volumetric Holographic Aura Halo behind the wireframe silhouette
        const haloR = Math.max(e.radius, Math.max(e.w, e.h) * 0.55) * 1.65;
        const haloGrad = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, haloR);
        haloGrad.addColorStop(0, `rgba(${rgb.mid}, ${(0.28 * a).toFixed(3)})`);
        haloGrad.addColorStop(0.55, `rgba(${rgb.outer}, ${(0.12 * a).toFixed(3)})`);
        haloGrad.addColorStop(1, `rgba(${rgb.outer}, 0)`);
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(e.x, e.y, haloR, 0, Math.PI * 2);
        ctx.fill();
        // 4. Clipped Interior Horizontal Holographic Scanlines (translucent so underlying contact stays crisp)
        const halfSpanX = e.shape === 'rect' ? e.w * 0.54 : e.radius * 1.1;
        const halfSpanY = e.shape === 'rect' ? e.h * 0.54 : e.radius * 1.1;
        ctx.save();
        traceHolographicShape(ctx, e, 0, 0, 1);
        ctx.clip();
        ctx.fillStyle = `rgba(${rgb.outer}, ${(0.065 * a).toFixed(3)})`;
        ctx.fillRect(e.x - halfSpanX, e.y - halfSpanY, halfSpanX * 2, halfSpanY * 2);
        const scanPitch = 5;
        const scanOffset = (t * 28 + e.id * 3) % scanPitch;
        ctx.strokeStyle = `rgba(${rgb.core}, ${(0.2 * a).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let sy = e.y - halfSpanY + scanOffset; sy <= e.y + halfSpanY; sy += scanPitch) {
            ctx.moveTo(e.x - halfSpanX, sy);
            ctx.lineTo(e.x + halfSpanX, sy);
        }
        ctx.stroke();
        ctx.restore();
        // 5. Chromatic RGB Holographic Split Ghost Silhouettes (±2.2px horizontal phase shift)
        const jitter = Math.sin(t * 22 + e.id * 2.1) * 0.65;
        const shift = 2.1 + jitter;
        ctx.strokeStyle = `rgba(${rgb.holoAlt}, ${(0.48 * a).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        traceHolographicShape(ctx, e, -shift, 0, 1.02);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${rgb.outer}, ${(0.48 * a).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        traceHolographicShape(ctx, e, shift, 0, 1.02);
        ctx.stroke();
        // 6. Primary Glowing Holographic Wireframe Silhouette (outer bloom + crisp bright core + hazard impact flash)
        if (hazardFlash > 0.02) {
            ctx.fillStyle = `rgba(255, 196, 214, ${(0.38 * hazardFlash).toFixed(3)})`;
            traceHolographicShape(ctx, e, 0, 0, flashScale);
            ctx.fill();
        }
        ctx.strokeStyle = `rgba(${rgb.mid}, ${(Math.min(1, 0.42 + hazardFlash * 0.45) * a).toFixed(3)})`;
        ctx.lineWidth = 4.6 + hazardFlash * 2.4;
        traceHolographicShape(ctx, e, 0, 0, flashScale);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${rgb.core}, ${(Math.min(1, 0.95 + hazardFlash * 0.05) * a).toFixed(3)})`;
        ctx.lineWidth = 1.75 + hazardFlash * 0.9;
        traceHolographicShape(ctx, e, 0, 0, flashScale);
        ctx.stroke();
        if (e.shape === 'ring') {
            ctx.strokeStyle = `rgba(${rgb.mid}, ${(0.72 * a).toFixed(3)})`;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius * 0.52, 0, Math.PI * 2);
            ctx.stroke();
        }
        // 7. Miniature Corner Lock Brackets framing the Holographic Echo
        const bx = halfSpanX + 4 + progress * 4;
        const by = halfSpanY + 4 + progress * 4;
        const bLen = 6;
        ctx.strokeStyle = `rgba(${rgb.core}, ${(0.76 * a).toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        // Top-left
        ctx.moveTo(e.x - bx, e.y - by + bLen);
        ctx.lineTo(e.x - bx, e.y - by);
        ctx.lineTo(e.x - bx + bLen, e.y - by);
        // Top-right
        ctx.moveTo(e.x + bx - bLen, e.y - by);
        ctx.lineTo(e.x + bx, e.y - by);
        ctx.lineTo(e.x + bx, e.y - by + bLen);
        // Bottom-right
        ctx.moveTo(e.x + bx, e.y + by - bLen);
        ctx.lineTo(e.x + bx, e.y + by);
        ctx.lineTo(e.x + bx - bLen, e.y + by);
        // Bottom-left
        ctx.moveTo(e.x - bx + bLen, e.y + by);
        ctx.lineTo(e.x - bx, e.y + by);
        ctx.lineTo(e.x - bx, e.y + by - bLen);
        ctx.stroke();
        ctx.restore();
        // 8. Crisp Monospace Holographic Range & Classification Tag
        if (a > 0.22) {
            const tagText = `${e.distanceMeters}m · ${e.label}`;
            ctx.font = '800 9px "JetBrains Mono", monospace';
            const tw = ctx.measureText(tagText).width;
            const padX = 5;
            const boxW = tw + padX * 2;
            const boxH = 14;
            const tx = Math.max(boxW * 0.5 + 8, Math.min(WORLD_WIDTH - boxW * 0.5 - 8, e.x));
            const ty = Math.max(18, e.y - by - 11);
            ctx.fillStyle = `rgba(4, 15, 28, ${(0.76 * a).toFixed(3)})`;
            ctx.fillRect(tx - boxW * 0.5, ty - boxH * 0.5, boxW, boxH);
            ctx.strokeStyle = `rgba(${rgb.mid}, ${(0.68 * a).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.strokeRect(tx - boxW * 0.5, ty - boxH * 0.5, boxW, boxH);
            ctx.fillStyle = `rgba(${rgb.core}, ${(0.96 * a).toFixed(3)})`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tagText, tx, ty + 0.5);
        }
    }
    ctx.restore();
}
function drawCapsule(ctx, cap, isActive, isTitleMode, t, hullPlatingTier = 0, shield = 0, maxShield = 0, shieldRechargeRatio = 0, emergencyAscentTimer = 0) {
    const r = cap.radius;
    const isCore = cap.role === 'core';
    const lightness = Math.max(0, Math.min(1, (cap.maxDensity - cap.density) / (cap.maxDensity - cap.minDensity)));
    ctx.save();
    ctx.translate(cap.x, cap.y);
    // Rapid emergency ascent slipstream wake & pressure chevrons
    if (emergencyAscentTimer > 0 && !isTitleMode) {
        const surgeAlpha = Math.min(1, emergencyAscentTimer / 0.6);
        ctx.save();
        for (let i = 0; i < 3; i++) {
            const yOff = r + 14 + i * 14 + ((t * 120) % 14);
            const a = surgeAlpha * (0.78 - i * 0.22);
            ctx.strokeStyle = i === 0 ? `rgba(255, 209, 102, ${a.toFixed(2)})` : `rgba(103, 232, 249, ${a.toFixed(2)})`;
            ctx.lineWidth = 3 - i * 0.5;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(-14 + i * 2, yOff + 8);
            ctx.lineTo(0, yOff - 4);
            ctx.lineTo(14 - i * 2, yOff + 8);
            ctx.stroke();
        }
        ctx.restore();
    }
    // Active pod selection ring + diegetic density dial arc
    if (isActive && !isTitleMode) {
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.24)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
        ctx.stroke();
        // Live density arc (amber when buoyant, emerald neutral, steel-blue sinking)
        const arcColor = cap.buoyancyState === 'floating'
            ? '#FFD166'
            : cap.buoyancyState === 'sinking'
                ? '#6CC4EE'
                : '#2EE6A6';
        const startA = Math.PI * 0.75;
        const sweep = Math.PI * 1.5 * lightness;
        ctx.strokeStyle = arcColor;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r + 10, startA, startA + sweep);
        ctx.stroke();
        // Diegetic upward/downward buoyancy force chevron
        if (Math.abs(cap.netBuoyancyAccel) > 14) {
            const dir = cap.netBuoyancyAccel < 0 ? -1 : 1;
            const offset = (r + 20) * dir + Math.sin(t * 7) * 2;
            ctx.strokeStyle = arcColor;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(-6, offset - 4 * dir);
            ctx.lineTo(0, offset + 2 * dir);
            ctx.lineTo(6, offset - 4 * dir);
            ctx.stroke();
        }
    }
    // Invulnerability blink + squash/stretch
    if (cap.invulnTimer > 0 && Math.floor(t * 18) % 2 === 0) {
        ctx.globalAlpha = 0.55;
    }
    ctx.rotate(cap.tiltAngle);
    ctx.scale(cap.scaleX, cap.scaleY);
    // Expandable side air bladders that visibly swell as buoyancy increases!
    const bladderSize = 3 + lightness * 8.5;
    ctx.fillStyle = isCore ? '#E8A838' : '#7FA6BD';
    ctx.strokeStyle = '#121D26';
    ctx.lineWidth = 1.8;
    // Left bladder
    ctx.beginPath();
    ctx.ellipse(-r + 1, 0, bladderSize * 0.65, bladderSize, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Right bladder
    ctx.beginPath();
    ctx.ellipse(r - 1, 0, bladderSize * 0.65, bladderSize, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Outer pressure hull sphere
    const hullGrad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, 3, 0, 0, r);
    if (cap.hitFlashTimer > 0) {
        hullGrad.addColorStop(0, '#FFFFFF');
        hullGrad.addColorStop(1, '#FFD5DF');
    }
    else if (isCore) {
        hullGrad.addColorStop(0, '#F5C76B');
        hullGrad.addColorStop(0.65, '#B98332');
        hullGrad.addColorStop(1, '#6B4817');
    }
    else {
        hullGrad.addColorStop(0, '#A5BAC8');
        hullGrad.addColorStop(0.65, '#597282');
        hullGrad.addColorStop(1, '#2D3E4A');
    }
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0D1720';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Reinforced Hull Plating upgrade visual: riveted titanium/brass armor collar
    if (hullPlatingTier > 0) {
        ctx.strokeStyle = hullPlatingTier >= 3 ? '#FDE68A' : hullPlatingTier === 2 ? '#CBD5E1' : '#D49A43';
        ctx.lineWidth = hullPlatingTier >= 2 ? 2.4 : 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r - 2.6, 0, Math.PI * 2);
        ctx.stroke();
        const rivetCount = 6 + hullPlatingTier * 2;
        ctx.fillStyle = hullPlatingTier >= 2 ? '#E2E8F0' : '#F6C978';
        for (let i = 0; i < rivetCount; i++) {
            const a = (i / rivetCount) * Math.PI * 2;
            const rx = Math.cos(a) * (r - 2.6);
            const ry = Math.sin(a) * (r - 2.6);
            ctx.beginPath();
            ctx.arc(rx, ry, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    // Glass ballast viewport showing internal air/water level!
    const glassR = r * 0.56;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, glassR, 0, Math.PI * 2);
    ctx.clip();
    // Air chamber top (warm amber-glow)
    ctx.fillStyle = cap.buoyancyState === 'floating' ? '#FFE599' : '#BFEFFF';
    ctx.fillRect(-glassR, -glassR, glassR * 2, glassR * 2);
    // Internal ballast water fill (higher fill = denser = sinking)
    const fillFraction = 1 - lightness;
    const waterLineLocal = -glassR + (1 - fillFraction) * glassR * 2;
    ctx.fillStyle = '#0C4663';
    ctx.fillRect(-glassR, waterLineLocal, glassR * 2, glassR * 2);
    // Specular glass crescent
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.beginPath();
    ctx.arc(-glassR * 0.32, -glassR * 0.32, glassR * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Viewport brass bezel ring
    ctx.strokeStyle = '#18242E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, glassR, 0, Math.PI * 2);
    ctx.stroke();
    // Slot number / role stencil on pod crown
    ctx.fillStyle = '#0B1620';
    ctx.font = '800 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(cap.slotNumber), 0, 0.5);
    // Hydrostatic Pressure-Shield Matrix visual shell
    if (shield > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
        const shieldR = r + 5.5;
        const shieldGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.55, 0, 0, shieldR);
        shieldGrad.addColorStop(0, 'rgba(56, 189, 248, 0.02)');
        shieldGrad.addColorStop(0.75, `rgba(56, 189, 248, ${(0.12 + pulse * 0.07).toFixed(3)})`);
        shieldGrad.addColorStop(1, `rgba(125, 211, 252, ${(0.34 + pulse * 0.14).toFixed(3)})`);
        ctx.fillStyle = shieldGrad;
        ctx.beginPath();
        ctx.arc(0, 0, shieldR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(103, 232, 249, ${(0.72 + pulse * 0.24).toFixed(3)})`;
        ctx.lineWidth = shield >= 2 ? 2.6 : 1.9;
        ctx.beginPath();
        ctx.arc(0, 0, shieldR, 0, Math.PI * 2);
        ctx.stroke();
        // Specular energy arc highlight
        ctx.strokeStyle = 'rgba(224, 251, 255, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, shieldR - 1.5, -Math.PI * 0.82, -Math.PI * 0.38);
        ctx.stroke();
        // Dual-layer outer harmonic shimmer when Tier 3 (2 charges active)
        if (shield >= 2) {
            ctx.strokeStyle = `rgba(165, 243, 252, ${(0.34 + pulse * 0.2).toFixed(3)})`;
            ctx.lineWidth = 1.2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.arc(0, 0, shieldR + 3.2, t * 0.7, t * 0.7 + Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }
    else if (maxShield > 0 && shieldRechargeRatio > 0) {
        // Diegetic pressure-shield recharge progress arc
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.85)';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r + 5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * shieldRechargeRatio);
        ctx.stroke();
    }
    ctx.restore();
}
function drawHullBreach(ctx, breach, t) {
    const pulse = 0.55 + Math.sin(t * 7 + breach.id) * 0.2;
    ctx.save();
    ctx.translate(breach.x, breach.y);
    if (breach.sealed) {
        ctx.rotate((breach.id % 5) * 0.31);
        ctx.fillStyle = '#243A46';
        ctx.fillRect(-10, -5, 20, 10);
        ctx.strokeStyle = '#79DDBE';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-9, -4, 18, 8);
        ctx.fillStyle = '#D6B66C';
        for (const x of [-7, 7]) {
            ctx.beginPath();
            ctx.arc(x, 0, 1.2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
        return;
    }
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 17);
    glow.addColorStop(0, `rgba(255, 115, 74, ${(breach.leaking ? 0.28 : 0.12) * pulse})`);
    glow.addColorStop(1, 'rgba(255, 115, 74, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#07121A';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = breach.sealing ? '#FFD166' : breach.leaking ? '#A8F0FF' : '#E5A135';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242, 183, 133, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-3, -3);
    ctx.lineTo(-8, -8);
    ctx.moveTo(3, -3);
    ctx.lineTo(8, -8);
    ctx.moveTo(-3, 3);
    ctx.lineTo(-8, 8);
    ctx.moveTo(3, 3);
    ctx.lineTo(8, 8);
    ctx.stroke();
    if (breach.sealing) {
        const progress = Math.max(0, Math.min(1, breach.sealProgress));
        ctx.fillStyle = `rgba(83, 117, 132, ${0.35 + progress * 0.6})`;
        ctx.fillRect(-8 * progress, -4 * progress, 16 * progress, 8 * progress);
        ctx.strokeStyle = '#DDF8FF';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
        ctx.stroke();
        ctx.fillStyle = '#EAFBFF';
        ctx.font = '700 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`BULKHEAD ${Math.round(progress * 100)}%`, 0, -13);
    }
    ctx.restore();
}
function drawWaterSurface(ctx, waterY, t) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, waterY);
    for (let x = 0; x <= WORLD_WIDTH; x += 24) {
        const wave = Math.sin(x * 0.018 + t * 2.6) * 2.4 + Math.cos(x * 0.042 - t * 1.8) * 1.2;
        ctx.lineTo(x, waterY + wave);
    }
    ctx.strokeStyle = 'rgba(182, 245, 255, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // Soft surface shimmer below wave line
    ctx.lineTo(WORLD_WIDTH, waterY + 14);
    ctx.lineTo(0, waterY + 14);
    ctx.closePath();
    const foamGrad = ctx.createLinearGradient(0, waterY - 2, 0, waterY + 14);
    foamGrad.addColorStop(0, 'rgba(195, 248, 255, 0.25)');
    foamGrad.addColorStop(1, 'rgba(195, 248, 255, 0)');
    ctx.fillStyle = foamGrad;
    ctx.fill();
    ctx.restore();
}
function drawParticles(ctx, pool) {
    const cfg = pool.getConfig();
    const glow = cfg.glowStrength;
    const trailMult = cfg.trailLength;
    const bubbleStyle = cfg.bubbleStyle;
    const ventStyle = cfg.ventStyle;
    const sparkStyle = cfg.sparkStyle;
    ctx.save();
    for (let i = 0; i < pool.items.length; i++) {
        const p = pool.items[i];
        if (!p.active)
            continue;
        const lifeRatio = Math.max(0, 1 - p.age / p.life);
        if (p.kind === 'bubble' || p.kind === 'emerald_bubble') {
            const alpha = lifeRatio * p.alpha;
            const rx = p.radius * p.stretch;
            const ry = p.radius / Math.max(0.85, Math.sqrt(p.stretch));
            // Subtle soft halo for iridescent / emerald bubbles when glow > 0
            if (glow > 0.08 && (bubbleStyle === 'iridescent' || p.kind === 'emerald_bubble')) {
                ctx.globalAlpha = alpha * 0.22 * Math.min(1.4, glow);
                ctx.fillStyle = p.kind === 'emerald_bubble' ? p.color : p.secondaryColor;
                ctx.beginPath();
                ctx.arc(p.x, p.y, rx * (1.55 + glow * 0.25), 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = alpha;
            if (bubbleStyle === 'foam' && p.kind === 'bubble') {
                // Dense aerated seafoam bubble with bright core
                ctx.fillStyle = 'rgba(220, 251, 255, 0.56)';
                ctx.strokeStyle = p.color;
                ctx.lineWidth = 1.25;
                ctx.beginPath();
                ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#FFFFFF';
                ctx.globalAlpha = alpha * 0.85;
                ctx.beginPath();
                ctx.arc(p.x - rx * 0.24, p.y - ry * 0.24, Math.max(0.8, p.radius * 0.36), 0, Math.PI * 2);
                ctx.fill();
            }
            else {
                // Refractive glass or iridescent soap-film bubble
                ctx.strokeStyle = p.color;
                ctx.lineWidth = p.radius > 3.6 ? 1.5 : 1.2;
                ctx.fillStyle =
                    p.kind === 'emerald_bubble'
                        ? 'rgba(46, 230, 166, 0.24)'
                        : bubbleStyle === 'iridescent'
                            ? 'rgba(130, 250, 235, 0.2)'
                            : 'rgba(189, 244, 255, 0.16)';
                ctx.beginPath();
                ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                // Bottom-right caustic bounce arc (glass refraction craft detail)
                if (p.radius >= 2.2) {
                    ctx.strokeStyle =
                        bubbleStyle === 'iridescent' ? p.secondaryColor : 'rgba(255, 255, 255, 0.52)';
                    ctx.lineWidth = 1.0;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, Math.max(1, p.radius * 0.72), Math.PI * 0.15, Math.PI * 0.65);
                    ctx.stroke();
                }
                // Crisp top-left crescent specular glint
                ctx.fillStyle = '#FFFFFF';
                ctx.globalAlpha = Math.min(1, alpha * 1.1);
                ctx.beginPath();
                ctx.arc(p.x - rx * 0.34, p.y - ry * 0.34, Math.max(0.75, p.radius * 0.27), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        else if (p.kind === 'ballast_jet') {
            const alpha = lifeRatio * p.alpha;
            const spd = Math.hypot(p.vx, p.vy);
            const tailLen = Math.min(34, Math.max(p.radius * 1.6, spd * 0.095 * p.stretch));
            if (ventStyle === 'mist') {
                // Billowing translucent ballast cloud puff
                if (glow > 0.1) {
                    ctx.globalAlpha = alpha * 0.18 * glow;
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.radius * 1.7, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.globalAlpha = alpha * 0.55;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalAlpha = alpha * 0.75;
                ctx.strokeStyle = p.secondaryColor;
                ctx.lineWidth = 1;
                ctx.stroke();
            }
            else if (ventStyle === 'vortex') {
                // Swirling pressurized ribbon arc + bright core
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.angle + p.age * p.spin);
                ctx.globalAlpha = alpha * 0.85;
                ctx.strokeStyle = p.color;
                ctx.lineWidth = Math.max(1.2, p.radius * 0.62 * lifeRatio);
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.arc(0, 0, Math.max(2, p.radius * 1.25), -0.6, 1.55);
                ctx.stroke();
                ctx.globalAlpha = alpha;
                ctx.fillStyle = p.secondaryColor;
                ctx.beginPath();
                ctx.arc(0, 0, Math.max(1, p.radius * 0.45 * lifeRatio), 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
            else {
                // Tapered pressurized hydro-nozzle jet streak
                const nx = spd > 1 ? p.vx / spd : 0;
                const ny = spd > 1 ? p.vy / spd : -1;
                const tailX = p.x - nx * tailLen;
                const tailY = p.y - ny * tailLen;
                if (glow > 0.1) {
                    ctx.globalAlpha = alpha * 0.26 * Math.min(1.4, glow);
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = p.radius * 2.1 * lifeRatio;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo(tailX, tailY);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                }
                ctx.globalAlpha = alpha * 0.9;
                ctx.strokeStyle = p.color;
                ctx.lineWidth = Math.max(1.2, p.radius * 1.05 * lifeRatio);
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(tailX, tailY);
                ctx.lineTo(p.x, p.y);
                ctx.stroke();
                ctx.globalAlpha = alpha;
                ctx.fillStyle = p.secondaryColor;
                ctx.beginPath();
                ctx.arc(p.x, p.y, Math.max(1, p.radius * 0.55 * lifeRatio), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        else if (p.kind === 'flood_mist') {
            const alpha = lifeRatio * p.alpha;
            ctx.globalAlpha = alpha * 0.52;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
            if (ventStyle === 'vortex' || ventStyle === 'mist') {
                ctx.globalAlpha = alpha * 0.65;
                ctx.strokeStyle = p.secondaryColor;
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius * 0.82, p.angle, p.angle + Math.PI * 0.9);
                ctx.stroke();
            }
        }
        else if (p.kind === 'sizzle_bubble') {
            ctx.globalAlpha = lifeRatio * p.alpha;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 0.95;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.stroke();
        }
        else if (p.kind === 'splash_drop') {
            ctx.globalAlpha = lifeRatio * p.alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, p.radius * 0.78, p.radius * (1.35 + trailMult * 0.25), Math.atan2(p.vy, p.vx) + Math.PI * 0.5, 0, Math.PI * 2);
            ctx.fill();
        }
        else if (p.kind === 'surface_ripple' || p.kind === 'pop_ring') {
            ctx.globalAlpha = lifeRatio * p.alpha;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.kind === 'pop_ring' ? 1.5 * lifeRatio : 2.1 * lifeRatio;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, p.radius, Math.max(1.8, p.radius * (p.kind === 'pop_ring' ? 0.22 : 0.14)), 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        else if (p.kind === 'buoyancy_ring') {
            ctx.globalAlpha = lifeRatio * p.alpha;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 2.6 * lifeRatio;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.stroke();
            if (glow > 0.15) {
                ctx.globalAlpha = lifeRatio * p.alpha * 0.28 * Math.min(1.3, glow);
                ctx.lineWidth = 6 * lifeRatio;
                ctx.stroke();
            }
        }
        else if (p.kind === 'spark') {
            const dx = p.x - p.prevX;
            const dy = p.y - p.prevY;
            const stepDist = Math.hypot(dx, dy);
            const streakScale = 2.2 * p.stretch;
            const tailX = stepDist > 0.05 ? p.x - dx * streakScale : p.x - p.vx * 0.03 * p.stretch;
            const tailY = stepDist > 0.05 ? p.y - dy * streakScale : p.y - p.vy * 0.03 * p.stretch;
            if (sparkStyle === 'ember') {
                const flicker = 0.68 + 0.32 * Math.sin(p.age * 36 + p.seed * 12);
                if (glow > 0.1) {
                    ctx.globalAlpha = lifeRatio * 0.3 * flicker * Math.min(1.5, glow);
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.radius * 2.4, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.globalAlpha = lifeRatio * 0.65 * flicker;
                ctx.strokeStyle = p.color;
                ctx.lineWidth = Math.max(1, p.radius * 0.8 * lifeRatio);
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(tailX, tailY);
                ctx.lineTo(p.x, p.y);
                ctx.stroke();
                ctx.globalAlpha = lifeRatio * flicker;
                ctx.fillStyle = p.secondaryColor;
                ctx.beginPath();
                ctx.arc(p.x, p.y, Math.max(1.1, p.radius * 0.72 * lifeRatio), 0, Math.PI * 2);
                ctx.fill();
            }
            else {
                // High-contrast welding or plasma velocity-aligned spark streak
                if (glow > 0.1) {
                    ctx.globalAlpha = lifeRatio * 0.34 * Math.min(1.5, glow);
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = Math.max(2.6, p.radius * 2.4 * lifeRatio);
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo(tailX, tailY);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                }
                ctx.globalAlpha = Math.min(1, lifeRatio * 1.05);
                ctx.strokeStyle = p.color;
                ctx.lineWidth = Math.max(1.2, p.radius * 1.05 * lifeRatio);
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(tailX, tailY);
                ctx.lineTo(p.x, p.y);
                ctx.stroke();
                // Incandescent white-hot leading tip
                ctx.globalAlpha = lifeRatio;
                ctx.fillStyle = p.secondaryColor;
                ctx.beginPath();
                ctx.arc(p.x, p.y, Math.max(1, p.radius * 0.62 * lifeRatio), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        else if (p.kind === 'arc_bolt') {
            // Jagged 3-segment electric discharge bolt
            const sx = p.x;
            const sy = p.y;
            const ex = p.prevX;
            const ey = p.prevY;
            const vx = ex - sx;
            const vy = ey - sy;
            const len = Math.hypot(vx, vy) || 1;
            const nx = -vy / len;
            const ny = vx / len;
            const jitter1 = Math.sin(p.age * 95 + p.seed * 25) * 6.5;
            const jitter2 = Math.cos(p.age * 110 + p.seed * 41) * 6.5;
            const m1x = sx + vx * 0.34 + nx * jitter1;
            const m1y = sy + vy * 0.34 + ny * jitter1;
            const m2x = sx + vx * 0.68 + nx * jitter2;
            const m2y = sy + vy * 0.68 + ny * jitter2;
            if (glow > 0.1) {
                ctx.globalAlpha = lifeRatio * 0.36 * Math.min(1.5, glow);
                ctx.strokeStyle = p.color;
                ctx.lineWidth = p.radius * 3.1;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.lineTo(m1x, m1y);
                ctx.lineTo(m2x, m2y);
                ctx.lineTo(ex, ey);
                ctx.stroke();
            }
            ctx.globalAlpha = lifeRatio * p.alpha;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.radius * 1.35;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(m1x, m1y);
            ctx.lineTo(m2x, m2y);
            ctx.lineTo(ex, ey);
            ctx.stroke();
            ctx.strokeStyle = p.secondaryColor;
            ctx.lineWidth = Math.max(0.9, p.radius * 0.55);
            ctx.stroke();
        }
        else if (p.kind === 'steam') {
            ctx.globalAlpha = Math.max(0, p.alpha);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
}

import { DEFAULT_PARTICLE_CONFIG, sanitizeParticleConfig, } from './particleConfig.js';
const POOL_CAPACITY = 640;
export class ParticlePool {
    items;
    cursor = 0;
    config = { ...DEFAULT_PARTICLE_CONFIG };
    constructor(capacity = POOL_CAPACITY, initialConfig) {
        if (initialConfig) {
            this.config = sanitizeParticleConfig(initialConfig);
        }
        this.items = Array.from({ length: capacity }, () => ({
            active: false,
            kind: 'bubble',
            x: 0,
            y: 0,
            prevX: 0,
            prevY: 0,
            vx: 0,
            vy: 0,
            radius: 2,
            maxRadius: 4,
            age: 0,
            life: 1,
            wobblePhase: 0,
            wobbleAmp: 0,
            angle: 0,
            spin: 0,
            stretch: 1,
            color: '#A8F0FF',
            secondaryColor: '#FFFFFF',
            alpha: 1,
            seed: 0,
        }));
    }
    getConfig() {
        return this.config;
    }
    setConfig(next) {
        this.config = sanitizeParticleConfig(next);
    }
    clear() {
        for (let i = 0; i < this.items.length; i++) {
            this.items[i].active = false;
        }
        this.cursor = 0;
    }
    activeCount() {
        let count = 0;
        for (let i = 0; i < this.items.length; i++) {
            if (this.items[i].active)
                count++;
        }
        return count;
    }
    countByKind(kind) {
        let count = 0;
        for (let i = 0; i < this.items.length; i++) {
            const p = this.items[i];
            if (p.active && p.kind === kind)
                count++;
        }
        return count;
    }
    alloc() {
        const p = this.items[this.cursor];
        this.cursor = (this.cursor + 1) % this.items.length;
        p.active = true;
        p.age = 0;
        p.angle = 0;
        p.spin = 0;
        p.stretch = 1;
        p.seed = Math.random();
        return p;
    }
    resolveBubbleColors() {
        switch (this.config.bubbleStyle) {
            case 'iridescent':
                return Math.random() > 0.45
                    ? { primary: '#8CF7E8', secondary: '#FFD166' }
                    : { primary: '#7CE8FF', secondary: '#2EE6A6' };
            case 'foam':
                return { primary: '#E8FCFF', secondary: '#9AE3F5' };
            default:
                return { primary: '#BDF4FF', secondary: '#67D4F2' };
        }
    }
    emitBubble(x, y, vx = 0, vy = -45, radius = 3.2, life = 1.3) {
        const p = this.alloc();
        const colors = this.resolveBubbleColors();
        const scaledRadius = Math.max(1.1, radius * this.config.bubbleSize);
        p.kind = 'bubble';
        p.x = x;
        p.y = y;
        p.prevX = x;
        p.prevY = y;
        p.vx = vx;
        p.vy = vy;
        p.radius = scaledRadius;
        p.maxRadius = scaledRadius * 1.12;
        p.life = life;
        p.wobblePhase = Math.random() * Math.PI * 2;
        p.wobbleAmp = (12 + Math.random() * 20) * (this.config.bubbleStyle === 'foam' ? 0.75 : 1);
        p.color = colors.primary;
        p.secondaryColor = colors.secondary;
        p.alpha = this.config.bubbleStyle === 'foam' ? 0.92 : 0.88;
    }
    emitHullLeak(x, y, severity = 1) {
        const intensity = Math.max(0.35, Math.min(2.2, Number.isFinite(severity) ? severity : 1));
        const count = Math.max(1, Math.round(2 + intensity * 2));
        for (let i = 0; i < count; i++) {
            const spread = (Math.random() - 0.5) * (8 + intensity * 8);
            this.emitBubble(
                x + spread,
                y + (Math.random() - 0.5) * 5,
                (Math.random() - 0.5) * (22 + intensity * 14),
                -26 - Math.random() * (34 + intensity * 24),
                1.8 + Math.random() * (1.2 + intensity * 0.75),
                1.05 + Math.random() * 0.55
            );
        }
    }
    emitPopRing(x, y, radius = 4) {
        const p = this.alloc();
        p.kind = 'pop_ring';
        p.x = x;
        p.y = y;
        p.prevX = x;
        p.prevY = y;
        p.vx = 0;
        p.vy = 0;
        p.radius = Math.max(2, radius * 0.75);
        p.maxRadius = Math.max(8, radius * 3.1);
        p.life = 0.24 + Math.random() * 0.1;
        p.wobblePhase = 0;
        p.wobbleAmp = 0;
        p.color = this.config.bubbleStyle === 'iridescent' ? '#9CFCE8' : '#DAF9FF';
        p.secondaryColor = '#FFFFFF';
        p.alpha = 0.78;
    }
    emitFloodMist(x, y, vx = 0, vy = 32) {
        const p = this.alloc();
        const isVortex = this.config.ventStyle === 'vortex';
        const isMist = this.config.ventStyle === 'mist';
        p.kind = 'flood_mist';
        p.x = x;
        p.y = y;
        p.prevX = x;
        p.prevY = y;
        p.vx = vx;
        p.vy = vy;
        p.radius = (isMist ? 3.2 : 2.2) + Math.random() * (isMist ? 3.2 : 2.3);
        p.maxRadius = p.radius * (isMist ? 2.1 : 1.55);
        p.life = (isMist ? 0.72 : 0.54) + Math.random() * 0.34;
        p.wobblePhase = Math.random() * Math.PI * 2;
        p.wobbleAmp = isVortex ? 24 : 11;
        p.angle = Math.random() * Math.PI * 2;
        p.spin = (Math.random() > 0.5 ? 1 : -1) * (isVortex ? 5.2 : 2.1);
        p.color = isVortex ? '#6EE6F5' : '#7CC5E0';
        p.secondaryColor = '#D4F6FF';
        p.alpha = isMist ? 0.68 : 0.74;
    }
    /**
     * High-craft pressurized ballast discharge emitter for inflation (-1) and flooding (+1).
     * Respects ventStyle ('jet' | 'mist' | 'vortex'), ventIntensity, and trailLength.
     */
    emitBallastVent(x, y, podRadius, ventDir, podVx = 0, podVy = 0) {
        const intensity = this.config.ventIntensity;
        const style = this.config.ventStyle;
        const count = Math.max(1, Math.round((style === 'mist' ? 2.2 : 1.7) * intensity));
        if (ventDir === -1) {
            // Inflating air bladders: pressurized side nozzle jets + sparkling micro-bubbles
            for (let i = 0; i < count; i++) {
                const side = i % 2 === 0 ? (Math.random() > 0.5 ? 1 : -1) : -1;
                const nozzleX = x + side * (podRadius * 0.9);
                const nozzleY = y + (Math.random() - 0.5) * 8;
                const jet = this.alloc();
                jet.kind = 'ballast_jet';
                jet.x = nozzleX;
                jet.y = nozzleY;
                jet.prevX = nozzleX;
                jet.prevY = nozzleY;
                const spread = (Math.random() - 0.5) * (style === 'mist' ? 46 : 22);
                const outSpeed = (style === 'jet' ? 88 : style === 'vortex' ? 66 : 52) + Math.random() * 38;
                jet.vx = side * outSpeed + spread + podVx * 0.22;
                jet.vy = -(58 + Math.random() * 55) + podVy * 0.15;
                jet.radius = (style === 'mist' ? 3.8 : 2.3) + Math.random() * 1.9;
                jet.maxRadius = jet.radius * (style === 'mist' ? 2.3 : 1.45);
                jet.life = (0.34 + Math.random() * 0.28) * (0.75 + this.config.trailLength * 0.35);
                jet.wobblePhase = Math.random() * Math.PI * 2;
                jet.wobbleAmp = style === 'vortex' ? 32 : style === 'mist' ? 16 : 8;
                jet.stretch = (style === 'jet' ? 1.85 : style === 'vortex' ? 1.4 : 1.0) * this.config.trailLength;
                jet.angle = Math.atan2(jet.vy, jet.vx);
                jet.spin = side * (style === 'vortex' ? 6.5 : 1.5);
                jet.color =
                    style === 'vortex'
                        ? '#7BF4E8'
                        : style === 'mist'
                            ? '#FFE5A8'
                            : '#FFD67A';
                jet.secondaryColor = '#FFF8E2';
                jet.alpha = 0.88;
                if (Math.random() < Math.min(0.95, 0.58 * this.config.bubbleDensity)) {
                    this.emitBubble(nozzleX + side * 4, nozzleY + 2, side * (20 + Math.random() * 28) + podVx * 0.2, -60 - Math.random() * 48, 1.9 + Math.random() * 2.4, 0.95 + Math.random() * 0.65);
                }
            }
        }
        else {
            // Flooding ballast tanks: dense aerated intake plumes + trailing micro-bubbles
            for (let i = 0; i < count; i++) {
                const offsetX = (Math.random() - 0.5) * podRadius * 1.3;
                const offsetY = podRadius * 0.65 + Math.random() * 5;
                this.emitFloodMist(x + offsetX, y + offsetY, (Math.random() - 0.5) * (style === 'vortex' ? 58 : 42) + podVx * 0.15, 28 + Math.random() * 34 + podVy * 0.15);
            }
            if (Math.random() < 0.35 * intensity) {
                const jet = this.alloc();
                jet.kind = 'ballast_jet';
                jet.x = x + (Math.random() - 0.5) * podRadius;
                jet.y = y + podRadius * 0.72;
                jet.prevX = jet.x;
                jet.prevY = jet.y;
                jet.vx = (Math.random() - 0.5) * 34;
                jet.vy = 48 + Math.random() * 42;
                jet.radius = 2.4 + Math.random() * 1.6;
                jet.maxRadius = jet.radius * 1.8;
                jet.life = 0.36 + Math.random() * 0.2;
                jet.wobblePhase = Math.random() * Math.PI * 2;
                jet.wobbleAmp = style === 'vortex' ? 28 : 10;
                jet.stretch = 1.35 * this.config.trailLength;
                jet.angle = Math.atan2(jet.vy, jet.vx);
                jet.color = '#6CC4EE';
                jet.secondaryColor = '#D6F5FF';
                jet.alpha = 0.72;
            }
        }
    }
    emitBuoyancyStateBurst(x, y, state) {
        const ringColor = state === 'floating' ? '#FFD166' : state === 'sinking' ? '#6CC4EE' : '#2EE6A6';
        const ringCount = this.config.ventIntensity >= 0.9 ? 2 : 1;
        for (let rIdx = 0; rIdx < ringCount; rIdx++) {
            const ring = this.alloc();
            ring.kind = 'buoyancy_ring';
            ring.x = x;
            ring.y = y;
            ring.prevX = x;
            ring.prevY = y;
            ring.vx = 0;
            ring.vy = 0;
            ring.radius = 18 + rIdx * 6;
            ring.maxRadius = (54 + rIdx * 18) * (0.82 + this.config.ventIntensity * 0.22);
            ring.life = 0.44 + rIdx * 0.14;
            ring.wobblePhase = 0;
            ring.wobbleAmp = 0;
            ring.color = ringColor;
            ring.secondaryColor = '#FFFFFF';
            ring.alpha = rIdx === 0 ? 0.92 : 0.5;
        }
        // Directional bubble & vent plume burst communicating the buoyancy shift
        const baseCount = state === 'neutral' ? 10 : 14;
        const count = Math.max(4, Math.round(baseCount * this.config.ventIntensity));
        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
            const spd = (32 + Math.random() * 58) * (0.8 + this.config.ventIntensity * 0.2);
            const vx = Math.cos(angle) * spd;
            const vy = state === 'floating'
                ? -Math.abs(Math.sin(angle) * spd) - 46
                : state === 'sinking'
                    ? Math.sin(angle) * spd * 0.5 + 28
                    : Math.sin(angle) * spd * 0.4 - 22;
            if (state === 'sinking') {
                this.emitFloodMist(x + Math.cos(angle) * 16, y + Math.sin(angle) * 16, vx, vy);
            }
            else {
                this.emitBubble(x + Math.cos(angle) * 16, y + Math.sin(angle) * 16, vx, vy, 2.2 + Math.random() * 2.8, 0.9 + Math.random() * 0.7);
            }
        }
    }
    emitWaterSplash(x, surfaceY, intensity = 0.8) {
        const clamped = Math.max(0.25, Math.min(1.25, intensity));
        const densityMult = 0.65 + this.config.bubbleDensity * 0.45;
        const dropCount = Math.max(5, Math.round((10 + clamped * 16) * densityMult));
        // Ballistic droplets arcing above water surface
        for (let i = 0; i < dropCount; i++) {
            const p = this.alloc();
            p.kind = 'splash_drop';
            const spread = (Math.random() - 0.5) * 2;
            p.x = x + spread * 18;
            p.y = surfaceY + 2;
            p.prevX = p.x;
            p.prevY = p.y;
            p.vx = spread * (68 + Math.random() * 100) * clamped;
            p.vy = -(120 + Math.random() * 150) * clamped;
            p.radius = (2.0 + Math.random() * 2.8) * (0.85 + this.config.bubbleSize * 0.2);
            p.maxRadius = p.radius;
            p.life = 0.52 + Math.random() * 0.38;
            p.wobblePhase = 0;
            p.wobbleAmp = 0;
            p.color = Math.random() > 0.3 ? '#DCFBFF' : '#7FD9F5';
            p.secondaryColor = '#FFFFFF';
            p.alpha = 0.95;
        }
        // Horizontal expanding surface foam ripples
        for (let i = 0; i < 3; i++) {
            const r = this.alloc();
            r.kind = 'surface_ripple';
            r.x = x;
            r.y = surfaceY;
            r.prevX = x;
            r.prevY = surfaceY;
            r.vx = 0;
            r.vy = 0;
            r.radius = 10 + i * 7;
            r.maxRadius = (56 + i * 24) * clamped;
            r.life = 0.48 + i * 0.16;
            r.wobblePhase = 0;
            r.wobbleAmp = 0;
            r.color = i === 0 ? '#FFFFFF' : '#CCF8FF';
            r.secondaryColor = '#89E5FF';
            r.alpha = 0.85 - i * 0.18;
        }
        // Sub-surface plunge bubble curtain
        const plungeBubbles = Math.max(4, Math.round((7 + clamped * 11) * this.config.bubbleDensity));
        for (let i = 0; i < plungeBubbles; i++) {
            this.emitBubble(x + (Math.random() - 0.5) * 32, surfaceY + 6 + Math.random() * 20, (Math.random() - 0.5) * 62, 36 + Math.random() * 58, 1.8 + Math.random() * 2.8, 0.75 + Math.random() * 0.65);
        }
    }
    /**
     * Rich hazard impact spark emitter with welding streaks, electric plasma arcs,
     * molten embers, and underwater quench sizzle bubbles.
     */
    emitHazardSparks(x, y, source = 'mine', intensity = 1.0) {
        const sparkMult = this.config.sparkIntensity;
        const style = this.config.sparkStyle;
        const baseCount = source === 'mine'
            ? 26
            : source === 'spike'
                ? 22
                : source === 'vent'
                    ? 20
                    : source === 'gate'
                        ? 12
                        : 8;
        const count = Math.max(4, Math.round(baseCount * intensity * sparkMult));
        const palette = this.resolveSparkPalette(source);
        for (let i = 0; i < count; i++) {
            const p = this.alloc();
            p.kind = 'spark';
            const angle = Math.random() * Math.PI * 2;
            const speedBase = style === 'ember' ? 45 + Math.random() * 110 : 85 + Math.random() * 195;
            const speed = speedBase * (0.75 + intensity * 0.35);
            p.x = x + (Math.random() - 0.5) * 6;
            p.y = y + (Math.random() - 0.5) * 6;
            p.prevX = p.x;
            p.prevY = p.y;
            p.vx = Math.cos(angle) * speed;
            p.vy = Math.sin(angle) * speed - (style === 'ember' ? 28 : 0);
            p.radius = (style === 'ember' ? 2.4 : 1.7) + Math.random() * 2.2;
            p.maxRadius = p.radius;
            p.life =
                (style === 'ember' ? 0.55 + Math.random() * 0.45 : 0.28 + Math.random() * 0.32) *
                    (0.75 + this.config.trailLength * 0.25);
            p.wobblePhase = Math.random() * Math.PI * 2;
            p.wobbleAmp = style === 'ember' ? 26 : 0;
            p.stretch = this.config.trailLength * (style === 'welding' ? 1.35 : style === 'plasma' ? 1.15 : 0.75);
            p.color = i % 3 === 0 ? palette.accent : palette.primary;
            p.secondaryColor = palette.core;
            p.alpha = 1;
        }
        // Electric arc bolts on plasma style or heavy mine/spike hits
        const arcCount = style === 'plasma'
            ? Math.max(2, Math.round(5 * intensity * sparkMult))
            : source === 'mine' || source === 'spike'
                ? Math.max(1, Math.round(2 * intensity * sparkMult))
                : 0;
        for (let i = 0; i < arcCount; i++) {
            const bolt = this.alloc();
            bolt.kind = 'arc_bolt';
            bolt.x = x;
            bolt.y = y;
            const a = (i / Math.max(1, arcCount)) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
            const reach = (24 + Math.random() * 34) * (0.75 + this.config.trailLength * 0.3);
            bolt.prevX = x + Math.cos(a) * reach;
            bolt.prevY = y + Math.sin(a) * reach;
            bolt.vx = 0;
            bolt.vy = 0;
            bolt.radius = 2.1;
            bolt.maxRadius = reach;
            bolt.life = 0.18 + Math.random() * 0.14;
            bolt.angle = a;
            bolt.color = style === 'plasma' ? '#6BF5FF' : palette.primary;
            bolt.secondaryColor = '#FFFFFF';
            bolt.alpha = 0.96;
        }
        // Immediate hot sizzle micro-bubbles around the impact flash
        const sizzleCount = Math.max(2, Math.round(6 * intensity * this.config.bubbleDensity));
        for (let i = 0; i < sizzleCount; i++) {
            this.emitSizzleBubble(x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 20);
        }
    }
    emitAmbientHazardSpark(x, y, source) {
        const style = this.config.sparkStyle;
        const palette = this.resolveSparkPalette(source);
        if (style === 'plasma' && Math.random() < 0.45) {
            const bolt = this.alloc();
            bolt.kind = 'arc_bolt';
            bolt.x = x;
            bolt.y = y;
            const a = Math.random() * Math.PI * 2;
            const reach = 12 + Math.random() * 14;
            bolt.prevX = x + Math.cos(a) * reach;
            bolt.prevY = y + Math.sin(a) * reach;
            bolt.vx = 0;
            bolt.vy = 0;
            bolt.radius = 1.4;
            bolt.maxRadius = reach;
            bolt.life = 0.13 + Math.random() * 0.09;
            bolt.angle = a;
            bolt.color = '#70F6FF';
            bolt.secondaryColor = '#FFFFFF';
            bolt.alpha = 0.85;
            return;
        }
        const p = this.alloc();
        p.kind = 'spark';
        const a = Math.random() * Math.PI * 2;
        const spd = 35 + Math.random() * 75;
        p.x = x;
        p.y = y;
        p.prevX = x;
        p.prevY = y;
        p.vx = Math.cos(a) * spd;
        p.vy = Math.sin(a) * spd - (source === 'vent' ? 40 : 12);
        p.radius = 1.3 + Math.random() * 1.4;
        p.maxRadius = p.radius;
        p.life = 0.18 + Math.random() * 0.2;
        p.wobblePhase = Math.random() * Math.PI * 2;
        p.wobbleAmp = style === 'ember' ? 18 : 0;
        p.stretch = this.config.trailLength;
        p.color = palette.primary;
        p.secondaryColor = palette.core;
        p.alpha = 0.9;
    }
    emitSizzleBubble(x, y) {
        const p = this.alloc();
        p.kind = 'sizzle_bubble';
        p.x = x;
        p.y = y;
        p.prevX = x;
        p.prevY = y;
        p.vx = (Math.random() - 0.5) * 26;
        p.vy = -(28 + Math.random() * 44);
        p.radius = (1.1 + Math.random() * 1.3) * this.config.bubbleSize;
        p.maxRadius = p.radius;
        p.life = 0.38 + Math.random() * 0.32;
        p.wobblePhase = Math.random() * Math.PI * 2;
        p.wobbleAmp = 10;
        p.color = '#E6FBFF';
        p.secondaryColor = '#FFE4A3';
        p.alpha = 0.72;
    }
    resolveSparkPalette(source) {
        const style = this.config.sparkStyle;
        if (source === 'wall') {
            return { primary: '#B9E2F5', accent: '#E8F9FF', core: '#FFFFFF' };
        }
        if (source === 'gate') {
            return { primary: '#FFD166', accent: '#FF9F43', core: '#FFF8DC' };
        }
        if (style === 'plasma') {
            return { primary: '#FF5C8A', accent: '#6BF5FF', core: '#FFFFFF' };
        }
        if (style === 'ember') {
            return { primary: '#FF8C3B', accent: '#EF476F', core: '#FFE799' };
        }
        // welding default
        return { primary: '#FF6B7B', accent: '#FFD166', core: '#FFFDF0' };
    }
    /**
     * Backward-compatible impact burst wrapper routed through enhanced spark streaks.
     */
    emitImpactBurst(x, y, color, count = 16) {
        const scaled = Math.max(3, Math.round(count * this.config.sparkIntensity));
        for (let i = 0; i < scaled; i++) {
            const p = this.alloc();
            p.kind = 'spark';
            const angle = Math.random() * Math.PI * 2;
            const speed = 65 + Math.random() * 160;
            p.x = x;
            p.y = y;
            p.prevX = x;
            p.prevY = y;
            p.vx = Math.cos(angle) * speed;
            p.vy = Math.sin(angle) * speed;
            p.radius = 1.9 + Math.random() * 2.3;
            p.maxRadius = p.radius;
            p.life = 0.3 + Math.random() * 0.28;
            p.wobblePhase = 0;
            p.wobbleAmp = 0;
            p.stretch = this.config.trailLength;
            p.color = color;
            p.secondaryColor = '#FFF9E8';
            p.alpha = 1;
        }
    }
    emitEmeraldCelebration(x, y, count = 16) {
        const scaled = Math.max(8, Math.round(count * (0.7 + this.config.bubbleDensity * 0.35)));
        for (let i = 0; i < scaled; i++) {
            const p = this.alloc();
            p.kind = 'emerald_bubble';
            const angle = Math.random() * Math.PI * 2;
            const spd = 30 + Math.random() * 88;
            p.x = x + Math.cos(angle) * 10;
            p.y = y + Math.sin(angle) * 10;
            p.prevX = p.x;
            p.prevY = p.y;
            p.vx = Math.cos(angle) * spd;
            p.vy = Math.sin(angle) * spd - 36;
            p.radius = (2.4 + Math.random() * 3.1) * this.config.bubbleSize;
            p.maxRadius = p.radius;
            p.life = 0.75 + Math.random() * 0.55;
            p.wobblePhase = Math.random() * Math.PI * 2;
            p.wobbleAmp = 14;
            p.color = i % 2 === 0 ? '#2EE6A6' : '#FFD166';
            p.secondaryColor = '#FFFFFF';
            p.alpha = 0.95;
        }
    }
    emitSonarPulseShimmer(x, y, frequency, angle, halfArc) {
        const isOmni = frequency === 'wide' || halfArc >= Math.PI - 0.01;
        const primary = frequency === 'low' ? '#F59E0B' : frequency === 'high' ? '#C084FC' : '#2EE6A6';
        const secondary = frequency === 'low' ? '#FDE68A' : frequency === 'high' ? '#67E8F9' : '#A5FCFF';
        const count = isOmni ? 14 : 16;
        for (let i = 0; i < count; i++) {
            const p = this.alloc();
            const a = isOmni
                ? (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.16
                : angle + ((i / Math.max(1, count - 1)) * 2 - 1) * halfArc * 0.95 + (Math.random() - 0.5) * 0.08;
            const launchR = 16 + Math.random() * 8;
            const spd = isOmni ? 78 + Math.random() * 64 : 115 + Math.random() * 95;
            p.kind = i % 3 === 0 ? 'emerald_bubble' : 'spark';
            p.x = x + Math.cos(a) * launchR;
            p.y = y + Math.sin(a) * launchR;
            p.prevX = p.x;
            p.prevY = p.y;
            p.vx = Math.cos(a) * spd;
            p.vy = Math.sin(a) * spd;
            p.radius = p.kind === 'emerald_bubble' ? 2.1 + Math.random() * 1.4 : 1.6 + Math.random() * 1.2;
            p.maxRadius = p.radius;
            p.life = p.kind === 'emerald_bubble' ? 0.52 + Math.random() * 0.25 : 0.34 + Math.random() * 0.18;
            p.wobblePhase = Math.random() * Math.PI * 2;
            p.wobbleAmp = p.kind === 'emerald_bubble' ? 8 : 0;
            p.stretch = 1.35;
            p.color = i % 2 === 0 ? primary : secondary;
            p.secondaryColor = '#FFFFFF';
            p.alpha = 0.9;
        }
    }
    emitSonarBlip(x, y, kind) {
        const color = kind === 'hazard'
            ? '#FF5C8A'
            : kind === 'cache'
                ? '#FFD166'
                : kind === 'beacon'
                    ? '#C084FC'
                    : '#67E8F9';
        const secondary = kind === 'cache' ? '#2EE6A6' : kind === 'beacon' ? '#FDE68A' : '#E0FBFF';
        for (let rIdx = 0; rIdx < 2; rIdx++) {
            const ring = this.alloc();
            ring.kind = 'buoyancy_ring';
            ring.x = x;
            ring.y = y;
            ring.prevX = x;
            ring.prevY = y;
            ring.vx = 0;
            ring.vy = 0;
            ring.radius = 8 + rIdx * 5;
            ring.maxRadius = kind === 'current' ? 54 + rIdx * 18 : 42 + rIdx * 16;
            ring.life = 0.48 + rIdx * 0.16;
            ring.wobblePhase = 0;
            ring.wobbleAmp = 0;
            ring.color = rIdx === 0 ? color : secondary;
            ring.secondaryColor = '#FFFFFF';
            ring.alpha = rIdx === 0 ? 0.95 : 0.6;
        }
        const sparkCount = kind === 'cache' || kind === 'beacon' ? 10 : 6;
        for (let i = 0; i < sparkCount; i++) {
            const p = this.alloc();
            p.kind = kind === 'cache' || kind === 'beacon' ? 'emerald_bubble' : 'spark';
            const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
            const spd = 28 + Math.random() * 68;
            p.x = x;
            p.y = y;
            p.prevX = x;
            p.prevY = y;
            p.vx = Math.cos(angle) * spd;
            p.vy = Math.sin(angle) * spd - (kind === 'cache' || kind === 'beacon' ? 18 : 0);
            p.radius = kind === 'cache' || kind === 'beacon' ? 2.4 + Math.random() * 1.8 : 1.5 + Math.random() * 1.2;
            p.maxRadius = p.radius;
            p.life = kind === 'cache' || kind === 'beacon' ? 0.65 + Math.random() * 0.35 : 0.28 + Math.random() * 0.2;
            p.wobblePhase = Math.random() * Math.PI * 2;
            p.wobbleAmp = kind === 'cache' || kind === 'beacon' ? 12 : 0;
            p.stretch = 1.1;
            p.color = i % 2 === 0 ? color : secondary;
            p.secondaryColor = '#FFFFFF';
            p.alpha = 0.92;
        }
    }
    emitBeaconDecrypt(x, y, freq) {
        const primary = freq === 'low' ? '#F59E0B' : '#C084FC';
        const secondary = freq === 'low' ? '#FDE68A' : '#67E8F9';
        for (let rIdx = 0; rIdx < 3; rIdx++) {
            const ring = this.alloc();
            ring.kind = 'buoyancy_ring';
            ring.x = x;
            ring.y = y;
            ring.prevX = x;
            ring.prevY = y;
            ring.vx = 0;
            ring.vy = 0;
            ring.radius = 10 + rIdx * 6;
            ring.maxRadius = 48 + rIdx * 20;
            ring.life = 0.45 + rIdx * 0.14;
            ring.wobblePhase = 0;
            ring.wobbleAmp = 0;
            ring.color = rIdx === 0 ? secondary : primary;
            ring.secondaryColor = '#FFFFFF';
            ring.alpha = 0.95 - rIdx * 0.18;
        }
        for (let i = 0; i < 14; i++) {
            const p = this.alloc();
            p.kind = i % 2 === 0 ? 'emerald_bubble' : 'spark';
            const angle = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
            const spd = 42 + Math.random() * 92;
            p.x = x;
            p.y = y;
            p.prevX = x;
            p.prevY = y;
            p.vx = Math.cos(angle) * spd;
            p.vy = Math.sin(angle) * spd - 20;
            p.radius = i % 2 === 0 ? 2.4 + Math.random() * 1.8 : 1.8 + Math.random() * 1.3;
            p.maxRadius = p.radius;
            p.life = 0.55 + Math.random() * 0.35;
            p.wobblePhase = Math.random() * Math.PI * 2;
            p.wobbleAmp = i % 2 === 0 ? 12 : 0;
            p.stretch = 1.15;
            p.color = i % 2 === 0 ? primary : secondary;
            p.secondaryColor = '#FFFFFF';
            p.alpha = 0.96;
        }
        for (let i = 0; i < 3; i++) {
            const bolt = this.alloc();
            bolt.kind = 'arc_bolt';
            bolt.x = x;
            bolt.y = y;
            const a = (i / 3) * Math.PI * 2 + Math.random() * 0.5;
            const reach = 24 + Math.random() * 18;
            bolt.prevX = x + Math.cos(a) * reach;
            bolt.prevY = y + Math.sin(a) * reach;
            bolt.vx = 0;
            bolt.vy = 0;
            bolt.radius = 1.9;
            bolt.maxRadius = reach;
            bolt.life = 0.22 + Math.random() * 0.1;
            bolt.angle = a;
            bolt.color = secondary;
            bolt.secondaryColor = '#FFFFFF';
            bolt.alpha = 0.95;
        }
    }
    emitEncryptedHint(x, y, freq) {
        const color = freq === 'low' ? '#F59E0B' : '#C084FC';
        const ring = this.alloc();
        ring.kind = 'buoyancy_ring';
        ring.x = x;
        ring.y = y;
        ring.prevX = x;
        ring.prevY = y;
        ring.vx = 0;
        ring.vy = 0;
        ring.radius = 10;
        ring.maxRadius = 36;
        ring.life = 0.36;
        ring.wobblePhase = 0;
        ring.wobbleAmp = 0;
        ring.color = color;
        ring.secondaryColor = '#FFFFFF';
        ring.alpha = 0.72;
        for (let i = 0; i < 5; i++) {
            const p = this.alloc();
            p.kind = 'spark';
            const angle = (i / 5) * Math.PI * 2 + Math.random() * 0.4;
            const spd = 28 + Math.random() * 44;
            p.x = x;
            p.y = y;
            p.prevX = x;
            p.prevY = y;
            p.vx = Math.cos(angle) * spd;
            p.vy = Math.sin(angle) * spd;
            p.radius = 1.4 + Math.random() * 1.1;
            p.maxRadius = p.radius;
            p.life = 0.24 + Math.random() * 0.14;
            p.wobblePhase = 0;
            p.wobbleAmp = 0;
            p.stretch = 1.05;
            p.color = color;
            p.secondaryColor = '#FFFFFF';
            p.alpha = 0.85;
        }
    }
    emitShieldDeflect(x, y) {
        for (let rIdx = 0; rIdx < 2; rIdx++) {
            const ring = this.alloc();
            ring.kind = 'buoyancy_ring';
            ring.x = x;
            ring.y = y;
            ring.prevX = x;
            ring.prevY = y;
            ring.vx = 0;
            ring.vy = 0;
            ring.radius = 22 + rIdx * 8;
            ring.maxRadius = 66 + rIdx * 24;
            ring.life = 0.42 + rIdx * 0.14;
            ring.wobblePhase = 0;
            ring.wobbleAmp = 0;
            ring.color = rIdx === 0 ? '#67E8F9' : '#E0FBFF';
            ring.secondaryColor = '#FFFFFF';
            ring.alpha = rIdx === 0 ? 0.95 : 0.65;
        }
        const sparkCount = Math.max(8, Math.round(14 * this.config.sparkIntensity));
        for (let i = 0; i < sparkCount; i++) {
            const p = this.alloc();
            p.kind = 'spark';
            const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
            const speed = 95 + Math.random() * 145;
            p.x = x + Math.cos(angle) * 14;
            p.y = y + Math.sin(angle) * 14;
            p.prevX = p.x;
            p.prevY = p.y;
            p.vx = Math.cos(angle) * speed;
            p.vy = Math.sin(angle) * speed;
            p.radius = 1.8 + Math.random() * 1.8;
            p.maxRadius = p.radius;
            p.life = 0.26 + Math.random() * 0.22;
            p.wobblePhase = 0;
            p.wobbleAmp = 0;
            p.stretch = Math.max(1.0, this.config.trailLength);
            p.color = i % 2 === 0 ? '#38BDF8' : '#A5F3FC';
            p.secondaryColor = '#FFFFFF';
            p.alpha = 0.98;
        }
        for (let i = 0; i < 4; i++) {
            const bolt = this.alloc();
            bolt.kind = 'arc_bolt';
            bolt.x = x;
            bolt.y = y;
            const a = (i / 4) * Math.PI * 2 + Math.random() * 0.5;
            const reach = 28 + Math.random() * 20;
            bolt.prevX = x + Math.cos(a) * reach;
            bolt.prevY = y + Math.sin(a) * reach;
            bolt.vx = 0;
            bolt.vy = 0;
            bolt.radius = 2.0;
            bolt.maxRadius = reach;
            bolt.life = 0.2 + Math.random() * 0.1;
            bolt.angle = a;
            bolt.color = '#67E8F9';
            bolt.secondaryColor = '#FFFFFF';
            bolt.alpha = 0.95;
        }
    }
    emitShieldRecharge(x, y) {
        for (let rIdx = 0; rIdx < 2; rIdx++) {
            const ring = this.alloc();
            ring.kind = 'buoyancy_ring';
            ring.x = x;
            ring.y = y;
            ring.prevX = x;
            ring.prevY = y;
            ring.vx = 0;
            ring.vy = 0;
            ring.radius = 16 + rIdx * 6;
            ring.maxRadius = 48 + rIdx * 16;
            ring.life = 0.45 + rIdx * 0.14;
            ring.wobblePhase = 0;
            ring.wobbleAmp = 0;
            ring.color = rIdx === 0 ? '#38BDF8' : '#2EE6A6';
            ring.secondaryColor = '#FFFFFF';
            ring.alpha = 0.85;
        }
        for (let i = 0; i < 8; i++) {
            this.emitBubble(x + (Math.random() - 0.5) * 34, y + (Math.random() - 0.5) * 28, (Math.random() - 0.5) * 32, -48 - Math.random() * 40, 2.0 + Math.random() * 2.0, 0.75 + Math.random() * 0.45);
        }
    }
    emitEmergencyPurge(x, y, mode) {
        const primary = mode === 'cargo' ? '#FFD166' : '#67E8F9';
        const secondary = mode === 'cargo' ? '#FF6B6B' : '#E0FBFF';
        // 1. Explosive concentric blow-valve shockwave rings
        for (let rIdx = 0; rIdx < 3; rIdx++) {
            const ring = this.alloc();
            ring.kind = 'buoyancy_ring';
            ring.x = x;
            ring.y = y;
            ring.prevX = x;
            ring.prevY = y;
            ring.vx = 0;
            ring.vy = 0;
            ring.radius = 20 + rIdx * 8;
            ring.maxRadius = 78 + rIdx * 28;
            ring.life = 0.46 + rIdx * 0.14;
            ring.wobblePhase = 0;
            ring.wobbleAmp = 0;
            ring.color = rIdx === 0 ? secondary : primary;
            ring.secondaryColor = '#FFFFFF';
            ring.alpha = rIdx === 0 ? 0.96 : 0.72 - rIdx * 0.15;
        }
        // 2. High-pressure downward thruster-blow jets
        const jetCount = Math.max(14, Math.round(22 * Math.max(0.75, this.config.ventIntensity)));
        for (let i = 0; i < jetCount; i++) {
            const jet = this.alloc();
            jet.kind = 'ballast_jet';
            const spread = (Math.random() - 0.5) * 2;
            jet.x = x + spread * 22;
            jet.y = y + 14 + Math.random() * 10;
            jet.prevX = jet.x;
            jet.prevY = jet.y;
            jet.vx = spread * (75 + Math.random() * 95);
            jet.vy = 110 + Math.random() * 170;
            jet.radius = 2.6 + Math.random() * 2.4;
            jet.maxRadius = jet.radius * 1.9;
            jet.life = 0.42 + Math.random() * 0.28;
            jet.wobblePhase = Math.random() * Math.PI * 2;
            jet.wobbleAmp = 18;
            jet.stretch = Math.max(1.4, this.config.trailLength * 1.5);
            jet.angle = Math.atan2(jet.vy, jet.vx);
            jet.color = i % 3 === 0 ? secondary : primary;
            jet.secondaryColor = '#FFFFFF';
            jet.alpha = 0.94;
        }
        // 3. Dense bubble torrent billowing outward
        const bubbleCount = Math.max(12, Math.round(20 * this.config.bubbleDensity));
        for (let i = 0; i < bubbleCount; i++) {
            this.emitBubble(x + (Math.random() - 0.5) * 44, y + 8 + Math.random() * 26, (Math.random() - 0.5) * 120, 40 + Math.random() * 90, 2.2 + Math.random() * 3.4, 1.1 + Math.random() * 0.85);
        }
        // 4. Tumbling golden-brass heavy cargo weights dropping into the deep when jettisoning cargo
        if (mode === 'cargo') {
            for (let i = 0; i < 14; i++) {
                const p = this.alloc();
                p.kind = 'spark';
                const spread = (Math.random() - 0.5) * 2;
                p.x = x + spread * 18;
                p.y = y + 12 + Math.random() * 10;
                p.prevX = p.x;
                p.prevY = p.y;
                p.vx = spread * (60 + Math.random() * 90);
                p.vy = 140 + Math.random() * 165;
                p.radius = 2.8 + Math.random() * 2.0;
                p.maxRadius = p.radius;
                p.life = 0.55 + Math.random() * 0.35;
                p.wobblePhase = Math.random() * Math.PI * 2;
                p.wobbleAmp = 8;
                p.stretch = 1.25;
                p.color = i % 2 === 0 ? '#FFD166' : '#F59E0B';
                p.secondaryColor = '#FFF8DC';
                p.alpha = 1;
            }
        }
    }
    emitVentPlume(x, y, telegraph) {
        const p = this.alloc();
        p.kind = 'steam';
        p.x = x + (Math.random() - 0.5) * 26;
        p.y = y - 4;
        p.prevX = p.x;
        p.prevY = p.y;
        p.vx = (Math.random() - 0.5) * (telegraph ? 18 : 34);
        p.vy = telegraph ? -(65 + Math.random() * 55) : -(220 + Math.random() * 130);
        p.radius = telegraph ? 2.5 + Math.random() * 2.2 : 4.5 + Math.random() * 4.5;
        p.maxRadius = p.radius * 1.9;
        p.life = telegraph ? 0.55 : 0.72;
        p.wobblePhase = Math.random() * Math.PI * 2;
        p.wobbleAmp = telegraph ? 12 : 24;
        p.color = telegraph ? '#FF9F43' : '#FFE3B3';
        p.secondaryColor = '#FFFFFF';
        p.alpha = telegraph ? 0.8 : 0.78;
    }
    /**
     * Live visual showcase burst triggered from the Particle FX customization drawer.
     */
    emitPreviewBurst(channel, cx, cy, surfaceY) {
        if (channel === 'bubbles' || channel === 'all') {
            const n = Math.max(6, Math.round(14 * this.config.bubbleDensity));
            for (let i = 0; i < n; i++) {
                this.emitBubble(cx + (Math.random() - 0.5) * 140, cy + (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 35, -(55 + Math.random() * 65), 2.2 + Math.random() * 3.4, 1.4 + Math.random() * 0.9);
            }
            this.emitWaterSplash(cx, surfaceY, 0.72);
        }
        if (channel === 'vent' || channel === 'all') {
            this.emitBuoyancyStateBurst(cx - 24, cy + 12, 'floating');
            for (let i = 0; i < 4; i++) {
                this.emitBallastVent(cx - 24, cy + 12, 24, -1, 0, -20);
            }
            this.emitBallastVent(cx + 38, cy + 18, 24, 1, 0, 20);
        }
        if (channel === 'sparks' || channel === 'all') {
            this.emitHazardSparks(cx + 12, cy - 12, 'mine', 1.15);
        }
    }
    update(dt, waterSurfaceY) {
        const clampedDt = Math.min(dt, 0.05);
        for (let i = 0; i < this.items.length; i++) {
            const p = this.items[i];
            if (!p.active)
                continue;
            p.age += clampedDt;
            if (p.age >= p.life) {
                p.active = false;
                continue;
            }
            p.prevX = p.x;
            p.prevY = p.y;
            const t = p.age / p.life;
            switch (p.kind) {
                case 'bubble':
                case 'emerald_bubble': {
                    p.vy -= 74 * clampedDt; // buoyant rise
                    p.vx *= Math.exp(-2.2 * clampedDt);
                    p.x += (p.vx + Math.sin(p.age * 7.2 + p.wobblePhase) * p.wobbleAmp) * clampedDt;
                    p.y += p.vy * clampedDt;
                    // Hydrodynamic oblate deformation proportional to upward speed
                    p.stretch = 1 + Math.min(0.28, Math.abs(p.vy) / 520);
                    if (p.y <= waterSurfaceY + 2) {
                        const popX = p.x;
                        const popR = p.radius;
                        p.active = false;
                        if (popR >= 2.1 && Math.random() < 0.75) {
                            this.emitPopRing(popX, waterSurfaceY + 1, popR);
                        }
                    }
                    break;
                }
                case 'sizzle_bubble': {
                    p.vy -= 56 * clampedDt;
                    p.vx *= Math.exp(-3.4 * clampedDt);
                    p.x += (p.vx + Math.sin(p.age * 11 + p.wobblePhase) * p.wobbleAmp) * clampedDt;
                    p.y += p.vy * clampedDt;
                    if (p.y <= waterSurfaceY + 2) {
                        p.active = false;
                    }
                    break;
                }
                case 'ballast_jet': {
                    p.vy -= (p.vy < 0 ? 48 : -16) * clampedDt;
                    p.vx *= Math.exp(-3.6 * clampedDt);
                    p.vy *= Math.exp(-2.1 * clampedDt);
                    p.x += (p.vx + Math.sin(p.age * 13 + p.wobblePhase) * p.wobbleAmp) * clampedDt;
                    p.y += p.vy * clampedDt;
                    p.angle = Math.atan2(p.vy, p.vx);
                    p.radius = p.radius + (p.maxRadius - p.radius) * Math.min(1, clampedDt * 4.5);
                    if (p.y <= waterSurfaceY + 2) {
                        p.active = false;
                    }
                    break;
                }
                case 'flood_mist': {
                    p.vy -= 16 * clampedDt;
                    p.vx *= Math.exp(-3.1 * clampedDt);
                    p.angle += p.spin * clampedDt;
                    p.x += (p.vx + Math.sin(p.age * 9 + p.wobblePhase) * p.wobbleAmp) * clampedDt;
                    p.y += p.vy * clampedDt;
                    p.radius = p.radius + (p.maxRadius - p.radius) * Math.min(1, clampedDt * 3.8);
                    if (p.y <= waterSurfaceY + 2) {
                        p.active = false;
                    }
                    break;
                }
                case 'splash_drop': {
                    p.vy += 490 * clampedDt; // ballistic gravity arc above water
                    p.x += p.vx * clampedDt;
                    p.y += p.vy * clampedDt;
                    if (p.vy > 0 && p.y > waterSurfaceY + 8) {
                        p.active = false;
                    }
                    break;
                }
                case 'surface_ripple':
                case 'pop_ring':
                case 'buoyancy_ring': {
                    p.radius = p.radius + (p.maxRadius - p.radius) * Math.min(1, clampedDt * 7.5);
                    break;
                }
                case 'spark': {
                    const drag = this.config.sparkStyle === 'ember' ? 2.4 : 4.2;
                    p.vx *= Math.exp(-drag * clampedDt);
                    p.vy *= Math.exp(-drag * clampedDt);
                    if (this.config.sparkStyle === 'ember') {
                        p.vy -= 36 * clampedDt; // warm embers buoyantly float upward
                        p.x += (p.vx + Math.sin(p.age * 10 + p.wobblePhase) * p.wobbleAmp) * clampedDt;
                    }
                    else {
                        p.x += p.vx * clampedDt;
                    }
                    p.y += p.vy * clampedDt;
                    // Quenching underwater spark sheds fine sizzle bubbles
                    if (p.y > waterSurfaceY + 8 && t < 0.65 && Math.random() < clampedDt * 4.5 * this.config.bubbleDensity) {
                        this.emitSizzleBubble(p.x, p.y);
                    }
                    break;
                }
                case 'arc_bolt': {
                    // Stationary electric arc with jittered alpha flicker handled in renderer
                    break;
                }
                case 'steam': {
                    p.x += (p.vx + Math.sin(p.age * 11 + p.wobblePhase) * p.wobbleAmp) * clampedDt;
                    p.y += p.vy * clampedDt;
                    p.radius = p.radius + (p.maxRadius - p.radius) * Math.min(1, clampedDt * 3);
                    p.alpha = (1 - t) * 0.78;
                    break;
                }
            }
        }
    }
}

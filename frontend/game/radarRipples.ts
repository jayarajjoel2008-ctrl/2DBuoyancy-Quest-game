import { BeaconFrequency, SonarFrequency, SonarPulseState } from './types';

export type RadarRippleKind =
  | 'radar_ring'
  | 'directional_ripple'
  | 'origin_flash'
  | 'contact_echo'
  | 'hazard_flash';

export type RadarRippleTone =
  | 'wide'
  | 'low'
  | 'high'
  | 'hazard'
  | 'cache'
  | 'current'
  | 'beacon'
  | 'hint'
  | 'structure';

export type HolographicEchoShape = 'circle' | 'hex' | 'diamond' | 'rect' | 'ring';

export interface HolographicEcho {
  id: number;
  x: number;
  y: number;
  originX: number;
  originY: number;
  shape: HolographicEchoShape;
  radius: number;
  w: number;
  h: number;
  angle: number;
  tone: RadarRippleTone;
  frequency: SonarFrequency;
  label: string;
  distanceMeters: number;
  age: number;
  duration: number;
  alpha: number;
  flicker: number;
  echoWaveCount: number;
  isHiddenContact: boolean;
}

export interface RadarRippleRing {
  id: number;
  kind: RadarRippleKind;
  tone: RadarRippleTone;
  x: number;
  y: number;
  radius: number;
  startRadius: number;
  maxRadius: number;
  speed: number;
  delay: number; // seconds before expansion begins
  age: number; // active elapsed seconds after delay
  duration: number; // total active lifetime in seconds
  alpha: number; // 0..1 computed opacity
  angle: number; // beam center bearing (radians)
  halfArc: number; // Math.PI for full 360° ring, < Math.PI for directional sector crest
  ringIndex: number; // 0 = lead crest, 1 = harmonic echo, 2 = tertiary resonance
  lineWidth: number;
  glowStrength: number; // 0..1 multiplier for additive halo intensity
}

export const MAX_RADAR_RIPPLES = 64;
export const MAX_HOLOGRAPHIC_ECHOES = 36;

let nextRippleId = 1;

function allocRippleId(): number {
  const id = nextRippleId;
  nextRippleId += 1;
  return id;
}

export interface SonarDistortionBand {
  innerRadius: number;
  outerRadius: number;
  scaleFactor: number;
  alpha: number;
  startAngle: number;
  endAngle: number;
  isCrest: boolean;
}

/**
 * Computes concentric radial optical refraction bands riding along the active
 * sonar wavefront for real-time canvas radial ripple distortion.
 */
export function computeSonarDistortionBands(sonar: SonarPulseState): SonarDistortionBand[] {
  if (!sonar.active || sonar.radius <= 18 || sonar.alpha <= 0.02) {
    return [];
  }

  const isOmni = sonar.halfArc >= Math.PI - 0.01 || sonar.frequency === 'wide';
  const startAngle = isOmni ? 0 : sonar.angle - sonar.halfArc;
  const endAngle = isOmni ? Math.PI * 2 : sonar.angle + sonar.halfArc;
  const ampScale = sonar.frequency === 'low' ? 1.15 : sonar.frequency === 'high' ? 0.92 : 1.0;

  const bands: SonarDistortionBand[] = [];

  // Primary expanding refraction crest right at the leading wavefront
  const outerR1 = sonar.radius + 4;
  const innerR1 = Math.max(8, sonar.radius - 32);
  if (outerR1 > innerR1 + 4) {
    bands.push({
      innerRadius: innerR1,
      outerRadius: outerR1,
      scaleFactor: 1 + 0.024 * ampScale * sonar.alpha,
      alpha: Math.min(0.92, 0.78 * sonar.alpha + 0.14),
      startAngle,
      endAngle,
      isCrest: true,
    });
  }

  // Secondary counter-refraction trough trailing behind the primary wavefront
  if (sonar.radius > 54) {
    const outerR2 = Math.max(12, sonar.radius - 34);
    const innerR2 = Math.max(8, sonar.radius - 68);
    if (outerR2 > innerR2 + 4) {
      bands.push({
        innerRadius: innerR2,
        outerRadius: outerR2,
        scaleFactor: 1 - 0.016 * ampScale * sonar.alpha,
        alpha: Math.min(0.75, 0.58 * sonar.alpha),
        startAngle,
        endAngle,
        isCrest: false,
      });
    }
  }

  return bands;
}

/**
 * Pure radial harmonic modulation along an expanding sonar wavefront.
 * Low-band pulses emit broad smooth harmonic lobes; high-band pulses emit crisp fine ripples;
 * wide omni pulses emit a balanced 10-lobe scanning undulation.
 */
export function sampleHarmonicRippleRadius(
  baseRadius: number,
  theta: number,
  frequency: SonarFrequency,
  phase: number,
  ringIndex = 0
): number {
  if (baseRadius <= 4) return Math.max(0, baseRadius);
  const scale = Math.min(1, baseRadius / 120);
  const lobes = frequency === 'high' ? 18 : frequency === 'low' ? 6 : 10;
  const ringDamp = ringIndex === 0 ? 1 : ringIndex === 1 ? 0.82 : 0.66;
  const amp = (frequency === 'high' ? 3.8 : frequency === 'low' ? 6.4 : 4.8) * scale * ringDamp;
  const phaseShift = ringIndex * 1.15;
  const primary = Math.sin(theta * lobes + phase * 6.5 + phaseShift);
  const overtone = Math.sin(theta * (lobes * 2) - phase * 10.5 - phaseShift * 0.7) * 0.34;
  return Math.max(1, baseRadius + (primary + overtone) * amp);
}

/**
 * Spawns a synchronized multi-ring expanding radar & glowing ripple burst
 * when a sonar pulse (omni or directional) is triggered.
 */
export function spawnSonarRadarBurst(
  ripples: RadarRippleRing[],
  params: {
    x: number;
    y: number;
    frequency: SonarFrequency;
    angle: number;
    halfArc: number;
    maxRadius: number;
    speed: number;
  }
): void {
  const { x, y, frequency, angle, halfArc, maxRadius, speed } = params;
  const isOmni = frequency === 'wide' || halfArc >= Math.PI - 0.01;
  const baseDuration = Math.max(0.55, maxRadius / Math.max(120, speed));

  // 1. Origin transducer flash halo (immediate luminous pulse at the submarine emitter)
  ripples.push({
    id: allocRippleId(),
    kind: 'origin_flash',
    tone: frequency,
    x,
    y,
    radius: 16,
    startRadius: 16,
    maxRadius: isOmni ? 84 : 96,
    speed: 220,
    delay: 0,
    age: 0,
    duration: 0.42,
    alpha: 1,
    angle,
    halfArc: Math.PI,
    ringIndex: 0,
    lineWidth: 3.4,
    glowStrength: 1,
  });

  if (isOmni) {
    // Full 360° Omni Pulse: 3 staggered luminous concentric radar rings
    const omniConfigs = [
      { delay: 0, speedMul: 1.0, radiusMul: 1.02, lw: 3.2, glow: 1.0 },
      { delay: 0.09, speedMul: 0.92, radiusMul: 0.9, lw: 2.3, glow: 0.78 },
      { delay: 0.19, speedMul: 0.84, radiusMul: 0.76, lw: 1.6, glow: 0.58 },
    ];
    for (let i = 0; i < omniConfigs.length; i++) {
      const cfg = omniConfigs[i];
      const targetR = maxRadius * cfg.radiusMul;
      const ringSpeed = speed * cfg.speedMul;
      ripples.push({
        id: allocRippleId(),
        kind: 'radar_ring',
        tone: 'wide',
        x,
        y,
        radius: 14,
        startRadius: 14,
        maxRadius: targetR,
        speed: ringSpeed,
        delay: cfg.delay,
        age: 0,
        duration: Math.max(0.5, targetR / Math.max(100, ringSpeed)),
        alpha: cfg.delay === 0 ? 1 : 0,
        angle,
        halfArc: Math.PI,
        ringIndex: i,
        lineWidth: cfg.lw,
        glowStrength: cfg.glow,
      });
    }
  } else {
    // Directional Sweeping Pulse:
    // (A) 2 full-360° tactical expanding radar rings radiating cleanly from the pod
    const radarRingConfigs = [
      { delay: 0, radiusMul: 0.62, speedMul: 0.86, lw: 2.4, glow: 0.88 },
      { delay: 0.14, radiusMul: 0.46, speedMul: 0.76, lw: 1.6, glow: 0.6 },
    ];
    for (let i = 0; i < radarRingConfigs.length; i++) {
      const cfg = radarRingConfigs[i];
      const targetR = maxRadius * cfg.radiusMul;
      const ringSpeed = speed * cfg.speedMul;
      ripples.push({
        id: allocRippleId(),
        kind: 'radar_ring',
        tone: frequency,
        x,
        y,
        radius: 16,
        startRadius: 16,
        maxRadius: targetR,
        speed: ringSpeed,
        delay: cfg.delay,
        age: 0,
        duration: Math.max(0.55, targetR / Math.max(100, ringSpeed)),
        alpha: cfg.delay === 0 ? 1 : 0,
        angle,
        halfArc: Math.PI,
        ringIndex: i,
        lineWidth: cfg.lw,
        glowStrength: cfg.glow,
      });
    }

    // (B) 3 staggered glowing directional sector ripple crests riding downrange inside the cone
    const sectorRippleConfigs = [
      { delay: 0, radiusMul: 1.04, speedMul: 1.02, arcMul: 1.0, lw: 3.6, glow: 1.0 },
      { delay: 0.085, radiusMul: 0.94, speedMul: 0.94, arcMul: 1.03, lw: 2.5, glow: 0.82 },
      { delay: 0.175, radiusMul: 0.82, speedMul: 0.86, arcMul: 1.06, lw: 1.8, glow: 0.62 },
    ];
    for (let i = 0; i < sectorRippleConfigs.length; i++) {
      const cfg = sectorRippleConfigs[i];
      const targetR = maxRadius * cfg.radiusMul;
      const ringSpeed = speed * cfg.speedMul;
      ripples.push({
        id: allocRippleId(),
        kind: 'directional_ripple',
        tone: frequency,
        x,
        y,
        radius: 18,
        startRadius: 18,
        maxRadius: targetR,
        speed: ringSpeed,
        delay: cfg.delay,
        age: 0,
        duration: Math.max(baseDuration * 0.72, targetR / Math.max(100, ringSpeed)),
        alpha: cfg.delay === 0 ? 1 : 0,
        angle,
        halfArc: Math.min(Math.PI, halfArc * cfg.arcMul),
        ringIndex: i,
        lineWidth: cfg.lw,
        glowStrength: cfg.glow,
      });
    }
  }

  trimRadarRipples(ripples);
}

/**
 * Spawns dual concentric glowing echo ripples radiating outward from a hidden
 * contact, secret cache, current, or encrypted beacon struck by the sonar wave.
 */
export function spawnSonarContactEcho(
  ripples: RadarRippleRing[],
  x: number,
  y: number,
  tone: 'hazard' | 'cache' | 'current' | 'beacon' | 'hint',
  beaconFrequency?: BeaconFrequency
): void {
  const resolvedTone: RadarRippleTone =
    tone === 'beacon' && beaconFrequency ? beaconFrequency : tone;

  const isMajor = tone === 'beacon' || tone === 'cache';
  const primaryMaxR = isMajor ? 74 : tone === 'hint' ? 54 : 62;
  const secondaryMaxR = isMajor ? 52 : 42;

  ripples.push({
    id: allocRippleId(),
    kind: 'contact_echo',
    tone: resolvedTone,
    x,
    y,
    radius: 8,
    startRadius: 8,
    maxRadius: primaryMaxR,
    speed: primaryMaxR / 0.58,
    delay: 0,
    age: 0,
    duration: 0.58,
    alpha: 1,
    angle: 0,
    halfArc: Math.PI,
    ringIndex: 0,
    lineWidth: isMajor ? 2.8 : 2.2,
    glowStrength: isMajor ? 1.0 : 0.85,
  });

  ripples.push({
    id: allocRippleId(),
    kind: 'contact_echo',
    tone: resolvedTone,
    x,
    y,
    radius: 6,
    startRadius: 6,
    maxRadius: secondaryMaxR,
    speed: secondaryMaxR / 0.52,
    delay: 0.1,
    age: 0,
    duration: 0.52,
    alpha: 0,
    angle: 0,
    halfArc: Math.PI,
    ringIndex: 1,
    lineWidth: 1.6,
    glowStrength: 0.65,
  });

  trimRadarRipples(ripples);
}

/**
 * Spawns a high-contrast sonar echo flash animation (core impact strobe bloom +
 * expanding warning shockwave ring) on a detected marine hazard such as a mine,
 * thermal vent, or spike strip.
 */
export function spawnHazardEchoFlash(
  ripples: RadarRippleRing[],
  x: number,
  y: number,
  hazardRadius = 22,
  isHiddenHazard = false
): void {
  const baseR = Math.max(14, hazardRadius);
  const primaryMaxR = baseR * (isHiddenHazard ? 2.6 : 2.25);
  const secondaryMaxR = baseR * (isHiddenHazard ? 3.15 : 2.75);

  // 1. Immediate luminous hazard impact strobe & flare burst
  ripples.push({
    id: allocRippleId(),
    kind: 'hazard_flash',
    tone: 'hazard',
    x,
    y,
    radius: baseR * 0.45,
    startRadius: baseR * 0.45,
    maxRadius: primaryMaxR,
    speed: primaryMaxR / 0.48,
    delay: 0,
    age: 0,
    duration: 0.48,
    alpha: 1,
    angle: 0,
    halfArc: Math.PI,
    ringIndex: 0,
    lineWidth: isHiddenHazard ? 3.2 : 2.6,
    glowStrength: isHiddenHazard ? 1.0 : 0.84,
  });

  // 2. Staggered secondary chromatic warning shockwave ring
  ripples.push({
    id: allocRippleId(),
    kind: 'hazard_flash',
    tone: 'hazard',
    x,
    y,
    radius: baseR * 0.55,
    startRadius: baseR * 0.55,
    maxRadius: secondaryMaxR,
    speed: secondaryMaxR / 0.56,
    delay: 0.065,
    age: 0,
    duration: 0.56,
    alpha: 0,
    angle: Math.PI * 0.25,
    halfArc: Math.PI,
    ringIndex: 1,
    lineWidth: 2.0,
    glowStrength: isHiddenHazard ? 0.88 : 0.72,
  });

  trimRadarRipples(ripples);
}

/**
 * Spawns a glowing holographic echo projection when an active sonar pulse sweeps
 * over a submerged object, hazard, cache, beacon, or structural fixture.
 */
export function spawnHolographicEcho(
  echoes: HolographicEcho[],
  params: {
    x: number;
    y: number;
    originX: number;
    originY: number;
    shape: HolographicEchoShape;
    radius?: number;
    w?: number;
    h?: number;
    angle?: number;
    tone: RadarRippleTone;
    frequency: SonarFrequency;
    label: string;
    duration?: number;
    echoWaveCount?: number;
    isHiddenContact?: boolean;
  }
): HolographicEcho {
  const distPx = Math.hypot(params.x - params.originX, params.y - params.originY);
  const distanceMeters = Math.max(1, Math.round(distPx * 0.14));
  const isHidden = params.isHiddenContact ?? false;
  const duration = params.duration ?? (isHidden ? 2.35 : 1.75);
  const echo: HolographicEcho = {
    id: allocRippleId(),
    x: params.x,
    y: params.y,
    originX: params.originX,
    originY: params.originY,
    shape: params.shape,
    radius: Math.max(12, params.radius ?? 24),
    w: Math.max(16, params.w ?? (params.radius ?? 24) * 2),
    h: Math.max(16, params.h ?? (params.radius ?? 24) * 2),
    angle: params.angle ?? 0,
    tone: params.tone,
    frequency: params.frequency,
    label: params.label,
    distanceMeters,
    age: 0,
    duration,
    alpha: 1,
    flicker: 1,
    echoWaveCount: params.echoWaveCount ?? (isHidden ? 3 : 2),
    isHiddenContact: isHidden,
  };
  echoes.push(echo);
  if (echoes.length > MAX_HOLOGRAPHIC_ECHOES) {
    echoes.splice(0, echoes.length - MAX_HOLOGRAPHIC_ECHOES);
  }
  return echo;
}

/**
 * Advances active holographic echoes deterministically by dt with crisp bloom-in,
 * high-frequency holographic shimmer, and graceful decay.
 */
export function stepHolographicEchoes(echoes: HolographicEcho[], dt: number): void {
  if (dt <= 0 || echoes.length === 0) return;

  let writeIdx = 0;
  for (let i = 0; i < echoes.length; i++) {
    const e = echoes[i];
    e.age += dt;
    if (e.age >= e.duration) {
      continue;
    }
    const progress = Math.min(1, e.age / Math.max(0.05, e.duration));
    const fadeIn = Math.min(1, progress / 0.08);
    const fadeOut = Math.pow(1 - progress, 1.35);
    e.alpha = fadeIn * fadeOut;
    // Subtle deterministic holographic scan flicker
    const shimmer = 0.5 + 0.5 * Math.sin(e.age * 28 + e.id * 1.7);
    const microGlitch = Math.sin(e.age * 67 + e.id * 3.1) > 0.92 ? 0.72 : 1.0;
    e.flicker = (0.82 + 0.18 * shimmer) * microGlitch;
    echoes[writeIdx++] = e;
  }
  echoes.length = writeIdx;
}

/**
 * Advances all active sonar radar rings & echo ripples deterministically by dt,
 * using an acoustic ease-out expansion curve and smooth quadratic fadeout.
 */
export function stepRadarRipples(ripples: RadarRippleRing[], dt: number): void {
  if (dt <= 0 || ripples.length === 0) return;

  let writeIdx = 0;
  for (let i = 0; i < ripples.length; i++) {
    const r = ripples[i];
    let activeDt = dt;
    if (r.delay > 0) {
      if (activeDt <= r.delay) {
        r.delay -= activeDt;
        r.alpha = 0;
        ripples[writeIdx++] = r;
        continue;
      }
      activeDt -= r.delay;
      r.delay = 0;
    }

    r.age += activeDt;
    if (r.age >= r.duration) {
      continue;
    }

    const progress = Math.min(1, r.age / Math.max(0.01, r.duration));
    // Acoustic propagation curve: crisp initial launch, smooth fluid deceleration
    const eased =
      r.kind === 'directional_ripple'
        ? 1 - Math.pow(1 - progress, 1.45)
        : 1 - Math.pow(1 - progress, 1.85);
    r.radius = r.startRadius + (r.maxRadius - r.startRadius) * eased;

    // Quick fade-in over first 6% of life (snappier 4% for flashes), graceful glowing decay toward max radius
    const fadeIn = Math.min(1, progress / (r.kind === 'hazard_flash' ? 0.04 : 0.06));
    const fadeOut = Math.pow(
      1 - progress,
      r.kind === 'origin_flash' ? 1.8 : r.kind === 'hazard_flash' ? 1.55 : 1.35
    );
    r.alpha = fadeIn * fadeOut;

    ripples[writeIdx++] = r;
  }
  ripples.length = writeIdx;
}

function trimRadarRipples(ripples: RadarRippleRing[]): void {
  if (ripples.length > MAX_RADAR_RIPPLES) {
    ripples.splice(0, ripples.length - MAX_RADAR_RIPPLES);
  }
}

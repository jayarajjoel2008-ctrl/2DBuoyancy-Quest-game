export type PressureZoneId = 'surface' | 'pelagic' | 'twilight' | 'abyssal';

export type HullShockwaveKind = 'hull_damage' | 'shield_impact' | 'pressure_impact';

export interface HullStressShockwave {
  id: number;
  kind: HullShockwaveKind;
  x: number;
  y: number;
  radius: number;
  startRadius: number;
  maxRadius: number;
  age: number;
  duration: number;
  intensity: number;
  alpha: number;
  bandWidth: number;
  distortionPx: number;
  chromaticBoostPx: number;
}

export const MAX_HULL_SHOCKWAVES = 12;

let nextShockwaveId = 1;

export function spawnHullStressShockwave(
  shockwaves: HullStressShockwave[],
  params: {
    kind: HullShockwaveKind;
    x: number;
    y: number;
    intensity?: number;
  }
): HullStressShockwave {
  const intensity = clamp(params.intensity ?? 1, 0.2, 1.3);
  const isHull = params.kind === 'hull_damage';
  const isShield = params.kind === 'shield_impact';

  const startRadius = isHull ? 18 : 14;
  const maxRadius = (isHull ? 390 : isShield ? 280 : 230) * (0.85 + intensity * 0.22);
  const duration = isHull ? 0.64 : isShield ? 0.48 : 0.44;
  const bandWidth = isHull ? 54 : isShield ? 42 : 34;
  const distortionPx = (isHull ? 14 : isShield ? 10 : 8.5) * intensity;
  const chromaticBoostPx = (isHull ? 7.5 : isShield ? 4.8 : 4.0) * intensity;

  const wave: HullStressShockwave = {
    id: nextShockwaveId++,
    kind: params.kind,
    x: params.x,
    y: params.y,
    radius: startRadius,
    startRadius,
    maxRadius,
    age: 0,
    duration,
    intensity,
    alpha: 1,
    bandWidth,
    distortionPx,
    chromaticBoostPx,
  };

  shockwaves.push(wave);
  if (shockwaves.length > MAX_HULL_SHOCKWAVES) {
    shockwaves.splice(0, shockwaves.length - MAX_HULL_SHOCKWAVES);
  }
  return wave;
}

export function stepHullStressShockwaves(shockwaves: HullStressShockwave[], dt: number): void {
  if (dt <= 0 || shockwaves.length === 0) return;

  let writeIdx = 0;
  for (let i = 0; i < shockwaves.length; i++) {
    const sw = shockwaves[i];
    sw.age += dt;
    if (sw.age >= sw.duration) {
      continue;
    }
    const progress = Math.min(1, sw.age / Math.max(0.01, sw.duration));
    const eased = 1 - Math.pow(1 - progress, 2.25);
    sw.radius = sw.startRadius + (sw.maxRadius - sw.startRadius) * eased;

    const fadeIn = Math.min(1, progress / 0.045);
    const fadeOut = Math.pow(1 - progress, 1.45);
    sw.alpha = fadeIn * fadeOut;

    shockwaves[writeIdx++] = sw;
  }
  shockwaves.length = writeIdx;
}

export interface ImpactChromaticPulseResult {
  offsetPx: number;
  offsetX: number;
  offsetY: number;
  alpha: number;
}

/**
 * Computes dynamic, oscillating RGB chromatic aberration dispersion from active
 * hull stress shockwaves and transient impact pulses.
 */
export function computeImpactChromaticPulse(
  pressure: Pick<DepthPressureState, 'chromaticOffsetPx' | 'chromaticAlpha' | 'impactPulseStrength'>,
  shockwaves: readonly HullStressShockwave[],
  userFxScale: number,
  timeSec: number
): ImpactChromaticPulseResult {
  const fxScale = clamp(userFxScale, 0, 1);
  if (fxScale <= 0.001) {
    return { offsetPx: 0, offsetX: 0, offsetY: 0, alpha: 0 };
  }

  let shockOffset = 0;
  let shockAlpha = 0;
  for (let i = 0; i < shockwaves.length; i++) {
    const sw = shockwaves[i];
    const contrib = sw.chromaticBoostPx * sw.alpha * fxScale;
    shockOffset = Math.max(shockOffset, contrib);
    shockAlpha = Math.max(shockAlpha, sw.alpha * 0.42 * fxScale);
  }

  const pulsePower = clamp(pressure.impactPulseStrength, 0, 1);
  // High-frequency damped optical vibration during impact/hull damage pulses
  const strobe = pulsePower > 0.01 ? 1 + 0.32 * Math.sin(timeSec * 44) : 1;
  const rawOffset = (pressure.chromaticOffsetPx + shockOffset) * strobe;
  const offsetPx = Number(clamp(rawOffset, 0, 16).toFixed(2));

  const angle = pulsePower > 0.01 ? Math.sin(timeSec * 19) * 0.42 : 0.27;
  const offsetX = Number((offsetPx * Math.cos(angle)).toFixed(2));
  const offsetY = Number((offsetPx * Math.sin(angle) + offsetPx * 0.22).toFixed(2));
  const alpha = Number(clamp(Math.max(pressure.chromaticAlpha, shockAlpha), 0, 0.88).toFixed(3));

  return { offsetPx, offsetX, offsetY, alpha };
}

export interface PressureTelemetryInput {
  capsuleY: number;
  waterSurfaceY: number;
  worldHeight?: number;
  levelNumber?: number;
  localWaterDensity?: number; // 1.0 standard seawater, ~1.22 dense brine, ~0.85 aerated
  hullRatio?: number; // 0..1 remaining hull integrity
  hullPlatingTier?: number; // 0..3 drydock hull plating upgrade
  inLowVisibility?: boolean;
  userFxScale?: number; // 0..1 user preference for visual distortion/chromatic aberration
  creakPulse?: number; // 0..1 transient boost during an active hull-creak surge
  damageVignette?: number; // 0..1 impact trauma boost
  impactChromaticPulse?: number; // 0..1 transient high-pressure impact / hull damage pulse
  activeShockwaveStrength?: number; // 0..1 peak active hull stress shockwave intensity
}

export interface DepthPressureState {
  depthRatio: number; // 0 at surface, 1 at trench floor
  depthMeters: number; // simulated dive depth in meters
  pressureAtm: number; // hydrostatic atmospheric water pressure (1.0 ATM at surface)
  pressureZone: PressureZoneId;
  pressureIntensity: number; // 0..1 normalized environmental pressure drive
  hullCreakStress: number; // 0..1 structural hull stress (reduced by hull plating, raised by hull damage)
  // Visual distortion & chromatic aberration parameters (scaled by userFxScale)
  distortionStrength: number; // 0..1 overall visual effect strength
  barrelWarpPx: number; // horizontal underwater refraction wave amplitude in logical px
  waveFrequency: number; // spatial wave frequency across viewport height
  waveSpeed: number; // temporal undulation speed (rad/s)
  chromaticOffsetPx: number; // RGB lateral dispersion offset in logical px
  chromaticAlpha: number; // additive red/cyan edge fringe alpha
  edgeVignetteAlpha: number; // deep-sea crush vignette opacity
  microTremorPx: number; // subtle compression shiver amplitude in logical px
  impactPulseStrength: number; // 0..1 transient impact/damage distortion & chromatic pulse drive
  userFxScale: number; // 0..1 visual post-FX scale preference
  // Audio hull-creak & water-pressure filter parameters
  pressureMuffleHz: number; // depth-compressed master lowpass frequency
  creakFilterHz: number; // resonant bandpass cutoff for metallic hull groans
  creakFilterQ: number; // bandpass resonance Q (sharper/deeper under crushing pressure)
  creakPitchHz: number; // fundamental metallic groan pitch
  creakIntervalSec: number; // seconds between procedural hull groans (Infinity when shallow)
  creakBaseGain: number; // 0..1 unscaled creak loudness
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function classifyPressureZone(pressureAtm: number): PressureZoneId {
  if (pressureAtm >= 9.0) return 'abyssal';
  if (pressureAtm >= 4.5) return 'twilight';
  if (pressureAtm >= 2.0) return 'pelagic';
  return 'surface';
}

/**
 * Computes hydrostatic atmospheric pressure, Canvas2D screen distortion / chromatic
 * aberration parameters, and procedural hull-creak audio filter targets from live dive depth.
 */
export function computeDepthPressureState(input: PressureTelemetryInput): DepthPressureState {
  const worldHeight = Math.max(240, input.worldHeight ?? 720);
  const surfaceY = clamp(input.waterSurfaceY, 0, worldHeight - 80);
  const depthSpan = Math.max(100, worldHeight - surfaceY);
  const depthRatio = clamp((input.capsuleY - surfaceY) / depthSpan, 0, 1);

  // Deeper levels simulate progressively deeper trenches while keeping Level 1 tactile & expressive
  const levelNum = Math.max(1, Math.round(input.levelNumber ?? 1));
  const maxDepthMeters = 45 + (levelNum - 1) * 26;
  const depthMeters = Number((depthRatio * maxDepthMeters).toFixed(1));

  // Classic hydrostatic pressure P = 1 ATM + (depth_m / 10) * relative_fluid_density
  const fluidDensity = clamp(input.localWaterDensity ?? 1.0, 0.72, 1.45);
  const pressureAtm = Number((1 + (depthMeters / 10) * fluidDensity).toFixed(2));
  const pressureZone = classifyPressureZone(pressureAtm);

  // Normalized pressure intensity (0 at surface, ramps smoothly into lower water column & abyssal zones)
  const depthCurve = Math.pow(depthRatio, 1.28);
  const atmStress = clamp((pressureAtm - 1.35) / 11.5, 0, 1);
  const siltBonus = input.inLowVisibility ? 0.14 : 0;
  const pressureIntensity = Number(
    clamp(depthCurve * 0.74 + atmStress * 0.34 + siltBonus, 0, 1).toFixed(3)
  );

  // Hull structural stress: reinforced plating dampens creaks, damaged hull amplifies them
  const platingTier = clamp(Math.round(input.hullPlatingTier ?? 0), 0, 3);
  const hullRatio = clamp(input.hullRatio ?? 1, 0, 1);
  const platingDampening = 1 - platingTier * 0.11;
  const damageAmplifier = 1 + (1 - hullRatio) * 0.55;
  const hullCreakStress = Number(
    clamp(pressureIntensity * platingDampening * damageAmplifier, 0, 1).toFixed(3)
  );

  // Visual distortion & chromatic aberration scaling
  const userFxScale = clamp(input.userFxScale ?? 0.85, 0, 1);
  const creakPulse = clamp(input.creakPulse ?? 0, 0, 1);
  const damageBoost = clamp(input.damageVignette ?? 0, 0, 1);
  const impactPulse = clamp(input.impactChromaticPulse ?? 0, 0, 1);
  const shockBoost = clamp(input.activeShockwaveStrength ?? 0, 0, 1);
  const impactDrive = clamp(Math.max(impactPulse, damageBoost * 0.85, shockBoost * 0.9), 0, 1);
  const impactPulseStrength = Number((impactDrive * userFxScale).toFixed(3));

  // Only engage optical distortion once actually submerged past ~12% depth (or on hull/pressure impact)
  const activeVisualCurve =
    depthRatio <= 0.04
      ? 0
      : clamp((pressureIntensity - 0.08) / 0.92, 0, 1);
  const distortionStrength = Number(
    clamp(
      (activeVisualCurve + creakPulse * 0.22 + damageBoost * 0.25 + impactDrive * 0.35) * userFxScale,
      0,
      1
    ).toFixed(3)
  );

  const barrelWarpPx = Number((distortionStrength * 6.4).toFixed(2));
  const waveFrequency = Number((0.012 + distortionStrength * 0.013).toFixed(4));
  const waveSpeed = Number((1.15 + distortionStrength * 1.55).toFixed(2));

  // Chromatic aberration scales cleanly with depth + surges sharply during hull damage / impacts
  const chromaticRaw =
    activeVisualCurve * 4.4 + creakPulse * 2.1 + damageBoost * 2.6 + impactDrive * 5.8;
  const chromaticOffsetPx = Number(clamp(chromaticRaw * userFxScale, 0, 12.5).toFixed(2));
  const chromaticAlpha = Number(
    clamp(
      (activeVisualCurve * 0.44 + creakPulse * 0.16 + damageBoost * 0.18 + impactDrive * 0.34) *
        userFxScale,
      0,
      0.86
    ).toFixed(3)
  );

  const edgeVignetteAlpha = Number(
    clamp(activeVisualCurve * 0.46 * (0.4 + userFxScale * 0.6), 0, 0.52).toFixed(3)
  );

  const microTremorPx = Number(
    clamp(
      (Math.max(0, hullCreakStress - 0.48) * 2.4 + creakPulse * 1.65 + impactDrive * 1.45) *
        userFxScale,
      0,
      3.2
    ).toFixed(2)
  );

  // Audio atmospheric pressure compression & hull-creak resonant filters
  // Surface = open 14.5 kHz, crushing abyssal depth compresses highs down to ~2.2 kHz
  const pressureMuffleHz = Math.round(
    14500 * Math.pow(0.16, Math.pow(pressureIntensity, 1.15))
  );

  // Resonant hull creak bandpass filter deepens & sharpens as hydrostatic load rises
  const creakFilterHz = Math.round(1120 - pressureIntensity * 780);
  const creakFilterQ = Number((2.4 + pressureIntensity * 7.2).toFixed(2));
  const creakPitchHz = Math.round(162 - pressureIntensity * 88);

  // Procedural hull groans only trigger once meaningful water pressure develops
  const creakIntervalSec =
    hullCreakStress < 0.18
      ? Number.POSITIVE_INFINITY
      : Number(Math.max(2.2, 8.6 - hullCreakStress * 6.2).toFixed(2));
  const creakBaseGain =
    hullCreakStress < 0.12
      ? 0
      : Number(clamp(0.02 + hullCreakStress * 0.135, 0, 0.16).toFixed(4));

  return {
    depthRatio: Number(depthRatio.toFixed(3)),
    depthMeters,
    pressureAtm,
    pressureZone,
    pressureIntensity,
    hullCreakStress,
    distortionStrength,
    barrelWarpPx,
    waveFrequency,
    waveSpeed,
    chromaticOffsetPx,
    chromaticAlpha,
    edgeVignetteAlpha,
    microTremorPx,
    impactPulseStrength,
    userFxScale,
    pressureMuffleHz,
    creakFilterHz,
    creakFilterQ,
    creakPitchHz,
    creakIntervalSec,
    creakBaseGain,
  };
}

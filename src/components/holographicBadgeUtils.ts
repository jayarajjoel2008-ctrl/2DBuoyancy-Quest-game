import type { TrophyTier } from '../game/achievements';

export interface TierBadgeVisuals {
  stroke: string;
  fill: string;
  text: string;
  border: string;
  surface: string;
  glow: string;
  glowSecondary: string;
  particleColors: [string, string, string];
  foilStops: [string, string, string, string];
  equippedBorder: string;
  equippedSurface: string;
}

export const TIER_PALETTE: Record<TrophyTier, TierBadgeVisuals> = {
  bronze: {
    stroke: '#D99B5E',
    fill: '#6E421B',
    text: 'text-[#EAB67E]',
    border: 'border-[#C98A4B]/45',
    surface: 'bg-[#1D1712]',
    glow: 'rgba(234, 159, 82, 0.5)',
    glowSecondary: 'rgba(103, 232, 249, 0.34)',
    particleColors: ['#FFD166', '#F4A261', '#7CE8FF'],
    foilStops: [
      'rgba(255, 198, 122, 0.42)',
      'rgba(103, 232, 249, 0.34)',
      'rgba(244, 114, 182, 0.28)',
      'rgba(255, 226, 154, 0.4)',
    ],
    equippedBorder: 'border-[#E5A135]/80',
    equippedSurface: 'bg-[#171A1C]',
  },
  silver: {
    stroke: '#C7DCE8',
    fill: '#334E61',
    text: 'text-[#D6EAF5]',
    border: 'border-[#94B8CC]/45',
    surface: 'bg-[#111E28]',
    glow: 'rgba(148, 216, 245, 0.52)',
    glowSecondary: 'rgba(196, 181, 253, 0.36)',
    particleColors: ['#E0F2FE', '#67E8F9', '#C4B5FD'],
    foilStops: [
      'rgba(224, 242, 254, 0.44)',
      'rgba(103, 232, 249, 0.38)',
      'rgba(192, 132, 252, 0.32)',
      'rgba(165, 243, 252, 0.42)',
    ],
    equippedBorder: 'border-[#9AD8F5]/80',
    equippedSurface: 'bg-[#0F212E]',
  },
  gold: {
    stroke: '#FFD166',
    fill: '#6B4C0E',
    text: 'text-[#FFE29A]',
    border: 'border-[#E5A93B]/55',
    surface: 'bg-[#1D1B10]',
    glow: 'rgba(255, 209, 102, 0.58)',
    glowSecondary: 'rgba(46, 230, 166, 0.35)',
    particleColors: ['#FFE58F', '#FFD166', '#67E8F9'],
    foilStops: [
      'rgba(255, 229, 143, 0.48)',
      'rgba(46, 230, 166, 0.34)',
      'rgba(244, 114, 182, 0.3)',
      'rgba(56, 189, 248, 0.38)',
    ],
    equippedBorder: 'border-[#FFD166]/85',
    equippedSurface: 'bg-[#181D16]',
  },
  abyssal: {
    stroke: '#2EE6A6',
    fill: '#0E4A45',
    text: 'text-[#8BF7D0]',
    border: 'border-[#2EE6A6]/55',
    surface: 'bg-[#0C2224]',
    glow: 'rgba(46, 230, 166, 0.62)',
    glowSecondary: 'rgba(56, 189, 248, 0.42)',
    particleColors: ['#2EE6A6', '#67E8F9', '#A7F3D0'],
    foilStops: [
      'rgba(46, 230, 166, 0.48)',
      'rgba(56, 189, 248, 0.44)',
      'rgba(167, 139, 250, 0.34)',
      'rgba(167, 243, 208, 0.44)',
    ],
    equippedBorder: 'border-[#2EE6A6]/85',
    equippedSurface: 'bg-[#0A2529]',
  },
};

export interface HolographicTiltMetrics {
  rotateXDeg: number;
  rotateYDeg: number;
  foilXPercent: number;
  foilYPercent: number;
  foilAngleDeg: number;
}

/** Computes 3D tilt and holographic foil coordinates from normalized [0..1] pointer offsets. */
export function computeHolographicTilt(
  relX: number,
  relY: number,
  maxTiltDeg = 9
): HolographicTiltMetrics {
  const x = Math.min(1, Math.max(0, relX));
  const y = Math.min(1, Math.max(0, relY));
  const dx = x - 0.5;
  const dy = y - 0.5;

  return {
    rotateXDeg: Number((-dy * 2 * maxTiltDeg).toFixed(2)),
    rotateYDeg: Number((dx * 2 * maxTiltDeg).toFixed(2)),
    foilXPercent: Number((x * 100).toFixed(1)),
    foilYPercent: Number((y * 100).toFixed(1)),
    foilAngleDeg: Math.round(Math.atan2(dy, dx) * (180 / Math.PI) + 135),
  };
}

export interface BadgeParticlePreset {
  left: string;
  top: string;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftX: string;
  driftY: string;
  colorIndex: 0 | 1 | 2;
  diamond?: boolean;
}

export const BADGE_PARTICLE_PRESETS: Record<'compact' | 'card', BadgeParticlePreset[]> = {
  compact: [
    { left: '10%', top: '72%', sizePx: 3, durationSec: 2.8, delaySec: 0.0, driftX: '4px', driftY: '-16px', colorIndex: 0 },
    { left: '22%', top: '34%', sizePx: 2.5, durationSec: 3.3, delaySec: 0.7, driftX: '-3px', driftY: '-14px', colorIndex: 1, diamond: true },
    { left: '42%', top: '80%', sizePx: 2.5, durationSec: 2.6, delaySec: 1.2, driftX: '5px', driftY: '-16px', colorIndex: 2 },
    { left: '66%', top: '76%', sizePx: 3, durationSec: 3.1, delaySec: 0.4, driftX: '-4px', driftY: '-15px', colorIndex: 0, diamond: true },
    { left: '84%', top: '66%', sizePx: 2.5, durationSec: 2.9, delaySec: 1.5, driftX: '3px', driftY: '-16px', colorIndex: 1 },
    { left: '91%', top: '36%', sizePx: 3, durationSec: 3.4, delaySec: 0.9, driftX: '-4px', driftY: '-13px', colorIndex: 2 },
  ],
  card: [
    { left: '11%', top: '26%', sizePx: 3.5, durationSec: 3.0, delaySec: 0.0, driftX: '5px', driftY: '-20px', colorIndex: 0, diamond: true },
    { left: '24%', top: '16%', sizePx: 3, durationSec: 3.5, delaySec: 0.6, driftX: '-4px', driftY: '-18px', colorIndex: 1 },
    { left: '34%', top: '62%', sizePx: 2.5, durationSec: 2.8, delaySec: 1.1, driftX: '6px', driftY: '-22px', colorIndex: 2 },
    { left: '54%', top: '78%', sizePx: 3, durationSec: 3.4, delaySec: 0.3, driftX: '-5px', driftY: '-20px', colorIndex: 0, diamond: true },
    { left: '72%', top: '24%', sizePx: 3.5, durationSec: 3.1, delaySec: 1.4, driftX: '4px', driftY: '-18px', colorIndex: 1 },
    { left: '86%', top: '44%', sizePx: 3, durationSec: 2.9, delaySec: 0.8, driftX: '-6px', driftY: '-20px', colorIndex: 2, diamond: true },
    { left: '16%', top: '82%', sizePx: 3, durationSec: 3.3, delaySec: 1.8, driftX: '5px', driftY: '-22px', colorIndex: 1 },
    { left: '82%', top: '76%', sizePx: 2.5, durationSec: 2.7, delaySec: 0.5, driftX: '-4px', driftY: '-18px', colorIndex: 0 },
  ],
};

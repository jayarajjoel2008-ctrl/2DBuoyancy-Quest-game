import React, { useCallback, useId, useRef, useState } from 'react';
import type { PilotInsigniaKind, TrophyTier } from '../game/achievements';
import {
  BADGE_PARTICLE_PRESETS,
  computeHolographicTilt,
  resolveBadgePalette,
} from './holographicBadgeUtils';

export function getTierGlowVars(tier: TrophyTier, skinId?: string): React.CSSProperties {
  const pal = resolveBadgePalette(tier, skinId);
  return {
    '--badge-glow': pal.glow,
    '--badge-glow-secondary': pal.glowSecondary,
  } as React.CSSProperties;
}

/**
 * Drives interactive 3D perspective tilt and dynamic holographic foil coordinates
 * directly on CSS custom properties to avoid React re-renders during pointer movement.
 */
export function useHolographicTilt<T extends HTMLElement>({
  enabled = true,
  maxTiltDeg = 9,
}: {
  enabled?: boolean;
  maxTiltDeg?: number;
} = {}) {
  const ref = useRef<T | null>(null);
  const [isTilting, setIsTilting] = useState(false);

  const onPointerMove = useCallback(
    (e: React.PointerEvent<T>) => {
      if (!enabled || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const relX = (e.clientX - rect.left) / rect.width;
      const relY = (e.clientY - rect.top) / rect.height;
      const metrics = computeHolographicTilt(relX, relY, maxTiltDeg);

      const style = ref.current.style;
      style.setProperty('--tilt-x', `${metrics.rotateXDeg}deg`);
      style.setProperty('--tilt-y', `${metrics.rotateYDeg}deg`);
      style.setProperty('--foil-x', `${metrics.foilXPercent}%`);
      style.setProperty('--foil-y', `${metrics.foilYPercent}%`);
      style.setProperty('--foil-angle', `${metrics.foilAngleDeg}deg`);

      setIsTilting((prev) => (prev ? prev : true));
    },
    [enabled, maxTiltDeg]
  );

  const resetTilt = useCallback(() => {
    if (!ref.current) return;
    const style = ref.current.style;
    style.setProperty('--tilt-x', '0deg');
    style.setProperty('--tilt-y', '0deg');
    style.setProperty('--foil-x', '50%');
    style.setProperty('--foil-y', '50%');
    style.setProperty('--foil-angle', '118deg');
    setIsTilting(false);
  }, []);

  return {
    ref,
    isTilting: enabled && isTilting,
    pointerHandlers: enabled
      ? {
          onPointerMove,
          onPointerLeave: resetTilt,
          onPointerCancel: resetTilt,
        }
      : {},
  };
}

/**
 * Renders animated particle glows, holographic foil sheen, and pointer-tracked
 * specular glare inside a `relative overflow-hidden` equipped badge container.
 */
export function EquippedBadgeFxOverlay({
  tier,
  density = 'compact',
  skinId,
}: {
  tier: TrophyTier;
  density?: 'compact' | 'card';
  skinId?: string;
}) {
  const pal = resolveBadgePalette(tier, skinId);
  const particles = BADGE_PARTICLE_PRESETS[density];
  const [c0, c1, c2, c3] = pal.foilStops;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[inherit] select-none"
      aria-hidden="true"
      data-testid="equipped-badge-fx"
    >
      {/* Ambient pulsing glow behind crest */}
      <div
        className="badge-aura-pulse absolute -left-4 -top-4 h-24 w-24 rounded-full blur-xl"
        style={{
          background: `radial-gradient(circle, ${pal.glow} 0%, ${pal.glowSecondary} 45%, transparent 72%)`,
        }}
      />

      {/* Iridescent holographic foil gradient */}
      <div
        className="badge-holo-foil absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(var(--foil-angle, 118deg), transparent 12%, ${c0} 28%, ${c1} 45%, ${c2} 62%, ${c3} 78%, transparent 92%)`,
        }}
      />

      {/* Micro-foil diffraction grating lines */}
      <div
        className="absolute inset-0 opacity-35 mix-blend-overlay"
        style={{
          backgroundImage:
            'repeating-linear-gradient(calc(var(--foil-angle, 118deg) + 32deg), rgba(255,255,255,0.09) 0px, transparent 2px, rgba(255,255,255,0.03) 4px, transparent 6px)',
        }}
      />

      {/* Pointer-tracked specular catchlight */}
      <div
        className="badge-holo-glare absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(circle at var(--foil-x, 50%) var(--foil-y, 50%), rgba(255,255,255,0.52) 0%, ${pal.glowSecondary} 26%, transparent 62%)`,
        }}
      />

      {/* Animated floating bioluminescent particle motes */}
      {particles.map((p, idx) => {
        const color = pal.particleColors[p.colorIndex];
        return (
          <span
            key={idx}
            className={`badge-particle-mote absolute ${p.diamond ? 'rotate-45' : 'rounded-full'}`}
            style={
              {
                left: p.left,
                top: p.top,
                width: `${p.sizePx}px`,
                height: `${p.sizePx}px`,
                backgroundColor: color,
                boxShadow: `0 0 ${p.sizePx * 2.5}px ${color}`,
                '--p-dur': `${p.durationSec}s`,
                '--p-delay': `${p.delaySec}s`,
                '--drift-x': p.driftX,
                '--drift-y': p.driftY,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

const EMBLEM_ORBIT_SPARKS: Array<{
  style: React.CSSProperties;
  dur: string;
  delay: string;
  colorIdx: 0 | 1 | 2;
}> = [
  { style: { top: '-2px', left: '12%' }, dur: '2.2s', delay: '0s', colorIdx: 0 },
  { style: { top: '14%', right: '-3px' }, dur: '2.6s', delay: '0.55s', colorIdx: 1 },
  { style: { bottom: '-2px', right: '14%' }, dur: '2.4s', delay: '1.1s', colorIdx: 2 },
  { style: { bottom: '18%', left: '-3px' }, dur: '2.8s', delay: '0.8s', colorIdx: 0 },
];

export function PilotBadgeEmblem({
  insignia,
  tier,
  locked = false,
  size = 44,
  equipped = false,
  skinId,
}: {
  insignia: PilotInsigniaKind;
  tier: TrophyTier;
  locked?: boolean;
  size?: number;
  equipped?: boolean;
  skinId?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const clipId = `badge-shield-clip-${uid}`;
  const foilGradId = `badge-foil-grad-${uid}`;

  const pal = resolveBadgePalette(tier, skinId);
  const stroke = locked ? '#536D7D' : pal.stroke;
  const fill = locked ? '#0B1A24' : pal.fill;
  const accent = locked
    ? '#3F5666'
    : skinId && skinId !== 'skin-standard'
      ? pal.particleColors[1]
      : tier === 'abyssal'
        ? '#67E8F9'
        : '#FFF4D2';
  const showFx = equipped && !locked;

  return (
    <span className="relative inline-flex items-center justify-center shrink-0">
      {showFx && (
        <span
          aria-hidden="true"
          className="badge-aura-pulse pointer-events-none absolute -inset-1.5 rounded-full blur-md"
          style={{
            background: `radial-gradient(circle, ${pal.glow} 0%, ${pal.glowSecondary} 55%, transparent 78%)`,
          }}
        />
      )}

      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        className="relative z-10 shrink-0"
        role="img"
        aria-label={`${insignia} pilot badge emblem`}
        style={
          showFx
            ? { filter: `drop-shadow(0 0 6px ${pal.glow})` }
            : undefined
        }
      >
        {showFx && (
          <defs>
            <clipPath id={clipId}>
              <polygon points="24,3 39,10 44,24 39,38 24,45 9,38 4,24 9,10" />
            </clipPath>
            <linearGradient id={foilGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={pal.particleColors[0]} stopOpacity="0.1" />
              <stop offset="35%" stopColor={pal.particleColors[1]} stopOpacity="0.55" />
              <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.7" />
              <stop offset="75%" stopColor={pal.particleColors[2]} stopOpacity="0.45" />
              <stop offset="100%" stopColor={pal.particleColors[0]} stopOpacity="0.1" />
              <animateTransform
                attributeName="gradientTransform"
                type="translate"
                values="-0.6 -0.6; 0.6 0.6; -0.6 -0.6"
                dur="4.2s"
                repeatCount="indefinite"
              />
            </linearGradient>
          </defs>
        )}

        {/* Octagonal Naval Crest Shield */}
        <polygon
          points="24,3 39,10 44,24 39,38 24,45 9,38 4,24 9,10"
          fill={fill}
          fillOpacity={locked ? '0.45' : '0.48'}
          stroke={stroke}
          strokeWidth="2"
        />

        {showFx && (
          <rect
            x="0"
            y="0"
            width="48"
            height="48"
            clipPath={`url(#${clipId})`}
            fill={`url(#${foilGradId})`}
            opacity="0.45"
          />
        )}

        <polygon
          points="24,7 36,12.5 40,24 36,35.5 24,41 12,35.5 8,24 12,12.5"
          fill="none"
          stroke={stroke}
          strokeOpacity={showFx ? '0.72' : '0.4'}
          strokeWidth="1"
        />

        <g fill="none" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {insignia === 'compass' && (
            <>
              <circle cx="24" cy="24" r="9" />
              <polygon points="24,13 27,24 24,35 21,24" fill={stroke} fillOpacity="0.55" />
              <line x1="13" y1="24" x2="35" y2="24" />
            </>
          )}
          {insignia === 'scholar' && (
            <>
              <path d="M14,17 C18,15 22,16 24,19 C26,16 30,15 34,17 L34,32 C30,30 26,31 24,34 C22,31 18,30 14,32 Z" />
              <line x1="24" y1="19" x2="24" y2="34" />
              <circle cx="24" cy="13" r="2" fill={accent} />
            </>
          )}
          {insignia === 'lockmaster' && (
            <>
              <rect x="15" y="21" width="18" height="13" rx="2" fill={stroke} fillOpacity="0.3" />
              <path d="M19,21 L19,17 A5,5 0 0,1 29,17 L29,21" />
              <circle cx="24" cy="27" r="2.2" fill={accent} />
            </>
          )}
          {insignia === 'cipher' && (
            <>
              <polygon points="24,13 33,18.5 33,29.5 24,35 15,29.5 15,18.5" />
              <path d="M18,24 Q21,19 24,24 T30,24" />
              <circle cx="24" cy="24" r="2" fill={accent} />
            </>
          )}
          {insignia === 'valve' && (
            <>
              <path d="M24,12 L31,22 L26.5,22 L26.5,35 L21.5,35 L21.5,22 L17,22 Z" fill={stroke} fillOpacity="0.45" />
              <path d="M14,31 Q24,27 34,31" />
            </>
          )}
          {insignia === 'commander' && (
            <>
              <polygon points="24,12 27.5,20 36,20.5 29.5,26 31.5,34.5 24,30 16.5,34.5 18.5,26 12,20.5 20.5,20" fill={stroke} fillOpacity="0.5" />
            </>
          )}
          {insignia === 'seedrunner' && (
            <>
              <path d="M14,29 L24,14 L34,29 Z" fill={stroke} fillOpacity="0.35" />
              <path d="M18,33 L30,33" />
              <circle cx="24" cy="24" r="3" fill={accent} />
            </>
          )}
          {insignia === 'sovereign' && (
            <>
              <path d="M24,11 L24,36" />
              <path d="M16,16 L16,23 C16,27 24,27 24,27 C24,27 32,27 32,23 L32,16" />
              <polyline points="21,14 24,11 27,14" />
              <polyline points="13.5,18.5 16,16 18.5,18.5" />
              <polyline points="29.5,18.5 32,16 34.5,18.5" />
              <circle cx="24" cy="33" r="2.2" fill={accent} />
            </>
          )}
        </g>
      </svg>

      {showFx &&
        EMBLEM_ORBIT_SPARKS.map((spark, idx) => {
          const color = pal.particleColors[spark.colorIdx];
          return (
            <span
              key={idx}
              aria-hidden="true"
              className="badge-orbit-spark pointer-events-none absolute z-20 h-1 w-1 rotate-45"
              style={
                {
                  ...spark.style,
                  backgroundColor: color,
                  boxShadow: `0 0 6px ${color}`,
                  '--s-dur': spark.dur,
                  '--s-delay': spark.delay,
                } as React.CSSProperties
              }
            />
          );
        })}
    </span>
  );
}

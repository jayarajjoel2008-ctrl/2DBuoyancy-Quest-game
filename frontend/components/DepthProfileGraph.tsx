import { CSSProperties, useEffect, useRef, useState } from 'react';

export interface DepthProfileTierBand {
  id: string;
  label: string;
  minAtm: number;
  maxAtm: number;
  startRatio: number;
  endRatio: number;
  visible: boolean;
}

export interface DepthProfileSnapshotView {
  maxAtm: number;
  tiers: DepthProfileTierBand[];
  capsuleXRatio: number;
  capsuleDepthRatio: number;
  dockXRatio: number;
  dockDepthRatio: number;
  mines: Array<{
    id: string;
    xRatio: number;
    depthRatio: number;
    revealed: boolean;
    warning: boolean;
  }>;
  vents: Array<{
    id: string;
    xRatio: number;
    topDepthRatio: number;
    bottomDepthRatio: number;
    phase: string;
    revealed: boolean;
  }>;
  spikes: Array<{
    id: string;
    xRatio: number;
    depthRatio: number;
    revealed: boolean;
  }>;
  siltZones: Array<{
    id: string;
    xRatio: number;
    widthRatio: number;
    topDepthRatio: number;
    bottomDepthRatio: number;
  }>;
}

interface DepthProfileGraphProps {
  profile: DepthProfileSnapshotView;
  levelKey: string;
  elapsed: number;
  depthMeters: number;
  pressureAtm: number;
  pressureZone: string;
  panelSurface: CSSProperties;
  scanlineCls: string;
  palette: {
    textPrimary: string;
    textMuted: string;
    textAccent: string;
    textGood: string;
    textWarning: string;
    textDanger: string;
    barTrackBg: string;
    barTrackBorder: string;
  };
}

const PLOT_W = 180;
const PLOT_H = 122;

function getTierColors(tierId: string, active: boolean) {
  switch (tierId) {
    case 'abyssal':
      return {
        fill: active ? 'rgba(239, 71, 111, 0.22)' : 'rgba(239, 71, 111, 0.10)',
        stroke: 'rgba(255, 92, 138, 0.48)',
        text: '#FF8AA5',
      };
    case 'twilight':
      return {
        fill: active ? 'rgba(245, 158, 11, 0.20)' : 'rgba(245, 158, 11, 0.09)',
        stroke: 'rgba(252, 211, 77, 0.42)',
        text: '#FCD34D',
      };
    case 'pelagic':
      return {
        fill: active ? 'rgba(56, 189, 248, 0.18)' : 'rgba(56, 189, 248, 0.08)',
        stroke: 'rgba(103, 232, 249, 0.35)',
        text: '#67E8F9',
      };
    default:
      return {
        fill: active ? 'rgba(46, 230, 166, 0.16)' : 'rgba(46, 230, 166, 0.06)',
        stroke: 'rgba(46, 230, 166, 0.32)',
        text: '#2EE6A6',
      };
  }
}

export function DepthProfileGraph({
  profile,
  levelKey,
  elapsed,
  depthMeters,
  pressureAtm,
  pressureZone,
  panelSurface,
  scanlineCls,
  palette,
}: DepthProfileGraphProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [trail, setTrail] = useState<Array<{ x: number; y: number }>>([]);
  const lastLevelKeyRef = useRef(levelKey);

  useEffect(() => {
    const px = Number((profile.capsuleXRatio * PLOT_W).toFixed(1));
    const py = Number((profile.capsuleDepthRatio * PLOT_H).toFixed(1));

    if (lastLevelKeyRef.current !== levelKey || elapsed < 0.2) {
      lastLevelKeyRef.current = levelKey;
      setTrail([{ x: px, y: py }]);
      return;
    }

    setTrail((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.hypot(last.x - px, last.y - py) < 1.8) {
        return prev;
      }
      const next = [...prev, { x: px, y: py }];
      return next.length > 44 ? next.slice(next.length - 44) : next;
    });
  }, [profile.capsuleXRatio, profile.capsuleDepthRatio, levelKey, elapsed]);

  const zoneColor =
    pressureZone === 'abyssal'
      ? palette.textDanger
      : pressureZone === 'twilight'
        ? palette.textWarning
        : pressureZone === 'pelagic'
          ? palette.textAccent
          : palette.textGood;

  const capX = profile.capsuleXRatio * PLOT_W;
  const capY = profile.capsuleDepthRatio * PLOT_H;
  const dockX = profile.dockXRatio * PLOT_W;
  const dockY = profile.dockDepthRatio * PLOT_H;
  const trailPoints = trail.map((p) => `${p.x},${p.y}`).join(' ');

  if (collapsed) {
    return (
      <div className="hidden lg:flex justify-end pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          data-testid="hud-depth-profile-toggle"
          onClick={(e) => {
            e.currentTarget.blur();
            setCollapsed(false);
          }}
          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border font-mono-num text-[10px] font-bold cursor-pointer ${scanlineCls}`}
          style={{
            ...panelSurface,
            color: palette.textPrimary,
          }}
          title="Expand Depth Profile Graph"
        >
          <span style={{ color: zoneColor }}>{pressureZone.toUpperCase()}</span>
          <span>{Math.round(depthMeters)}m</span>
          <span style={{ color: palette.textAccent }}>▾ PROFILE</span>
        </button>
      </div>
    );
  }

  return (
    <section
      data-testid="hud-depth-profile-panel"
      aria-label="Dynamic Depth Profile Graph"
      className={`hidden lg:flex flex-col w-[196px] rounded-md border px-2.5 py-2 pointer-events-auto self-end ${scanlineCls}`}
      style={panelSurface}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-1.5 mb-1.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className="font-mono-num text-[10px] font-bold tracking-wider"
              style={{ color: palette.textMuted }}
            >
              DEPTH PROFILE
            </span>
            <span
              data-testid="hud-depth-profile-zone"
              className="font-mono-num text-[9px] font-extrabold uppercase"
              style={{ color: zoneColor }}
            >
              {pressureZone}
            </span>
          </div>
          <div className="font-mono-num text-[11px] font-bold leading-tight" style={{ color: palette.textPrimary }}>
            {Math.round(depthMeters)}m ·{' '}
            <span style={{ color: zoneColor }}>{pressureAtm.toFixed(1)} ATM</span>
          </div>
        </div>

        <button
          type="button"
          tabIndex={-1}
          data-testid="hud-depth-profile-toggle"
          onClick={(e) => {
            e.currentTarget.blur();
            setCollapsed(true);
          }}
          aria-label="Collapse depth profile graph"
          title="Collapse Depth Profile"
          className="px-1.5 py-0.5 rounded-xs border font-mono-num text-[10px] cursor-pointer"
          style={{
            borderColor: palette.barTrackBorder,
            backgroundColor: palette.barTrackBg,
            color: palette.textMuted,
          }}
        >
          ▴
        </button>
      </div>

      {/* Real-Time Depth Profile SVG */}
      <div
        className="rounded-sm border overflow-hidden"
        style={{
          backgroundColor: palette.barTrackBg,
          borderColor: palette.barTrackBorder,
        }}
      >
        <svg
          viewBox={`0 0 ${PLOT_W} ${PLOT_H}`}
          className="w-full h-auto block"
          role="img"
          aria-label={`Live depth profile at ${Math.round(depthMeters)} meters and ${pressureAtm.toFixed(1)} atmospheres`}
          data-testid="hud-depth-profile-graph"
        >
          {/* Pressure Tier Bands */}
          {profile.tiers.map((tier) => {
            if (!tier.visible) return null;
            const y = tier.startRatio * PLOT_H;
            const h = Math.max(2, (tier.endRatio - tier.startRatio) * PLOT_H);
            const active = tier.id === pressureZone;
            const style = getTierColors(tier.id, active);

            return (
              <g key={tier.id} data-testid={`depth-tier-band-${tier.id}`}>
                <rect x={0} y={y} width={PLOT_W} height={h} fill={style.fill} />
                {tier.startRatio > 0.01 && (
                  <>
                    <line
                      x1={0}
                      y1={y}
                      x2={PLOT_W}
                      y2={y}
                      stroke={style.stroke}
                      strokeWidth={0.8}
                      strokeDasharray="3 3"
                    />
                    <text
                      x={PLOT_W - 3}
                      y={Math.min(PLOT_H - 3, y + 8)}
                      textAnchor="end"
                      fill={style.text}
                      fontSize="7"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="700"
                      opacity={0.85}
                    >
                      {tier.minAtm.toFixed(1)}A
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* Abyssal Silt Zones */}
          {profile.siltZones.map((z) => (
            <rect
              key={z.id}
              x={z.xRatio * PLOT_W}
              y={z.topDepthRatio * PLOT_H}
              width={Math.max(4, z.widthRatio * PLOT_W)}
              height={Math.max(4, (z.bottomDepthRatio - z.topDepthRatio) * PLOT_H)}
              fill="rgba(3, 9, 15, 0.55)"
              stroke="rgba(103, 232, 249, 0.25)"
              strokeWidth={0.7}
              strokeDasharray="2 2"
            />
          ))}

          {/* Hydrothermal Vents (real-time phase color) */}
          {profile.vents.map((v) => {
            const vx = v.xRatio * PLOT_W;
            const topY = v.topDepthRatio * PLOT_H;
            const botY = v.bottomDepthRatio * PLOT_H;
            const isActive = v.phase === 'active';
            const isTelegraph = v.phase === 'telegraph';
            const color = isActive ? '#FF5C8A' : isTelegraph ? '#FFD166' : '#FF8C42';
            return (
              <g key={v.id} opacity={v.revealed ? 1 : 0.35}>
                <line
                  x1={vx}
                  y1={botY}
                  x2={vx}
                  y2={topY}
                  stroke={color}
                  strokeWidth={isActive ? 2.8 : 1.5}
                  strokeOpacity={isActive ? 0.92 : isTelegraph ? 0.78 : 0.4}
                  strokeDasharray={isActive ? undefined : '2 2'}
                />
                <rect x={vx - 2.5} y={botY - 3} width={5} height={3} fill={color} />
              </g>
            );
          })}

          {/* Hazard Spikes */}
          {profile.spikes.map((sp) => {
            const sx = sp.xRatio * PLOT_W;
            const sy = sp.depthRatio * PLOT_H;
            return (
              <polygon
                key={sp.id}
                points={`${sx},${sy - 3.2} ${sx + 3},${sy + 2.6} ${sx - 3},${sy + 2.6}`}
                fill="#FBBF24"
                stroke="#EF476F"
                strokeWidth={0.8}
                opacity={sp.revealed ? 0.95 : 0.35}
              />
            );
          })}

          {/* Naval Mines (real-time patrol coordinates) */}
          {profile.mines.map((m) => {
            const mx = m.xRatio * PLOT_W;
            const my = m.depthRatio * PLOT_H;
            return (
              <g key={m.id} opacity={m.revealed ? 1 : 0.38}>
                {m.warning && (
                  <circle
                    cx={mx}
                    cy={my}
                    r={6.2}
                    fill="none"
                    stroke="#FF5C8A"
                    strokeWidth={1}
                    opacity={0.75}
                  />
                )}
                <circle
                  cx={mx}
                  cy={my}
                  r={2.7}
                  fill={m.revealed ? '#FF5C8A' : 'none'}
                  stroke="#FFD0DE"
                  strokeWidth={0.9}
                />
              </g>
            );
          })}

          {/* Extraction Dock Marker */}
          <g>
            <rect
              x={dockX - 3.5}
              y={dockY - 3.5}
              width={7}
              height={7}
              rx={1.5}
              fill="rgba(46, 230, 166, 0.25)"
              stroke="#2EE6A6"
              strokeWidth={1.2}
            />
          </g>

          {/* Dive Depth Trajectory Polyline */}
          {trail.length > 1 && (
            <polyline
              points={trailPoints}
              fill="none"
              stroke={zoneColor}
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.85}
            />
          )}

          {/* Live Capsule Depth Crosshair & Marker */}
          <line
            x1={0}
            y1={capY}
            x2={PLOT_W}
            y2={capY}
            stroke={zoneColor}
            strokeWidth={0.8}
            strokeDasharray="3 2"
            opacity={0.65}
          />
          <circle cx={capX} cy={capY} r={6.5} fill={zoneColor} fillOpacity={0.26} />
          <circle
            cx={capX}
            cy={capY}
            r={3.2}
            fill="#FFFFFF"
            stroke={zoneColor}
            strokeWidth={1.5}
          />
        </svg>
      </div>

      {/* Compact Hazard & Max Pressure Legend */}
      <div
        className="mt-1.5 flex items-center justify-between gap-1 font-mono-num text-[9px]"
        style={{ color: palette.textMuted }}
      >
        <span className="truncate">
          <span className="text-[#FF5C8A]">●</span>Mine{' '}
          <span className="text-[#FBBF24]">▲</span>Spike{' '}
          <span className="text-[#FF8C42]">▮</span>Vent
        </span>
        <span className="shrink-0 font-bold" style={{ color: palette.textAccent }}>
          {profile.maxAtm.toFixed(1)}A MAX
        </span>
      </div>
    </section>
  );
}

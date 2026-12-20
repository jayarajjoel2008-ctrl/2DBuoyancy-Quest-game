import { CSSProperties, useEffect, useState } from 'react';
import { DailyDiveMeta } from '../game/dailyDive';
import {
  getHudPanelSurfaceStyle,
  getHudThemePalette,
  HudCustomizationConfig,
} from '../game/hudTheme';
import { resolveEmergencyPurgeMode } from '../game/physics';
import { formatClearTime } from '../game/storage';
import { EmergencyPurgeMode, HudSnapshot, SonarFrequency } from '../game/types';
import { DepthProfileGraph } from './DepthProfileGraph';
import { computeAirMeterState, computeHullMeterState } from './hudStatusMeters';

interface HudOverlayProps {
  hud: HudSnapshot;
  hudConfig: HudCustomizationConfig;
  dailyDiveMeta?: DailyDiveMeta | null;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenFxPanel: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onReturnEditor?: () => void;
  onOpenDailyHub?: () => void;
  onSelectSlot: (slot: 1 | 2) => void;
  onTriggerSonar: () => void;
  onSetSonarFrequency: (freq: SonarFrequency) => void;
  onTriggerEmergencyPurge: () => void;
  onSetEmergencyPurgeMode: (mode: EmergencyPurgeMode) => void;
  onTouchControl: (
    control: 'inflate' | 'flood' | 'trimLeft' | 'trimRight' | 'neutralize',
    active: boolean
  ) => void;
}

export function HudOverlay({
  hud,
  hudConfig,
  dailyDiveMeta,
  isMuted,
  onToggleMute,
  onOpenFxPanel,
  onTogglePause,
  onRestart,
  onReturnEditor,
  onOpenDailyHub,
  onSelectSlot,
  onTriggerSonar,
  onSetSonarFrequency,
  onTriggerEmergencyPurge,
  onSetEmergencyPurgeMode,
  onTouchControl,
}: HudOverlayProps) {
  const [ghostAirRatio, setGhostAirRatio] = useState(1);
  const airMeter = computeAirMeterState(hud.air, hud.maxAir);
  const hullMeter = computeHullMeterState(hud.hull, hud.maxHull);
  const airRatio = airMeter.ratio;

  // Delayed trailing drain ghost bar for compressed air gauge
  useEffect(() => {
    const id = window.setTimeout(() => {
      setGhostAirRatio(airRatio);
    }, 180);
    return () => window.clearTimeout(id);
  }, [airRatio]);

  const palette = getHudThemePalette(hudConfig.theme);
  const panelSurface = getHudPanelSurfaceStyle(hudConfig);
  const scanlineCls = hudConfig.scanlines ? 'hud-scanlines' : '';
  const rootStyle = {
    '--hud-scanline-tint': palette.scanlineTint,
    '--meter-normal-glow': `${palette.airFill}66`,
    '--meter-warn-glow': `${palette.textWarning}b3`,
    '--meter-crit-glow': `${palette.airLowFill}cc`,
    '--hull-normal-glow': `${palette.hullFill}77`,
    '--hull-warn-glow': `${palette.textWarning}c4`,
    '--hull-crit-glow': `${palette.textDanger}dd`,
  } as CSSProperties;

  const activeCap = hud.capsules[hud.activeCapsuleIndex] ?? hud.capsules[0];
  const density = activeCap?.density ?? 1.0;
  const densityLabel =
    density < 0.94 ? 'FLOATING' : density > 1.06 ? 'SINKING' : 'NEUTRAL';
  const densityColor =
    density < 0.94
      ? palette.densityFloat
      : density > 1.06
        ? palette.densitySink
        : palette.densityNeutral;

  const densityPercent = activeCap
    ? Math.max(
        0,
        Math.min(
          100,
          ((activeCap.maxDensity - density) /
            (activeCap.maxDensity - activeCap.minDensity)) *
            100
        )
      )
    : 50;

  const timeInt = Math.ceil(hud.timeRemaining);
  const lowTime = timeInt <= 15;
  const airWarningLevel = airMeter.warningLevel;
  const hullWarningLevel = hullMeter.warningLevel;
  const airStatusColor =
    airWarningLevel === 'critical'
      ? palette.textDanger
      : airWarningLevel === 'warning'
        ? palette.textWarning
        : palette.textScore;
  const hullActiveFill =
    hullWarningLevel === 'critical'
      ? palette.textDanger
      : hullWarningLevel === 'warning'
        ? palette.textWarning
        : palette.hullFill;
  const hullLabelColor =
    hullWarningLevel === 'critical'
      ? palette.textDanger
      : hullWarningLevel === 'warning'
        ? palette.textWarning
        : palette.textMuted;
  const pressurePercent = Math.max(4, Math.min(100, Math.round(hud.pressureIntensity * 100)));
  const pressureColor =
    hud.pressureZone === 'abyssal'
      ? palette.textDanger
      : hud.pressureZone === 'twilight'
        ? palette.textWarning
        : palette.textAccent;
  const pressureWarning =
    hud.pressureZone === 'abyssal'
      ? 'critical'
      : hud.pressureZone === 'twilight'
        ? 'warning'
        : 'none';
  const stageRecord = hud.records[hud.levelNumber];
  const isHard = hud.difficulty === 'hard';
  const effectivePurgeMode = resolveEmergencyPurgeMode(
    hud.emergencyPurgeMode,
    hud.cargoCredits,
    hud.air
  );
  const purgeReady = hud.emergencyPurgeCooldown <= 0.02 && effectivePurgeMode !== null;
  const purgeCostText =
    hud.emergencyAscentActive
      ? 'ASCENT!'
      : hud.emergencyPurgeCooldown > 0.02
        ? `${hud.emergencyPurgeCooldown.toFixed(1)}s`
        : effectivePurgeMode === 'cargo'
          ? `-${hud.cargoCredits} CR`
          : effectivePurgeMode === 'air'
            ? `-${Math.round(hud.air)} AIR`
            : 'EMPTY';

  const utilityBtnStyle: CSSProperties = {
    background: palette.btnBg,
    borderColor: palette.btnBorder,
    color: palette.btnText,
  };

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4"
      style={rootStyle}
      data-testid="hud-overlay"
      data-hud-theme={hudConfig.theme}
      data-hud-scanlines={hudConfig.scanlines ? 'true' : 'false'}
    >
      {/* Top Perimeter HUD Clusters (leaves >=85% central playfield unobstructed) */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left Cluster: Stage, Hull Pips, Pressure Shield & Compressed Air Gauge */}
        <div
          className={`flex flex-wrap items-center gap-x-3 sm:gap-x-5 gap-y-1 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-md border ${scanlineCls}`}
          style={panelSurface}
        >
          {/* Stage Title & Objective Counter */}
          <div className="hidden sm:flex flex-col">
            {hud.expedition && (
              <span
                className="font-mono-num text-[10px] font-bold tracking-wider uppercase whitespace-nowrap"
                style={{ color: palette.textAccent }}
              >
                {hud.expedition.expeditionName} · STAGE {hud.expedition.currentStageNumber}/{hud.expedition.totalStages}
              </span>
            )}
            {dailyDiveMeta && (
              <span
                className="font-mono-num text-[10px] font-bold tracking-wider uppercase whitespace-nowrap"
                style={{
                  color: dailyDiveMeta.advancedModifier ? palette.textDanger : palette.textAccent,
                }}
              >
                {dailyDiveMeta.title} · {dailyDiveMeta.mutator.shortTag}
                {dailyDiveMeta.advancedModifier ? ' · ROGUE SURGE' : ''}
              </span>
            )}
            <div className="flex items-center gap-2">
              <span
                className="font-display font-bold text-xs sm:text-sm whitespace-nowrap"
                style={{ color: palette.textPrimary, textShadow: palette.textGlow }}
              >
                {hud.expedition
                  ? hud.levelName.replace(/^Stage \d+\/\d+\s*·\s*/, '')
                  : hud.levelName}
              </span>
              <span
                className="font-mono-num text-[10px] font-bold"
                style={{
                  color: dailyDiveMeta
                    ? dailyDiveMeta.advancedModifier
                      ? palette.textDanger
                      : palette.textAccent
                    : isHard
                      ? palette.textDanger
                      : palette.textGood,
                }}
              >
                {dailyDiveMeta
                  ? dailyDiveMeta.advancedModifier
                    ? 'SURGE'
                    : 'DAILY'
                  : isHard
                    ? 'HARD'
                    : 'MOD'}
              </span>
            </div>
            <span
              className="font-mono-num text-[11px] whitespace-nowrap"
              style={{ color: palette.textMuted }}
            >
              {hud.totalSwitches > 0
                ? `LOCKS ${hud.switchesActivated}/${hud.totalSwitches} · BUOYS ${hud.buoysCollected}/${hud.totalBuoys}`
                : `BUOYS ${hud.buoysCollected}/${hud.totalBuoys}`}
              {hud.totalCaches > 0
                ? ` · CACHES ${hud.cachesCollected}/${hud.totalCaches}`
                : ''}
              {hud.totalBeacons > 0
                ? ` · BEACONS ${hud.beaconsCollected}/${hud.totalBeacons}`
                : ''}
              {hud.expedition && hud.expedition.cumulativeScore > 0
                ? ` · RUN ${hud.expedition.cumulativeScore}`
                : ''}
            </span>
          </div>

          <div
            className="h-7 w-px hidden sm:block"
            style={{ backgroundColor: palette.divider }}
            aria-hidden="true"
          />

          {/* Code-authored SVG Hull Integrity Pips */}
          <div
            className="flex flex-col"
            data-testid="hud-hull-meter"
            data-hull-warning={hullWarningLevel}
            aria-label={`Hull integrity ${hud.hull} of ${hud.maxHull}`}
          >
            <div className="flex items-baseline justify-between gap-1.5">
              <span
                className={`hud-status-readout text-[10px] font-mono-num tracking-wider ${
                  hullWarningLevel !== 'normal' ? 'font-bold' : ''
                }`}
                style={{ color: hullLabelColor }}
              >
                HULL {hud.hull}/{hud.maxHull}
              </span>
              {hullWarningLevel !== 'normal' && (
                <span
                  className="hud-status-readout text-[9px] font-mono-num font-extrabold tracking-wider"
                  style={{ color: hullLabelColor }}
                >
                  {hullWarningLevel === 'critical' ? 'CRIT' : 'LOW'}
                </span>
              )}
            </div>
            <div
              className={`hull-pip-track flex items-center gap-1 mt-0.5 rounded-sm transition-colors ${
                hullWarningLevel !== 'normal' ? 'px-1 py-0.5 border' : ''
              }`}
              style={
                hullWarningLevel !== 'normal'
                  ? {
                      borderColor:
                        hullWarningLevel === 'critical'
                          ? `${palette.textDanger}99`
                          : `${palette.textWarning}88`,
                      backgroundColor:
                        hullWarningLevel === 'critical'
                          ? 'rgba(251, 113, 133, 0.12)'
                          : 'rgba(252, 211, 77, 0.08)',
                    }
                  : undefined
              }
            >
              {Array.from({ length: hud.maxHull }).map((_, idx) => {
                const filled = idx < hud.hull;
                return (
                  <svg
                    key={idx}
                    viewBox="0 0 24 24"
                    className={`hull-pip-svg w-4 h-4 sm:w-5 sm:h-5 ${
                      filled ? 'hull-pip-active' : 'opacity-65'
                    }`}
                    aria-hidden="true"
                  >
                    <path
                      d="M12 2.5L20 6v5.8c0 5-3.4 8.6-8 10.2-4.6-1.6-8-5.2-8-10.2V6l8-3.5z"
                      fill={filled ? hullActiveFill : palette.hullEmptyFill}
                      stroke={filled ? palette.hullStroke : palette.hullEmptyStroke}
                      strokeWidth="2"
                    />
                    {filled && (
                      <path
                        d="M8.5 7.5L12 6l3.5 1.5"
                        fill="none"
                        stroke={palette.hullHighlight}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                );
              })}
            </div>
          </div>

          {hud.maxShield > 0 && (
            <>
              <div
                className="h-7 w-px hidden sm:block"
                style={{ backgroundColor: palette.divider }}
                aria-hidden="true"
              />
              <div
                className="flex flex-col"
                aria-label={`Pressure shield ${hud.shield} of ${hud.maxShield}`}
                data-testid="hud-shield-indicator"
              >
                <span
                  className="text-[10px] font-mono-num tracking-wider font-bold"
                  style={{ color: palette.shieldText }}
                >
                  SHIELD {hud.shield}/{hud.maxShield}
                </span>
                <div className="flex items-center gap-1 mt-0.5">
                  {Array.from({ length: hud.maxShield }).map((_, idx) => {
                    const active = idx < hud.shield;
                    return (
                      <svg
                        key={idx}
                        viewBox="0 0 24 24"
                        className="w-4 h-4 sm:w-5 sm:h-5"
                        aria-hidden="true"
                      >
                        <polygon
                          points="12,2 21,7 21,17 12,22 3,17 3,7"
                          fill={active ? palette.shieldFill : palette.hullEmptyFill}
                          stroke={active ? palette.shieldStroke : palette.hullEmptyStroke}
                          strokeWidth="2"
                        />
                        {active && (
                          <polygon
                            points="12,6 17,9 17,15 12,18 7,15 7,9"
                            fill={palette.shieldInner}
                            fillOpacity="0.45"
                          />
                        )}
                      </svg>
                    );
                  })}
                </div>
                {hud.shield < hud.maxShield && hud.shieldRechargeRatio > 0 && (
                  <div
                    className="relative h-1 w-full rounded-xs border overflow-hidden mt-0.5"
                    style={{
                      backgroundColor: palette.barTrackBg,
                      borderColor: palette.barTrackBorder,
                    }}
                  >
                    <div
                      className="absolute inset-y-0 left-0 origin-left"
                      style={{
                        width: '100%',
                        transform: `scaleX(${hud.shieldRechargeRatio})`,
                        backgroundColor: palette.shieldFill,
                      }}
                    />
                  </div>
                )}
              </div>
            </>
          )}

          <div
            className="h-7 w-px hidden sm:block"
            style={{ backgroundColor: palette.divider }}
            aria-hidden="true"
          />

          {/* Compressed Air Reserve Bar with Glowing Thresholds & Trailing Ghost Drain */}
          <div
            className="flex flex-col min-w-[96px] sm:min-w-[162px]"
            data-testid="hud-air-meter"
            data-air-warning={airWarningLevel}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span
                className={`hud-status-readout text-[10px] font-mono-num tracking-wider ${
                  airWarningLevel !== 'normal' ? 'font-bold' : ''
                }`}
                style={{
                  color:
                    airWarningLevel === 'normal' ? palette.textMuted : airStatusColor,
                }}
              >
                {hud.strictAirCap ? 'AIR CAP' : 'AIR TANK'}
                {airWarningLevel === 'critical'
                  ? ' · CRIT'
                  : airWarningLevel === 'warning'
                    ? ' · LOW'
                    : ''}
              </span>
              <span
                className="hud-status-readout font-mono-num text-xs font-bold"
                style={{
                  color: airStatusColor,
                  textShadow: palette.textGlow,
                }}
              >
                {Math.round(hud.air)}/{hud.maxAir}
              </span>
            </div>
            <div
              className="air-meter-track relative h-2.5 w-full rounded-sm border overflow-hidden mt-1"
              style={{
                backgroundColor: palette.barTrackBg,
                borderColor:
                  airWarningLevel === 'critical'
                    ? `${palette.textDanger}b8`
                    : airWarningLevel === 'warning'
                      ? `${palette.textWarning}a6`
                      : palette.barTrackBorder,
              }}
            >
              <div
                className="absolute inset-y-0 left-0 transition-transform duration-200 origin-left"
                style={{
                  width: '100%',
                  transform: `scaleX(${Math.max(airRatio, ghostAirRatio)})`,
                  backgroundColor: palette.airGhost,
                }}
              />
              <div
                className="air-meter-fill absolute inset-y-0 left-0 origin-left"
                style={{
                  width: '100%',
                  transform: `scaleX(${airRatio})`,
                  backgroundColor:
                    airWarningLevel === 'critical'
                      ? palette.airLowFill
                      : airWarningLevel === 'warning'
                        ? palette.textWarning
                        : palette.airFill,
                }}
              />
              {/* 15% critical & 35% warning threshold tick markers */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 w-px z-10"
                style={{
                  left: '15%',
                  backgroundColor: `${palette.textDanger}b5`,
                  boxShadow: `0 0 4px ${palette.textDanger}`,
                }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 w-px z-10"
                style={{
                  left: '35%',
                  backgroundColor: `${palette.textWarning}99`,
                  boxShadow: `0 0 4px ${palette.textWarning}`,
                }}
              />
            </div>
            {hud.air <= 0 && hud.strictAirCap ? (
              <span
                className="text-[10px] font-mono-num font-bold mt-0.5"
                style={{ color: palette.textDanger }}
              >
                OUT OF AIR · DRIFTING
              </span>
            ) : hud.parAir !== null ? (
              <div
                className="flex items-center justify-between gap-2 text-[10px] font-mono-num mt-0.5"
                data-testid="hud-par-air"
              >
                <span style={{ color: palette.textMuted }}>
                  USED {Math.round(hud.airConsumed)}/{hud.parAir}
                </span>
                <span
                  className="font-bold"
                  style={{
                    color:
                      Math.round(hud.airConsumed) <= hud.parAir
                        ? palette.textGood
                        : palette.textDanger,
                  }}
                >
                  {Math.round(hud.airConsumed) <= hud.parAir ? 'PAR OK' : 'OVER'}
                </span>
              </div>
            ) : null}
          </div>

          {hud.activeTimers.length > 0 && (
            <>
              <div
                className="h-7 w-px hidden sm:block"
                style={{ backgroundColor: palette.divider }}
                aria-hidden="true"
              />
              <div className="flex items-center gap-3">
                {hud.activeTimers.map((tm) => {
                  const urgent = tm.timeRemaining <= 2.5;
                  return (
                    <div key={tm.id} className="flex flex-col">
                      <span
                        className="text-[10px] font-mono-num tracking-wider whitespace-nowrap"
                        style={{ color: palette.textMuted }}
                      >
                        {tm.label}
                      </span>
                      <span
                        className="font-mono-num text-xs font-bold whitespace-nowrap"
                        style={{
                          color: urgent ? palette.textDanger : palette.textGood,
                          textShadow: palette.textGlow,
                        }}
                      >
                        {tm.timeRemaining.toFixed(1)}s
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Top-Right Cluster: Timer, Best Time, Score & Utility Buttons */}
        <div className="flex items-center gap-2">
          <div
            className={`flex items-center gap-4 px-3.5 py-1.5 rounded-md border ${scanlineCls}`}
            style={panelSurface}
          >
            <div className="flex flex-col items-end">
              <span
                className="text-[10px] font-mono-num tracking-wider"
                style={{ color: palette.textMuted }}
              >
                TIME
              </span>
              <span
                className="font-mono-num font-bold text-lg sm:text-xl leading-none"
                style={{
                  color: lowTime ? palette.textDanger : palette.textPrimary,
                  textShadow: palette.textGlow,
                }}
              >
                {timeInt}s
              </span>
            </div>
            {hud.parTime !== null && (
              <>
                <div
                  className="h-7 w-px hidden md:block"
                  style={{ backgroundColor: palette.divider }}
                  aria-hidden="true"
                />
                <div className="hidden md:flex flex-col items-end" data-testid="hud-par-time">
                  <span
                    className="text-[10px] font-mono-num tracking-wider"
                    style={{ color: palette.textMuted }}
                  >
                    PAR {hud.parTime}s
                  </span>
                  <span
                    className="font-mono-num font-bold text-xs leading-none mt-1 whitespace-nowrap"
                    style={{
                      color:
                        hud.elapsed <= hud.parTime + 0.05
                          ? palette.textGood
                          : palette.textDanger,
                    }}
                  >
                    {Math.floor(hud.elapsed)}s · {hud.elapsed <= hud.parTime + 0.05 ? 'ON PAR' : 'OVER'}
                  </span>
                </div>
              </>
            )}
            {stageRecord?.bestTime != null && !hud.isCustomLevel && (
              <>
                <div
                  className="h-7 w-px hidden md:block"
                  style={{ backgroundColor: palette.divider }}
                  aria-hidden="true"
                />
                <div className="hidden md:flex flex-col items-end">
                  <span
                    className="text-[10px] font-mono-num tracking-wider"
                    style={{ color: palette.textMuted }}
                  >
                    BEST TIME
                  </span>
                  <span
                    className="font-mono-num font-bold text-sm leading-none mt-0.5"
                    style={{ color: palette.textGood }}
                  >
                    {formatClearTime(stageRecord.bestTime)}
                  </span>
                </div>
              </>
            )}
            <div
              className="h-7 w-px"
              style={{ backgroundColor: palette.divider }}
              aria-hidden="true"
            />
            <div className="flex flex-col items-end">
              <span
                className="text-[10px] font-mono-num tracking-wider"
                style={{ color: palette.textMuted }}
              >
                SCORE
              </span>
              <span
                className="font-mono-num font-bold text-lg sm:text-xl leading-none"
                style={{ color: palette.textScore, textShadow: palette.textGlow }}
              >
                {Math.round(hud.score)}
              </span>
            </div>
          </div>

          {/* Square SVG Utility Buttons (Settings, Mute [M], Pause [P], Restart [R]) */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            {dailyDiveMeta && onOpenDailyHub ? (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-daily-hub-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenDailyHub();
                }}
                className="flex items-center justify-center h-10 px-3 rounded-md border transition-colors cursor-pointer text-xs font-mono-num font-bold whitespace-nowrap"
                style={{
                  background: palette.sonarReadyBg,
                  borderColor: palette.sonarReadyBorder,
                  color: palette.textAccent,
                }}
              >
                Daily Hub
              </button>
            ) : (
              hud.isCustomLevel &&
              onReturnEditor && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-return-editor-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onReturnEditor();
                  }}
                  className="flex items-center justify-center h-10 px-3 rounded-md border transition-colors cursor-pointer text-xs font-mono-num font-bold whitespace-nowrap"
                  style={{
                    background: palette.sonarReadyBg,
                    borderColor: palette.sonarReadyBorder,
                    color: palette.textAccent,
                  }}
                >
                  {hud.expedition ? 'Expeditions' : 'Edit Level'}
                </button>
              )
            )}
            <button
              type="button"
              tabIndex={-1}
              data-testid="fx-settings-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenFxPanel();
              }}
              aria-label="HUD and visual settings"
              title="Settings: HUD Theme & Particle FX"
              className="flex items-center justify-center w-10 h-10 rounded-md border transition-colors cursor-pointer"
              style={{
                ...utilityBtnStyle,
                color: palette.textAccent,
              }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 7h10M18 7h2M4 17h4M12 17h8M4 12h16" strokeLinecap="round" />
                <circle cx="16" cy="7" r="2" fill="currentColor" />
                <circle cx="10" cy="17" r="2" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={isMuted ? 'Unmute sound' : 'Mute sound'}
              title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
              className="flex items-center justify-center w-10 h-10 rounded-md border transition-colors cursor-pointer"
              style={utilityBtnStyle}
            >
              {isMuted ? (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" strokeLinejoin="round" />
                  <path d="M22 9l-6 6M16 9l6 6" strokeLinecap="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" strokeLinejoin="round" />
                  <path d="M15.5 8.5a5 5 0 010 7" strokeLinecap="round" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Pause game"
              title="Pause (P / Esc)"
              className="flex items-center justify-center w-10 h-10 rounded-md border transition-colors cursor-pointer"
              style={utilityBtnStyle}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="Restart level"
              title="Restart (R)"
              className="flex items-center justify-center w-10 h-10 rounded-md border transition-colors cursor-pointer"
              style={utilityBtnStyle}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M4 12a8 8 0 102.3-5.6L4 8.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 4v4.5h4.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Right-Margin Dynamic Depth Profile Graph (pressure tiers & real-time trench hazards) */}
      {hud.depthProfile && (
        <div className="flex justify-end items-center my-auto">
          <DepthProfileGraph
            profile={hud.depthProfile}
            levelKey={`${hud.levelIndex}:${hud.levelName}`}
            elapsed={hud.elapsed}
            depthMeters={hud.depthMeters}
            pressureAtm={hud.pressureAtm}
            pressureZone={hud.pressureZone}
            panelSurface={panelSurface}
            scanlineCls={scanlineCls}
            palette={palette}
          />
        </div>
      )}

      {/* Bottom Perimeter Strip: Ballast Density Instrument + Sonar Tuner + Purge + Pod Switcher */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-2.5">
        <div
          className={`flex items-center gap-3 px-3 py-2 rounded-md border shrink-0 ${scanlineCls}`}
          style={panelSurface}
        >
          <div className="flex flex-col min-w-[146px] shrink-0">
            <div className="flex items-baseline justify-between gap-2">
              <span
                className="text-[10px] font-mono-num tracking-wider whitespace-nowrap"
                style={{ color: palette.textMuted }}
              >
                BALLAST ρ
              </span>
              <span
                className="text-[11px] font-mono-num font-bold whitespace-nowrap"
                style={{ color: densityColor, textShadow: palette.textGlow }}
              >
                {density.toFixed(2)} · {densityLabel}
              </span>
            </div>
            <div
              className="relative h-2 w-full rounded-sm border mt-1"
              style={{
                backgroundColor: palette.barTrackBg,
                borderColor: palette.barTrackBorder,
              }}
            >
              <div
                className="absolute top-0 bottom-0 left-1/2 w-0.5 opacity-70"
                style={{ backgroundColor: palette.textGood }}
                aria-hidden="true"
              />
              <div
                className="absolute top-1/2 w-2.5 h-3.5 rounded-xs border"
                style={{
                  left: `${densityPercent}%`,
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: densityColor,
                  borderColor: palette.hullStroke,
                }}
              />
            </div>
          </div>

          <div
            className="hidden md:block h-7 w-px shrink-0"
            style={{ backgroundColor: palette.divider }}
            aria-hidden="true"
          />

          {/* Live Hydrostatic Depth & Atmospheric Water Pressure Instrument */}
          <div
            className="hidden md:flex flex-col min-w-[100px] shrink-0"
            data-testid="hud-pressure-gauge"
            data-pressure-warning={pressureWarning}
            aria-label={`Depth ${Math.round(hud.depthMeters)} meters, pressure ${hud.pressureAtm.toFixed(1)} atmospheres`}
            title={`Hydrostatic Pressure: ${hud.pressureAtm.toFixed(2)} ATM (${hud.pressureZone.toUpperCase()})`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span
                className="text-[10px] font-mono-num tracking-wider whitespace-nowrap"
                style={{ color: palette.textMuted }}
              >
                {Math.round(hud.depthMeters)}m
              </span>
              <span
                className="text-[11px] font-mono-num font-bold whitespace-nowrap"
                style={{ color: pressureColor, textShadow: palette.textGlow }}
              >
                {hud.pressureAtm.toFixed(1)} ATM
              </span>
            </div>
            <div
              className="depth-gauge-track relative h-2 w-full rounded-sm border mt-1 overflow-hidden"
              style={{
                backgroundColor: palette.barTrackBg,
                borderColor: palette.barTrackBorder,
              }}
            >
              <div
                className="depth-gauge-liquid h-full"
                style={{
                  width: `${pressurePercent}%`,
                  backgroundColor: pressureColor,
                }}
              />
            </div>
          </div>

          <div
            className="h-7 w-px"
            style={{ backgroundColor: palette.divider }}
            aria-hidden="true"
          />

          {/* Active Sonar Pulse Instrument + 3-Band Frequency Tuner */}
          <div className="pointer-events-auto flex items-center gap-1.5" data-testid="hud-sonar-cluster">
            <div
              className="flex flex-col gap-0.5"
              role="group"
              aria-label="Sonar frequency band"
              title="Tune Sonar Band [F] · Aim Beam with Mouse or Z/V"
            >
              {(
                [
                  {
                    id: 'wide',
                    label: 'OMNI',
                    activeStyle: {
                      background: palette.sonarReadyBg,
                      borderColor: palette.textGood,
                      color: palette.textPrimary,
                    },
                  },
                  {
                    id: 'low',
                    label: '0.6k LO',
                    activeStyle: {
                      background: '#3A270E',
                      borderColor: '#F59E0B',
                      color: '#FDE68A',
                    },
                  },
                  {
                    id: 'high',
                    label: '4.2k HI',
                    activeStyle: {
                      background: '#2B1742',
                      borderColor: '#C084FC',
                      color: '#E9D5FF',
                    },
                  },
                ] as const
              ).map((band) => {
                const selected = hud.sonarFrequency === band.id;
                return (
                  <button
                    key={band.id}
                    type="button"
                    tabIndex={-1}
                    data-testid={`hud-sonar-freq-${band.id}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSetSonarFrequency(band.id);
                    }}
                    className="px-1.5 py-0.5 rounded-xs border font-mono-num text-[9px] font-bold leading-none whitespace-nowrap transition-colors cursor-pointer"
                    style={
                      selected
                        ? band.activeStyle
                        : {
                            background: palette.podInactiveBg,
                            borderColor: palette.podInactiveBorder,
                            color: palette.podInactiveText,
                          }
                    }
                  >
                    {band.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-sonar-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerSonar();
              }}
              disabled={hud.sonarCooldown > 0.02}
              aria-label="Trigger active sonar pulse"
              title="Active Sonar Pulse (Q / E) · Cycle Band (F) · Aim (Mouse or Z/V)"
              className={`flex flex-col min-w-[110px] px-2.5 py-1 rounded-sm border transition-colors text-left ${
                hud.sonarCooldown <= 0.02 ? 'cursor-pointer' : 'cursor-default'
              }`}
              style={
                hud.sonarCooldown <= 0.02
                  ? hud.sonarFrequency === 'low'
                    ? { background: '#2C1E0D', borderColor: 'rgba(245, 158, 11, 0.78)' }
                    : hud.sonarFrequency === 'high'
                      ? { background: '#221336', borderColor: 'rgba(192, 132, 252, 0.78)' }
                      : { background: palette.sonarReadyBg, borderColor: palette.sonarReadyBorder }
                  : { background: palette.podInactiveBg, borderColor: palette.podInactiveBorder }
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="flex items-center gap-1 text-[10px] font-mono-num font-bold tracking-wider whitespace-nowrap"
                  style={{
                    color:
                      hud.sonarFrequency === 'low'
                        ? '#FDE68A'
                        : hud.sonarFrequency === 'high'
                          ? '#E9D5FF'
                          : palette.sonarActiveText,
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-3.5 h-3.5 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="3" />
                    <path d="M12 5a7 7 0 017 7M12 2a10 10 0 0110 10" strokeLinecap="round" />
                  </svg>
                  <span>SONAR [Q]</span>
                </span>
                <span
                  className="text-[10px] font-mono-num font-bold whitespace-nowrap"
                  style={{
                    color: hud.sonarActive
                      ? hud.sonarFrequency === 'low'
                        ? '#FDE68A'
                        : hud.sonarFrequency === 'high'
                          ? '#C084FC'
                          : palette.textAccent
                      : hud.sonarCooldown <= 0.02
                        ? palette.textGood
                        : palette.textMuted,
                  }}
                >
                  {hud.sonarActive
                    ? hud.sonarFrequency === 'wide'
                      ? 'PING'
                      : 'SWEEP'
                    : hud.sonarCooldown <= 0.02
                      ? 'READY'
                      : `${hud.sonarCooldown.toFixed(1)}s`}
                </span>
              </div>
              <div
                className="relative h-1.5 w-full rounded-xs border overflow-hidden mt-1"
                style={{
                  backgroundColor: palette.barTrackBg,
                  borderColor: palette.barTrackBorder,
                }}
              >
                <div
                  className="absolute inset-y-0 left-0 origin-left transition-transform duration-75"
                  style={{
                    width: '100%',
                    transform: `scaleX(${
                      hud.sonarMaxCooldown > 0
                        ? Math.max(0, Math.min(1, 1 - hud.sonarCooldown / hud.sonarMaxCooldown))
                        : 1
                    })`,
                    backgroundColor:
                      hud.sonarFrequency === 'low'
                        ? '#F59E0B'
                        : hud.sonarFrequency === 'high'
                          ? '#C084FC'
                          : hud.sonarCooldown <= 0.02
                            ? palette.sonarBarReady
                            : palette.sonarBarCharging,
                  }}
                />
              </div>
            </button>
          </div>

          <div
            className="h-7 w-px"
            style={{ backgroundColor: palette.divider }}
            aria-hidden="true"
          />

          {/* Emergency Ballast Purge Control: Vent Cargo Credits OR Compressed Air for Rapid Ascent */}
          <div
            className="pointer-events-auto flex items-center gap-1.5"
            data-testid="hud-purge-control"
          >
            <div className="flex flex-col gap-0.5" role="group" aria-label="Purge fuel source">
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-purge-mode-cargo"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSetEmergencyPurgeMode('cargo');
                }}
                title="Purge Cargo Credits (C to toggle)"
                className="px-1.5 py-0.5 rounded-xs border font-mono-num text-[9px] font-bold leading-none whitespace-nowrap transition-colors cursor-pointer"
                style={
                  hud.emergencyPurgeMode === 'cargo'
                    ? {
                        background: palette.purgeReadyBg,
                        borderColor: palette.purgeCostCargo,
                        color: palette.purgeCostCargo,
                      }
                    : {
                        background: palette.podInactiveBg,
                        borderColor: palette.podInactiveBorder,
                        color: palette.podInactiveText,
                      }
                }
              >
                CRGO {hud.cargoCredits}
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-purge-mode-air"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSetEmergencyPurgeMode('air');
                }}
                title="Purge Compressed Air (C to toggle)"
                className="px-1.5 py-0.5 rounded-xs border font-mono-num text-[9px] font-bold leading-none whitespace-nowrap transition-colors cursor-pointer"
                style={
                  hud.emergencyPurgeMode === 'air'
                    ? {
                        background: palette.sonarReadyBg,
                        borderColor: palette.purgeCostAir,
                        color: palette.purgeCostAir,
                      }
                    : {
                        background: palette.podInactiveBg,
                        borderColor: palette.podInactiveBorder,
                        color: palette.podInactiveText,
                      }
                }
              >
                AIR {Math.round(hud.air)}
              </button>
            </div>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-purge-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerEmergencyPurge();
              }}
              disabled={!purgeReady}
              aria-label="Trigger emergency ballast purge for rapid ascent"
              title="Emergency Ballast Purge [X] · Toggle Cargo/Air [C]"
              className={`flex flex-col min-w-[112px] px-2.5 py-1 rounded-sm border transition-colors text-left ${
                purgeReady ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'
              }`}
              style={
                hud.emergencyAscentActive || purgeReady
                  ? {
                      background: palette.purgeReadyBg,
                      borderColor: hud.emergencyAscentActive
                        ? palette.purgeCostCargo
                        : palette.purgeReadyBorder,
                    }
                  : {
                      background: palette.podInactiveBg,
                      borderColor: palette.podInactiveBorder,
                    }
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="flex items-center gap-1 text-[10px] font-mono-num font-bold tracking-wider whitespace-nowrap"
                  style={{ color: palette.purgeText }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: palette.purgeCostCargo }}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    aria-hidden="true"
                  >
                    <path d="M12 19V5M6 11l6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>PURGE [X]</span>
                </span>
                <span
                  className="text-[10px] font-mono-num font-bold whitespace-nowrap"
                  style={{
                    color:
                      hud.emergencyAscentActive || effectivePurgeMode === 'cargo'
                        ? palette.purgeCostCargo
                        : effectivePurgeMode === 'air'
                          ? palette.purgeCostAir
                          : palette.textMuted,
                  }}
                >
                  {purgeCostText}
                </span>
              </div>
              <div
                className="relative h-1.5 w-full rounded-xs border overflow-hidden mt-1"
                style={{
                  backgroundColor: palette.barTrackBg,
                  borderColor: palette.barTrackBorder,
                }}
              >
                <div
                  className="absolute inset-y-0 left-0 origin-left transition-transform duration-75"
                  style={{
                    width: '100%',
                    transform: `scaleX(${
                      effectivePurgeMode === null
                        ? 0
                        : hud.emergencyPurgeMaxCooldown > 0
                          ? Math.max(
                              0,
                              Math.min(
                                1,
                                1 - hud.emergencyPurgeCooldown / hud.emergencyPurgeMaxCooldown
                              )
                            )
                          : 1
                    })`,
                    backgroundColor:
                      effectivePurgeMode === 'cargo'
                        ? palette.purgeBarCargo
                        : palette.purgeBarAir,
                  }}
                />
              </div>
            </button>
          </div>

          {hud.capsules.length > 1 && (
            <>
              <div
                className="h-7 w-px"
                style={{ backgroundColor: palette.divider }}
                aria-hidden="true"
              />
              <div className="flex items-center gap-1.5 pointer-events-auto">
                {hud.capsules.map((cap, idx) => {
                  const selected = idx === hud.activeCapsuleIndex;
                  return (
                    <button
                      key={cap.id}
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectSlot(cap.slotNumber);
                      }}
                      className="px-2.5 py-1.5 rounded-sm font-mono-num text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap"
                      style={
                        selected
                          ? {
                              background: palette.podActiveBg,
                              color: palette.podActiveText,
                              borderColor: palette.podActiveBorder,
                            }
                          : {
                              background: palette.podInactiveBg,
                              color: palette.podInactiveText,
                              borderColor: palette.podInactiveBorder,
                            }
                      }
                    >
                      [{cap.slotNumber}] {cap.role === 'core' ? 'Core' : 'Anchor'}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Desktop Compact Objective Hint (Bottom Right, toggleable in HUD settings) */}
        {hudConfig.showObjectiveHint && (
          <div
            className={`hidden xl:flex items-center gap-3 px-3 py-1.5 rounded-md border text-xs min-w-0 max-w-[360px] ${scanlineCls}`}
            style={{
              ...panelSurface,
              color: palette.textMuted,
            }}
            title={hud.objectiveHint}
            data-testid="hud-objective-hint"
          >
            <span className="truncate">{hud.objectiveHint}</span>
          </div>
        )}

        {/* Mobile Touch Controls */}
        <div className="flex md:hidden items-center justify-between gap-2 pointer-events-auto">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Trim left"
              onPointerDown={() => onTouchControl('trimLeft', true)}
              onPointerUp={() => onTouchControl('trimLeft', false)}
              onPointerLeave={() => onTouchControl('trimLeft', false)}
              onPointerCancel={() => onTouchControl('trimLeft', false)}
              className="w-11 h-11 rounded-md border font-bold"
              style={utilityBtnStyle}
            >
              ←
            </button>
            <button
              type="button"
              aria-label="Trim right"
              onPointerDown={() => onTouchControl('trimRight', true)}
              onPointerUp={() => onTouchControl('trimRight', false)}
              onPointerLeave={() => onTouchControl('trimRight', false)}
              onPointerCancel={() => onTouchControl('trimRight', false)}
              className="w-11 h-11 rounded-md border font-bold"
              style={utilityBtnStyle}
            >
              →
            </button>
            <button
              type="button"
              aria-label="Trigger sonar pulse"
              onClick={onTriggerSonar}
              disabled={hud.sonarCooldown > 0.02}
              className="h-11 px-3 rounded-md border text-xs font-bold"
              style={{
                background: hud.sonarCooldown <= 0.02 ? palette.sonarReadyBg : palette.podInactiveBg,
                borderColor: hud.sonarCooldown <= 0.02 ? palette.sonarReadyBorder : palette.podInactiveBorder,
                color: hud.sonarCooldown <= 0.02 ? palette.textAccent : palette.textMuted,
              }}
            >
              {hud.sonarCooldown <= 0.02 ? 'Sonar' : `${hud.sonarCooldown.toFixed(0)}s`}
            </button>
            <button
              type="button"
              aria-label="Emergency ballast purge"
              onClick={onTriggerEmergencyPurge}
              disabled={!purgeReady}
              className="h-11 px-2.5 rounded-md border text-xs font-bold"
              style={{
                background: purgeReady ? palette.purgeReadyBg : palette.podInactiveBg,
                borderColor: purgeReady ? palette.purgeReadyBorder : palette.podInactiveBorder,
                color: purgeReady ? palette.purgeCostCargo : palette.textMuted,
              }}
            >
              Purge ↑
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Flood ballast to sink"
              onPointerDown={() => onTouchControl('flood', true)}
              onPointerUp={() => onTouchControl('flood', false)}
              onPointerLeave={() => onTouchControl('flood', false)}
              onPointerCancel={() => onTouchControl('flood', false)}
              className="h-11 px-3.5 rounded-md border text-xs font-bold"
              style={{
                background: palette.podInactiveBg,
                borderColor: palette.densitySink,
                color: palette.textPrimary,
              }}
            >
              Sink ↓
            </button>
            <button
              type="button"
              aria-label="Lock neutral buoyancy"
              onPointerDown={() => onTouchControl('neutralize', true)}
              onPointerUp={() => onTouchControl('neutralize', false)}
              onPointerLeave={() => onTouchControl('neutralize', false)}
              onPointerCancel={() => onTouchControl('neutralize', false)}
              className="h-11 px-3 rounded-md border text-xs font-bold"
              style={{
                background: palette.sonarReadyBg,
                borderColor: palette.textGood,
                color: palette.textGood,
              }}
            >
              Hold
            </button>
            <button
              type="button"
              aria-label="Inflate ballast to rise"
              onPointerDown={() => onTouchControl('inflate', true)}
              onPointerUp={() => onTouchControl('inflate', false)}
              onPointerLeave={() => onTouchControl('inflate', false)}
              onPointerCancel={() => onTouchControl('inflate', false)}
              className="h-11 px-3.5 rounded-md border text-xs font-bold"
              style={{
                background: palette.podActiveBg,
                borderColor: palette.podActiveBorder,
                color: palette.podActiveText,
              }}
            >
              Rise ↑
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import { PilotBadgeDefinition } from '../game/achievements';
import {
  createInitialDailyMissionsStore,
  evaluateDailyMissions,
} from '../game/dailyMissions';
import {
  createInitialDailyStreakStore,
  evaluateDailyStreak,
  recordDailyLogin,
} from '../game/dailyStreak';
import { LEVELS } from '../game/levels';
import { formatClearTime } from '../game/storage';
import { LevelRecord } from '../game/types';
import {
  DailyMissionLogPanel,
  DailyMissionsSummaryView,
} from './DailyMissionLogPanel';
import type { DailyStreakSummaryView } from './DailyStreakModal';
import { resolveBadgePalette } from './holographicBadgeUtils';
import {
  EquippedBadgeFxOverlay,
  getTierGlowVars,
  PilotBadgeEmblem,
  useHolographicTilt,
} from './PilotBadgeEffects';

interface TitleOverlayProps {
  highestUnlockedLevel: number;
  records: Record<number, LevelRecord>;
  leaderboardCount: number;
  salvagedCredits: number;
  pilotName: string;
  equippedBadge: PilotBadgeDefinition;
  achievementsUnlockedCount: number;
  achievementsTotalCount: number;
  achievementsUnclaimedCount: number;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenFxPanel: () => void;
  onOpenUpgradeBay: () => void;
  onOpenAchievements: () => void;
  onOpenLeaderboard: (filter?: number | 'all') => void;
  onOpenCodex: () => void;
  codexDiscoveredCount: number;
  codexTotalCount: number;
  onOpenSandbox: () => void;
  onOpenDailyDive: () => void;
  dailySeed: string;
  dailyMissionsSummary?: DailyMissionsSummaryView;
  dailyStreakSummary?: DailyStreakSummaryView;
  onClaimDailyMission?: (missionId: string) => void;
  onClaimAllDailyMissions?: () => void;
  onOpenDailyStreak?: () => void;
  onClaimDailyLogin?: () => void;
  onClaimStreakMilestone?: (milestoneId: string) => void;
  onStartLevel: (levelIndex: number) => void;
}

export function TitleOverlay({
  highestUnlockedLevel,
  records,
  leaderboardCount,
  salvagedCredits,
  pilotName,
  equippedBadge,
  achievementsUnlockedCount,
  achievementsTotalCount,
  achievementsUnclaimedCount,
  isMuted,
  onToggleMute,
  onOpenFxPanel,
  onOpenUpgradeBay,
  onOpenAchievements,
  onOpenLeaderboard,
  onOpenCodex,
  codexDiscoveredCount,
  codexTotalCount,
  onOpenSandbox,
  onOpenDailyDive,
  dailySeed,
  dailyMissionsSummary,
  dailyStreakSummary,
  onClaimDailyMission,
  onClaimAllDailyMissions,
  onOpenDailyStreak,
  onClaimDailyLogin,
  onClaimStreakMilestone,
  onStartLevel,
}: TitleOverlayProps) {
  const [selectedLevel, setSelectedLevel] = useState(0);
  const fallbackDailyMissions = useMemo(
    () => evaluateDailyMissions(createInitialDailyMissionsStore()),
    []
  );
  const fallbackDailyStreak = useMemo(
    () => evaluateDailyStreak(recordDailyLogin(createInitialDailyStreakStore()).nextStore),
    []
  );
  const activeDailyMissions = dailyMissionsSummary ?? fallbackDailyMissions;
  const activeDailyStreak = dailyStreakSummary ?? fallbackDailyStreak;
  const activeSkinId = activeDailyStreak.equippedSkin?.id;
  const selectedCfg = LEVELS[selectedLevel] ?? LEVELS[0];
  const isSelectedUnlocked = Boolean(
    selectedCfg && (selectedCfg.unlockedByDefault || selectedCfg.index <= highestUnlockedLevel)
  );
  const clampedSelection = isSelectedUnlocked ? selectedLevel : 0;
  const activeCfg = LEVELS[clampedSelection] ?? LEVELS[0];
  const activeRecord = records[activeCfg.levelNumber];
  const clearedStages = LEVELS.filter((lvl) => (records[lvl.levelNumber]?.clears ?? 0) > 0).length;
  const equippedTierPalette = resolveBadgePalette(equippedBadge.tier, activeSkinId);
  const titleBadgeTilt = useHolographicTilt<HTMLButtonElement>({
    enabled: true,
    maxTiltDeg: 10,
  });

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none px-4 py-3 sm:px-8 sm:py-5">
      {/* Top utility row: Active Pilot Crest & Daily Streak Tracker on left + Upgrade Bay, Trophies, Encyclopedia, Leaderboard, Settings, Mute on right */}
      <div className="flex justify-between items-center gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            ref={titleBadgeTilt.ref}
            type="button"
            tabIndex={-1}
            data-testid="title-pilot-badge-btn"
            data-tilting={titleBadgeTilt.isTilting ? 'true' : undefined}
            style={getTierGlowVars(equippedBadge.tier, activeSkinId)}
            {...titleBadgeTilt.pointerHandlers}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenAchievements();
            }}
            title="Open Achievements & Pilot Badges"
            className={`pointer-events-auto badge-holo-card relative overflow-hidden flex items-center gap-2.5 h-10 pl-2 pr-3.5 rounded-md ${equippedTierPalette.equippedSurface} border ${equippedTierPalette.equippedBorder} text-left cursor-pointer whitespace-nowrap`}
          >
            <EquippedBadgeFxOverlay
              tier={equippedBadge.tier}
              density="compact"
              skinId={activeSkinId}
            />
            <div className="badge-holo-content relative z-10 flex items-center gap-2.5">
              <PilotBadgeEmblem
                insignia={equippedBadge.insignia}
                tier={equippedBadge.tier}
                skinId={activeSkinId}
                size={28}
                equipped
              />
              <div className="leading-tight">
                <div className="text-[11px] font-display font-bold text-[#F4F9FC] drop-shadow-sm">
                  {pilotName}
                </div>
                <div className={`text-[10px] font-mono-num font-semibold ${equippedTierPalette.text}`}>
                  {equippedBadge.name}
                  {activeSkinId && activeSkinId !== 'skin-standard'
                    ? ` · ${activeDailyStreak.equippedSkin.name}`
                    : ''}
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="title-daily-streak-tracker"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenDailyStreak?.();
            }}
            title="Daily Streak Bonus & Rare Pilot Badge Skins"
            className={`pointer-events-auto flex items-center gap-2 h-10 px-3 rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              activeDailyStreak.totalClaimableCredits > 0
                ? 'bg-[#1F2418]/95 border-[#FFD166]/75 text-[#FFE59B] hover:border-[#FFD166]'
                : 'bg-[#0C1F2E]/92 border-[#E5A135]/45 text-[#E6F1F5] hover:border-[#FFD166]'
            }`}
          >
            <Flame className="w-4 h-4 text-[#FFD166] shrink-0" aria-hidden="true" />
            <div className="leading-tight text-left">
              <div className="flex items-center gap-1.5 font-mono-num text-[11px] font-bold">
                <span>{activeDailyStreak.loginStreak}d Streak</span>
                <span className="text-[#7FA2B8]">·</span>
                <span className="text-[#FF8AA5]">{activeDailyStreak.missionClearStreak}d Clear</span>
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                  const active = day <= activeDailyStreak.combinedStreak;
                  const loginOnly = !active && day <= activeDailyStreak.loginStreak;
                  return (
                    <span
                      key={day}
                      className={`h-1 w-2.5 rounded-full ${
                        active
                          ? 'bg-[#2EE6A6]'
                          : loginOnly
                            ? 'bg-[#FFD166]/80'
                            : 'bg-[#1E394B]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
            {activeDailyStreak.totalClaimableCredits > 0 ? (
              <span className="ml-0.5 px-1.5 py-0.5 rounded bg-[#E5A135] text-[#07131D] font-mono-num text-[10px] font-extrabold">
                +{activeDailyStreak.totalClaimableCredits} CR
              </span>
            ) : activeDailyStreak.nextMilestone ? (
              <span className="ml-0.5 font-mono-num text-[10px] text-[#8CEBFF]">
                {activeDailyStreak.nextMilestone.daysRequired}d Skin
              </span>
            ) : null}
          </button>
        </div>

        <div className="flex justify-end items-center gap-2 flex-wrap">
          <button
            type="button"
            tabIndex={-1}
            data-testid="open-upgrade-bay-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenUpgradeBay();
            }}
            className="pointer-events-auto flex items-center gap-2 h-10 px-3.5 rounded-md bg-[#1C2318]/95 border border-[#E5A135]/65 text-[#FFE29A] hover:border-[#FFD166] hover:bg-[#2B2F1D] transition-colors cursor-pointer text-xs font-mono-num font-bold whitespace-nowrap"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#FFD166]" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2.5L20 6v5.8c0 5-3.4 8.6-8 10.2-4.6-1.6-8-5.2-8-10.2V6l8-3.5z" strokeLinejoin="round" />
              <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Upgrade Bay</span>
            <span className="text-[#FFD166]">· {salvagedCredits} CR</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="open-achievements-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenAchievements();
            }}
            className="pointer-events-auto flex items-center gap-2 h-10 px-3.5 rounded-md bg-[#112432]/94 border border-[#2EE6A6]/55 text-[#E4FFF5] hover:border-[#2EE6A6] hover:bg-[#173040] transition-colors cursor-pointer text-xs font-mono-num font-bold whitespace-nowrap"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#2EE6A6]" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 15l-4.2 2.2.8-4.7-3.4-3.3 4.7-.7L12 4.2l2.1 4.3 4.7.7-3.4 3.3.8 4.7L12 15z" strokeLinejoin="round" />
              <path d="M8 21h8" strokeLinecap="round" />
            </svg>
            <span>Trophies</span>
            <span className="text-[#8BF7D0]">
              · {achievementsUnlockedCount}/{achievementsTotalCount}
            </span>
            {achievementsUnclaimedCount > 0 && (
              <span className="text-[#FFD166]">· {achievementsUnclaimedCount} Ready</span>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="open-codex-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCodex();
            }}
            className="pointer-events-auto flex items-center gap-2 h-10 px-3.5 rounded-md bg-[#0A2230]/92 border border-[#38BDF8]/55 text-[#D8F3FF] hover:border-[#67E8F9] hover:text-[#FFFFFF] transition-colors cursor-pointer text-xs font-mono-num font-bold whitespace-nowrap"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#67E8F9]" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 5.5A2.5 2.5 0 016.5 3H20v16H6.5A2.5 2.5 0 004 21.5v-16z" strokeLinejoin="round" />
              <path d="M4 18.5A2.5 2.5 0 016.5 16H20" strokeLinecap="round" />
            </svg>
            <span>Encyclopedia</span>
            <span className="text-[#67E8F9]">
              · {codexDiscoveredCount}/{codexTotalCount}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenLeaderboard('all');
            }}
            className="pointer-events-auto flex items-center gap-2 h-10 px-3.5 rounded-md bg-[#0B1C28]/90 border border-[#C99B4E]/45 text-[#E6F1F5] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer text-xs font-mono-num font-bold"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#FFD166]" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M8 21h8M12 17v4M6 4h12v5a6 6 0 01-12 0V4z" strokeLinejoin="round" />
              <path d="M6 6H3v2a3 3 0 003 3M18 6h3v2a3 3 0 01-3 3" strokeLinecap="round" />
            </svg>
            <span>Leaderboard</span>
            {leaderboardCount > 0 && (
              <span className="text-[#FFD166]">({leaderboardCount})</span>
            )}
          </button>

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
            className="pointer-events-auto flex items-center gap-1.5 h-10 px-3 rounded-md bg-[#0B1C28]/90 border border-[#C99B4E]/45 text-[#8CEBFF] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer text-xs font-mono-num font-bold whitespace-nowrap"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 7h10M18 7h2M4 17h4M12 17h8M4 12h16" strokeLinecap="round" />
              <circle cx="16" cy="7" r="2" fill="currentColor" />
              <circle cx="10" cy="17" r="2" fill="currentColor" />
            </svg>
            <span>Settings</span>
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
            className="pointer-events-auto flex items-center justify-center w-10 h-10 rounded-md bg-[#0B1C28]/90 border border-[#C99B4E]/45 text-[#E6F1F5] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer"
          >
            {isMuted ? (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" strokeLinejoin="round" />
                <path d="M22 9l-6 6M16 9l6 6" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" strokeLinejoin="round" />
                <path d="M15.5 8.5a5 5 0 010 7M19 5a9.5 9.5 0 010 14" strokeLinecap="round" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Main Title Emblem + 10-Stage Selector + Daily Mission Log Panel */}
      <div className="w-full max-w-[1220px] mx-auto my-auto min-h-0 overflow-y-auto py-1 pointer-events-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch text-center">
          <div
            className="lg:col-span-8 flex flex-col justify-between w-full px-5 py-4 sm:px-6 sm:py-5 rounded-lg border border-[#C99B4E]/40"
            style={{
              background: 'rgba(6, 18, 28, 0.88)',
              boxShadow: '0 22px 60px rgba(2, 8, 14, 0.72), inset 0 1px 0 rgba(255, 224, 150, 0.14)',
            }}
          >
          {/* Bespoke inline SVG Title Emblem */}
          <div className="flex justify-center mb-1.5">
            <svg
              viewBox="0 0 560 112"
              className="w-full max-w-[390px] h-auto"
              role="img"
              aria-label="Buoyancy Quest"
            >
              <g transform="translate(280, 20)">
                <line x1="-170" y1="0" x2="-34" y2="0" stroke="#C99B4E" strokeWidth="1.5" strokeOpacity="0.6" />
                <line x1="34" y1="0" x2="170" y2="0" stroke="#C99B4E" strokeWidth="1.5" strokeOpacity="0.6" />
                <circle cx="0" cy="0" r="16" fill="#0B2233" stroke="#E5A93B" strokeWidth="2.2" />
                <path d="M-10 2 Q-5 -3 0 2 T10 2" fill="none" stroke="#8CEBFF" strokeWidth="2" strokeLinecap="round" />
                <path d="M0 -10 L4.5 -3 L-4.5 -3 Z" fill="#FFD166" />
                <path d="M0 10 L3.5 5 L-3.5 5 Z" fill="#2EE6A6" />
              </g>

              <text
                x="280"
                y="76"
                textAnchor="middle"
                fill="#F4F9FC"
                stroke="#06111A"
                strokeWidth="7"
                paintOrder="stroke fill"
                style={{
                  fontFamily: '"Bricolage Grotesque", system-ui, sans-serif',
                  fontSize: '48px',
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                }}
              >
                BUOYANCY QUEST
              </text>

              <path
                d="M112 96 Q160 90 208 96 T304 96 T400 96 T448 96"
                fill="none"
                stroke="#2EE6A6"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeOpacity="0.85"
              />
              <circle cx="98" cy="96" r="3" fill="#E5A93B" />
              <circle cx="462" cy="96" r="3" fill="#E5A93B" />
            </svg>
          </div>

          <p className="text-xs sm:text-sm text-[#B8D4E3] max-w-xl mx-auto mb-3.5 leading-snug">
            Control ballast density to ride deep currents, operate timed locks, and dock your salvage capsule across 10 oceanic stages.
          </p>

          {/* Difficulty Tier Legend Line (clean unboxed text with separators) */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[#93B8CC] mb-2 px-0.5">
            <span>
              <span className="text-[#2EE6A6] font-bold">LEVELS 1–3 · MODERATE</span>
              {' · '}
              <span className="text-[#FF8AA5] font-bold">LEVELS 4–10 · HARD (STRICT AIR CAP)</span>
            </span>
            <span>{clearedStages}/10 CLEARED</span>
          </div>

          {/* 10-Stage Compact Grid (2 rows x 5 columns on desktop) */}
          <div
            className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-3.5"
            role="radiogroup"
            aria-label="Select Level 1 to 10"
          >
            {LEVELS.map((lvl) => {
              const locked = !lvl.unlockedByDefault && lvl.index > highestUnlockedLevel;
              const selected = clampedSelection === lvl.index;
              const isHard = lvl.difficulty === 'hard';
              const rec = records[lvl.levelNumber];
              const hasBest = Boolean(rec && rec.bestScore > 0);
              return (
                <button
                  key={lvl.id}
                  type="button"
                  disabled={locked}
                  onClick={() => setSelectedLevel(lvl.index)}
                  aria-pressed={selected}
                  className={`flex flex-col items-start text-left px-2.5 py-2 rounded-md border transition-colors ${
                    locked
                      ? 'bg-[#091520]/60 border-[#283B4A] text-[#5F7B8E] cursor-not-allowed'
                      : selected
                        ? isHard
                          ? 'bg-[#221E32] border-[#EF476F] text-[#F4F9FC] cursor-pointer'
                          : 'bg-[#123044] border-[#2EE6A6] text-[#F4F9FC] cursor-pointer'
                        : 'bg-[#0B1F2E]/88 border-[#254052] text-[#B8D4E3] hover:border-[#78BED9] cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="font-mono-num font-bold text-xs text-[#F4F9FC]">
                      L{lvl.levelNumber}
                    </span>
                    <span
                      className={`font-mono-num text-[10px] font-bold whitespace-nowrap ${
                        isHard ? 'text-[#FF8AA5]' : 'text-[#2EE6A6]'
                      }`}
                    >
                      {isHard ? 'HARD' : 'MOD'}
                    </span>
                  </div>
                  <span className="font-display font-bold text-[12px] text-[#E6F3FA] truncate w-full mt-0.5">
                    {lvl.shortName}
                  </span>
                  <div className="flex items-center justify-between w-full mt-1 font-mono-num text-[10px]">
                    {hasBest ? (
                      <>
                        <span className="text-[#FFD166] font-bold">{rec.bestScore}</span>
                        <span className="text-[#2EE6A6]">{formatClearTime(rec.bestTime)}</span>
                      </>
                    ) : (
                      <span className="text-[#7FA2B8]">
                        {isHard ? `AIR ${lvl.maxAir}` : `${lvl.timeLimit}s`}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Stage Detail Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 mb-4 rounded-md bg-[#091A26] border border-[#223C4E] text-left">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-sm text-[#F4F9FC] truncate">
                  {activeCfg.name}
                </span>
                <span
                  className={`font-mono-num text-[11px] font-bold ${
                    activeCfg.difficulty === 'hard' ? 'text-[#FF8AA5]' : 'text-[#2EE6A6]'
                  }`}
                >
                  {activeCfg.difficulty === 'hard' ? 'HARD' : 'MODERATE'}
                </span>
              </div>
              <p className="text-xs text-[#90B5C9] truncate mt-0.5">{activeCfg.subtitle}</p>
            </div>

            <div className="flex items-center gap-4 font-mono-num text-xs shrink-0">
              <div className="text-right">
                <div className="text-[10px] text-[#7DA2B8]">BEST SCORE</div>
                <div className="font-bold text-[#FFD166]">
                  {activeRecord?.bestScore ? activeRecord.bestScore : '--'}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-[#7DA2B8]">BEST TIME</div>
                <div className="font-bold text-[#2EE6A6]">
                  {formatClearTime(activeRecord?.bestTime)}
                </div>
              </div>
            </div>
          </div>

          {/* Primary Start CTA + Level Creator + Stage Records */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={() => onStartLevel(clampedSelection)}
              className="w-full sm:w-auto px-7 py-2.5 rounded-md font-display font-bold text-base tracking-wide bg-[#E5A135] text-[#07131D] hover:bg-[#FFD166] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              style={{
                boxShadow: '0 6px 20px rgba(229, 161, 53, 0.32)',
              }}
            >
              Start Level {activeCfg.levelNumber}
            </button>
            <button
              type="button"
              data-testid="daily-dive-btn"
              onClick={onOpenDailyDive}
              title={`Daily procedural trench (${dailySeed})`}
              className="w-full sm:w-auto px-4 py-2.5 rounded-md font-display font-bold text-sm bg-[#0A2B3F] border border-[#38BDF8]/70 text-[#B8F2FF] hover:bg-[#113C57] hover:border-[#67E8F9] transition-colors cursor-pointer whitespace-nowrap"
            >
              Daily Deep Dive
            </button>
            <button
              type="button"
              onClick={onOpenSandbox}
              className="w-full sm:w-auto px-4 py-2.5 rounded-md font-display font-bold text-sm bg-[#0F3132] border border-[#2EE6A6]/60 text-[#8BF7D0] hover:bg-[#164444] hover:border-[#2EE6A6] transition-colors cursor-pointer whitespace-nowrap"
            >
              Sandbox & Campaigns
            </button>
            <button
              type="button"
              onClick={() => onOpenLeaderboard(activeCfg.levelNumber)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-md font-semibold text-sm bg-[#10293B] border border-[#325368] text-[#D7EBF4] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer whitespace-nowrap"
            >
              Stage Records
            </button>
          </div>
          </div>

          <div className="lg:col-span-4 flex flex-col">
            <DailyMissionLogPanel
              summary={activeDailyMissions}
              streakSummary={activeDailyStreak}
              highestUnlockedLevel={highestUnlockedLevel}
              selectedLevelIndex={clampedSelection}
              onSelectStage={setSelectedLevel}
              onOpenDailyDive={onOpenDailyDive}
              onClaimMission={(missionId) => onClaimDailyMission?.(missionId)}
              onClaimAllMissions={() => onClaimAllDailyMissions?.()}
              onClaimDailyLogin={onClaimDailyLogin}
              onClaimStreakMilestone={onClaimStreakMilestone}
              onOpenStreakModal={onOpenDailyStreak}
            />
          </div>
        </div>
      </div>

      {/* Single flat borderless control-hint line in bottom safe margin */}
      <div className="text-center text-xs sm:text-[13px] text-[#B4D6E8] hud-text-shadow font-medium tracking-wide">
        W/S or ↑/↓ Buoyancy · A/D Trim · Space Hover · Q/E Sonar (F Band · Mouse/Z/V Aim) · X Purge (C Mode) · Tab Pod · P Pause · R Restart
      </div>
    </div>
  );
}

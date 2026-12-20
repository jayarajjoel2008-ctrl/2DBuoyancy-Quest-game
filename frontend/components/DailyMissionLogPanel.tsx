import { CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarCheck, Check, Coins, Compass, Flame, ShieldAlert, Sparkles, Target } from 'lucide-react';
import { LEVELS } from '../game/levels';
import {
  computeMissionFillPercent,
  createClaimBurstParticles,
} from './dailyMissionFxUtils';
import type { DailyStreakSummaryView } from './DailyStreakModal';

export interface EvaluatedDailyMissionView {
  id: string;
  slot: string;
  title: string;
  description: string;
  difficultyTag: string;
  rewardCredits: number;
  bonusNote: string;
  target: number;
  current: number;
  progressRatio: number;
  unitLabel: string;
  actionKind: string;
  targetLevelIndex: number | null;
  targetLevelNumber: number | null;
  isCompleted: boolean;
  isClaimed: boolean;
  isClaimable: boolean;
}

export interface DailyMissionsSummaryView {
  dateKey: string;
  dailySeed: string;
  missions: EvaluatedDailyMissionView[];
  completedCount: number;
  totalCount: number;
  claimedCount: number;
  claimableCount: number;
  claimableCredits: number;
  totalAvailableCredits: number;
  earnedCredits: number;
}

interface DailyMissionLogPanelProps {
  summary: DailyMissionsSummaryView;
  streakSummary?: DailyStreakSummaryView;
  highestUnlockedLevel: number;
  selectedLevelIndex: number;
  onSelectStage: (levelIndex: number) => void;
  onOpenDailyDive: () => void;
  onClaimMission: (missionId: string) => void;
  onClaimAllMissions: () => void;
  onClaimDailyLogin?: () => void;
  onClaimStreakMilestone?: (milestoneId: string) => void;
  onOpenStreakModal?: () => void;
}

interface ActiveBurstState {
  burstKey: number;
  rewardCredits: number;
}

function ClaimCelebrationBurst({
  missionId,
  burstKey,
  rewardCredits,
}: {
  missionId: string;
  burstKey: number;
  rewardCredits: number;
}) {
  const particles = useMemo(() => createClaimBurstParticles(16), []);

  return (
    <div
      key={burstKey}
      data-testid={`daily-mission-celebration-burst-${missionId}`}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-visible select-none"
    >
      {/* Expanding golden-emerald shockwave ring anchored near the Claim action */}
      <span
        className="mission-burst-ring absolute right-8 top-6 h-12 w-12 rounded-full border-2 border-[#FFD166]/85"
        style={{
          boxShadow: '0 0 16px rgba(46, 230, 166, 0.55)',
        }}
      />

      {/* Radial celebratory particle burst */}
      <div className="absolute right-8 top-6">
        {particles.map((p) => (
          <span
            key={p.id}
            className={`mission-burst-particle absolute ${
              p.shape === 'diamond' ? 'rotate-45' : 'rounded-full'
            }`}
            style={
              {
                width: `${p.sizePx}px`,
                height: `${p.sizePx}px`,
                marginLeft: `${-p.sizePx / 2}px`,
                marginTop: `${-p.sizePx / 2}px`,
                backgroundColor: p.color,
                boxShadow: `0 0 ${p.sizePx * 2.4}px ${p.color}`,
                '--tx': p.tx,
                '--ty': p.ty,
                '--rot': `${p.rotationDeg}deg`,
                '--b-dur': `${p.durationMs}ms`,
                '--b-delay': `${p.delayMs}ms`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* Floating +CR bonus readout */}
      <span
        className="mission-credit-float absolute right-3 top-1 font-mono-num text-xs font-extrabold text-[#FFD166] drop-shadow-[0_2px_6px_rgba(2,10,16,0.95)] whitespace-nowrap"
      >
        +{rewardCredits} CR!
      </span>
    </div>
  );
}

export function DailyMissionLogPanel({
  summary,
  streakSummary,
  highestUnlockedLevel,
  selectedLevelIndex,
  onSelectStage,
  onOpenDailyDive,
  onClaimMission,
  onClaimAllMissions,
  onClaimDailyLogin,
  onClaimStreakMilestone,
  onOpenStreakModal,
}: DailyMissionLogPanelProps) {
  // Trigger initial 0% -> target% fill sweep on mount so newly earned progress animates smoothly
  const [fillAnimated, setFillAnimated] = useState(false);
  const [activeBursts, setActiveBursts] = useState<Record<string, ActiveBurstState>>({});
  const [streakBurst, setStreakBurst] = useState<ActiveBurstState | null>(null);
  const prevClaimedIdsRef = useRef<Set<string> | null>(null);
  const prevStreakClaimedRef = useRef<{ login: boolean; milestones: Set<string> } | null>(null);
  const burstCounterRef = useRef(0);
  const burstTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      setFillAnimated(true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    return () => {
      for (const timerId of Object.values(burstTimersRef.current)) {
        window.clearTimeout(timerId);
      }
    };
  }, []);

  useEffect(() => {
    const currentClaimed = new Set(
      summary.missions.filter((m) => m.isClaimed).map((m) => m.id)
    );

    if (prevClaimedIdsRef.current === null) {
      prevClaimedIdsRef.current = currentClaimed;
      return;
    }

    const newlyClaimed = summary.missions.filter(
      (m) => m.isClaimed && !prevClaimedIdsRef.current!.has(m.id)
    );
    prevClaimedIdsRef.current = currentClaimed;

    if (newlyClaimed.length === 0) return;

    setActiveBursts((prev) => {
      const next = { ...prev };
      for (const mission of newlyClaimed) {
        burstCounterRef.current += 1;
        next[mission.id] = {
          burstKey: burstCounterRef.current,
          rewardCredits: mission.rewardCredits,
        };
      }
      return next;
    });

    for (const mission of newlyClaimed) {
      if (burstTimersRef.current[mission.id]) {
        window.clearTimeout(burstTimersRef.current[mission.id]);
      }
      burstTimersRef.current[mission.id] = window.setTimeout(() => {
        setActiveBursts((prev) => {
          if (!prev[mission.id]) return prev;
          const next = { ...prev };
          delete next[mission.id];
          return next;
        });
        delete burstTimersRef.current[mission.id];
      }, 1050);
    }
  }, [summary.missions]);

  useEffect(() => {
    if (!streakSummary) return;
    const currentMilestones = new Set(
      streakSummary.milestones.filter((m) => m.isClaimed).map((m) => m.id)
    );
    if (prevStreakClaimedRef.current === null) {
      prevStreakClaimedRef.current = {
        login: streakSummary.isDailyLoginBonusClaimed,
        milestones: currentMilestones,
      };
      return;
    }

    let awarded = 0;
    if (
      streakSummary.isDailyLoginBonusClaimed &&
      !prevStreakClaimedRef.current.login
    ) {
      awarded += streakSummary.dailyLoginBonusCredits;
    }
    for (const ms of streakSummary.milestones) {
      if (ms.isClaimed && !prevStreakClaimedRef.current.milestones.has(ms.id)) {
        awarded += ms.rewardCredits;
      }
    }

    prevStreakClaimedRef.current = {
      login: streakSummary.isDailyLoginBonusClaimed,
      milestones: currentMilestones,
    };

    if (awarded <= 0) return;

    burstCounterRef.current += 1;
    setStreakBurst({
      burstKey: burstCounterRef.current,
      rewardCredits: awarded,
    });
    if (burstTimersRef.current['__streak__']) {
      window.clearTimeout(burstTimersRef.current['__streak__']);
    }
    burstTimersRef.current['__streak__'] = window.setTimeout(() => {
      setStreakBurst(null);
      delete burstTimersRef.current['__streak__'];
    }, 1050);
  }, [streakSummary]);

  const firstUnlockedHardStage =
    LEVELS.find(
      (lvl) =>
        lvl.difficulty === 'hard' &&
        (lvl.unlockedByDefault || lvl.index <= highestUnlockedLevel)
    ) ?? LEVELS[3];

  const isStageUnlocked = (levelIndex: number | null) => {
    if (levelIndex === null) return false;
    const cfg = LEVELS[levelIndex];
    if (!cfg) return false;
    return Boolean(cfg.unlockedByDefault || cfg.index <= highestUnlockedLevel);
  };

  return (
    <aside
      data-testid="daily-mission-log-panel"
      aria-label="Daily Mission Log"
      className="flex flex-col justify-between text-left rounded-lg border border-[#EF476F]/45 px-4 py-3.5 sm:px-5 sm:py-4"
      style={{
        background: 'rgba(8, 20, 32, 0.91)',
        boxShadow: '0 22px 60px rgba(2, 8, 14, 0.72), inset 0 1px 0 rgba(255, 138, 165, 0.14)',
      }}
    >
      <div>
        {/* Panel Header */}
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Flame className="w-4 h-4 text-[#FF8AA5] shrink-0" aria-hidden="true" />
              <h2 className="font-display font-extrabold text-base sm:text-lg text-[#F4F9FC] tracking-tight">
                Daily Mission Log
              </h2>
              <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EF476F]/18 border border-[#EF476F]/55 text-[#FF9DB4]">
                HARD OPS
              </span>
            </div>
            <div className="font-mono-num text-[11px] text-[#8CB3C7] mt-0.5">
              {summary.dailySeed} · {summary.completedCount}/{summary.totalCount} Complete
            </div>
          </div>

          {summary.claimableCredits > 0 ? (
            <button
              type="button"
              data-testid="claim-all-daily-missions-btn"
              onClick={onClaimAllMissions}
              className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#E5A135] text-[#07131D] hover:bg-[#FFD166] font-mono-num text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Coins className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Claim +{summary.claimableCredits}</span>
            </button>
          ) : (
            <div className="shrink-0 text-right font-mono-num">
              <div className="text-[10px] text-[#7DA2B8]">DAILY POOL</div>
              <div className="text-xs font-bold text-[#FFD166]">
                +{summary.totalAvailableCredits} CR
              </div>
            </div>
          )}
        </div>

        {/* High-Difficulty Reward Highlight Strip */}
        <div
          data-testid="high-difficulty-rewards-callout"
          className="mb-3 rounded-md border border-[#C99B4E]/40 bg-[#121F2B]/95 px-3 py-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-mono-num text-[10px] font-bold text-[#FFD166] tracking-wide">
              <ShieldAlert className="w-3.5 h-3.5 text-[#FF8AA5] shrink-0" aria-hidden="true" />
              <span>HIGH-DIFFICULTY REWARDS (L4–10 &amp; DAILY)</span>
            </span>
          </div>
          <p className="text-[11px] text-[#B8D4E3] mt-0.5 leading-snug">
            Hard dives pay <span className="font-mono-num font-bold text-[#FFE29A]">180 + 35×Lvl CR</span> base salvage plus bonus mission payouts below.
          </p>
        </div>

        {/* Daily Bonus Objectives List */}
        <div className="space-y-2" role="list" aria-label="Daily bonus objectives">
          {summary.missions.map((mission, idx) => {
            const unlockedTarget = isStageUnlocked(mission.targetLevelIndex);
            const isSelectedStage =
              mission.targetLevelIndex !== null && selectedLevelIndex === mission.targetLevelIndex;
            const targetPercent = computeMissionFillPercent(mission.progressRatio);
            const displayPercent = fillAnimated ? targetPercent : 0;
            const burst = activeBursts[mission.id];

            return (
              <div
                key={mission.id}
                role="listitem"
                data-testid={`daily-mission-item-${mission.id}`}
                data-celebrating={burst ? 'true' : undefined}
                className={`relative rounded-md border px-3 py-2 transition-colors ${
                  burst ? 'mission-card-celebrate ' : ''
                }${
                  mission.isClaimable
                    ? 'bg-[#192822]/95 border-[#FFD166]/65'
                    : mission.isClaimed
                      ? 'bg-[#0C2224]/85 border-[#2EE6A6]/45'
                      : 'bg-[#0A1C2A]/90 border-[#234054]'
                }`}
              >
                {burst && (
                  <ClaimCelebrationBurst
                    missionId={mission.id}
                    burstKey={burst.burstKey}
                    rewardCredits={burst.rewardCredits}
                  />
                )}

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono-num text-[10px] font-bold text-[#FF8AA5]">
                        {mission.difficultyTag}
                      </span>
                      <span className="text-[10px] text-[#698DA1]">·</span>
                      <span className="font-mono-num text-[10px] font-bold text-[#FFD166]">
                        +{mission.rewardCredits} CR
                      </span>
                    </div>
                    <div className="font-display font-bold text-[13px] text-[#F2F8FB] leading-tight mt-0.5">
                      {mission.title}
                    </div>
                  </div>

                  {/* Status / Quick Action */}
                  <div className="shrink-0">
                    {mission.isClaimable ? (
                      <button
                        type="button"
                        data-testid={`claim-daily-mission-${mission.id}`}
                        onClick={() => onClaimMission(mission.id)}
                        className="px-2.5 py-1 rounded bg-[#E5A135] text-[#07131D] hover:bg-[#FFD166] active:scale-95 font-mono-num text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap"
                      >
                        Claim
                      </button>
                    ) : mission.isClaimed ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#103329] border border-[#2EE6A6]/50 text-[#8BF7D0] font-mono-num text-[10px] font-bold whitespace-nowrap">
                        <Check className="w-3 h-3" aria-hidden="true" />
                        Claimed
                      </span>
                    ) : mission.actionKind === 'stage' && mission.targetLevelIndex !== null ? (
                      <button
                        type="button"
                        disabled={!unlockedTarget}
                        data-testid={`jump-daily-mission-${mission.id}`}
                        onClick={() => onSelectStage(mission.targetLevelIndex!)}
                        className={`px-2 py-1 rounded border font-mono-num text-[10px] font-bold whitespace-nowrap transition-colors ${
                          !unlockedTarget
                            ? 'bg-[#091520] border-[#243746] text-[#5F7B8E] cursor-not-allowed'
                            : isSelectedStage
                              ? 'bg-[#2A1B33] border-[#EF476F] text-[#FFD7E2] cursor-pointer'
                              : 'bg-[#12293A] border-[#31556C] text-[#BCE6FA] hover:border-[#FF8AA5] hover:text-[#FFE3EA] cursor-pointer'
                        }`}
                      >
                        {isSelectedStage ? `L${mission.targetLevelNumber} Selected` : `Select L${mission.targetLevelNumber}`}
                      </button>
                    ) : mission.actionKind === 'daily' ? (
                      <button
                        type="button"
                        data-testid={`jump-daily-mission-${mission.id}`}
                        onClick={onOpenDailyDive}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0C2D42] border border-[#38BDF8]/55 text-[#9EEBFF] hover:border-[#67E8F9] font-mono-num text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        <Compass className="w-3 h-3" aria-hidden="true" />
                        <span>Daily Dive</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid={`jump-daily-mission-${mission.id}`}
                        onClick={() => onSelectStage(firstUnlockedHardStage.index)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1A2033] border border-[#EF476F]/45 text-[#FFB4C6] hover:border-[#FF8AA5] font-mono-num text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        <Target className="w-3 h-3" aria-hidden="true" />
                        <span>Hard L{firstUnlockedHardStage.levelNumber}+</span>
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-[11px] text-[#9BC0D4] leading-snug mt-1">
                  {mission.description}
                </p>

                {/* Animated Progress Bar */}
                <div className="mt-1.5 flex items-center gap-2">
                  <div
                    role="progressbar"
                    aria-label={`${mission.title} progress`}
                    aria-valuemin={0}
                    aria-valuemax={mission.target}
                    aria-valuenow={mission.current}
                    className="flex-1 h-1.5 rounded-full bg-[#06121C] overflow-hidden border border-[#1B3344]"
                  >
                    <div
                      data-testid={`daily-mission-progress-fill-${mission.id}`}
                      className={`mission-progress-fill h-full rounded-full ${
                        mission.isCompleted
                          ? 'mission-progress-complete bg-gradient-to-r from-[#2EE6A6] via-[#67E8F9] to-[#2EE6A6]'
                          : 'bg-gradient-to-r from-[#EF476F] via-[#FF8AA5] to-[#FFD166]'
                      }`}
                      style={{
                        width: `${displayPercent}%`,
                        transitionDelay: `${idx * 85}ms`,
                      }}
                    />
                  </div>
                  <span className="font-mono-num text-[10px] font-bold text-[#B8D7E8] shrink-0">
                    {mission.current}/{mission.target}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Embedded Daily Streak Bonus Tracker */}
        {streakSummary && (
          <div
            data-testid="daily-mission-streak-tracker"
            className={`relative mt-2.5 rounded-md border px-3 py-2 transition-colors ${
              streakBurst ? 'mission-card-celebrate ' : ''
            }${
              streakSummary.totalClaimableCredits > 0
                ? 'border-[#E5A135]/70 bg-[#18211C]/95'
                : 'border-[#25455A] bg-[#081926]/95'
            }`}
          >
            {streakBurst && (
              <ClaimCelebrationBurst
                missionId="streak-bonus"
                burstKey={streakBurst.burstKey}
                rewardCredits={streakBurst.rewardCredits}
              />
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <CalendarCheck className="w-3.5 h-3.5 text-[#FFD166] shrink-0" aria-hidden="true" />
                  <span className="font-mono-num text-[10px] font-bold text-[#FFD166] tracking-wide">
                    DAILY STREAK BONUS
                  </span>
                  <span className="font-mono-num text-[10px] text-[#9BC4D9]">
                    · {streakSummary.loginStreak}d Login · {streakSummary.missionClearStreak}d Clear
                  </span>
                </div>
              </div>

              {streakSummary.isDailyLoginBonusClaimable && onClaimDailyLogin ? (
                <button
                  type="button"
                  data-testid="streak-checkin-btn"
                  onClick={onClaimDailyLogin}
                  className="shrink-0 px-2 py-1 rounded bg-[#E5A135] text-[#07131D] hover:bg-[#FFD166] active:scale-95 font-mono-num text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap"
                >
                  Check-In +{streakSummary.dailyLoginBonusCredits} CR
                </button>
              ) : streakSummary.claimableMilestoneCount > 0 && onClaimStreakMilestone ? (
                <button
                  type="button"
                  data-testid="streak-claim-milestone-btn"
                  onClick={() => {
                    const first = streakSummary.milestones.find((m) => m.isClaimable);
                    if (first) onClaimStreakMilestone(first.id);
                  }}
                  className="shrink-0 px-2 py-1 rounded bg-[#2EE6A6] text-[#06151C] hover:bg-[#6DF2C4] active:scale-95 font-mono-num text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap"
                >
                  Claim +{streakSummary.claimableMilestoneCredits} CR
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="streak-open-modal-btn"
                  onClick={() => onOpenStreakModal?.()}
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0E2A3D] border border-[#38BDF8]/50 text-[#9EEBFF] hover:border-[#67E8F9] font-mono-num text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Skins</span>
                </button>
              )}
            </div>

            {/* 4 Consecutive-Day Milestone Pips (Day 2, 3, 5, 7) */}
            <div className="mt-1.5 grid grid-cols-4 gap-1.5">
              {streakSummary.milestones.map((ms) => (
                <button
                  key={ms.id}
                  type="button"
                  onClick={() =>
                    ms.isClaimable && onClaimStreakMilestone
                      ? onClaimStreakMilestone(ms.id)
                      : onOpenStreakModal?.()
                  }
                  title={`${ms.daysRequired}d Streak: +${ms.rewardCredits} CR & ${ms.skin.name} (${ms.skin.rarity} Skin)`}
                  className={`px-1.5 py-1 rounded border text-left transition-colors cursor-pointer ${
                    ms.isClaimable
                      ? 'border-[#FFD166] bg-[#242A1B]'
                      : ms.isUnlocked
                        ? 'border-[#2EE6A6]/55 bg-[#0D2726]'
                        : 'border-[#1E3749] bg-[#071520] hover:border-[#38BDF8]/45'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-num text-[9px] font-bold">
                    <span className={ms.isUnlocked ? 'text-[#2EE6A6]' : 'text-[#A2C3D6]'}>
                      {ms.daysRequired}D
                    </span>
                    <span className="text-[#FFD166]">+{ms.rewardCredits}</span>
                  </div>
                  <div
                    className="font-mono-num text-[9px] truncate mt-0.5"
                    style={{ color: ms.isUnlocked ? ms.skin.accentHex : '#7496AA' }}
                  >
                    {ms.skin.rarity} Skin
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-mono-num text-[#8FB5CA]">
              <span className="truncate">
                {streakSummary.nextMilestone
                  ? `Next: ${streakSummary.nextMilestone.skin.name} (${streakSummary.nextMilestone.daysRequired}d · +${streakSummary.nextMilestone.rewardCredits} CR)`
                  : 'All 7-Day Rare Badge Skins Unlocked!'}
              </span>
              {onOpenStreakModal && (
                <button
                  type="button"
                  onClick={onOpenStreakModal}
                  className="shrink-0 text-[#67E8F9] hover:text-[#FFFFFF] underline underline-offset-2 cursor-pointer"
                >
                  View
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Status */}
      <div className="mt-3 pt-2 border-t border-[#1C3648] flex items-center justify-between gap-2 text-[10px] font-mono-num text-[#80A6BC]">
        <span>RESETS DAILY AT 00:00</span>
        <span className="text-[#FFD166] font-bold">
          EARNED TODAY: {summary.earnedCredits} CR
        </span>
      </div>
    </aside>
  );
}

import { Check, Coins, Compass, Flame, ShieldAlert, Target } from 'lucide-react';
import { LEVELS } from '../game/levels';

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
  highestUnlockedLevel: number;
  selectedLevelIndex: number;
  onSelectStage: (levelIndex: number) => void;
  onOpenDailyDive: () => void;
  onClaimMission: (missionId: string) => void;
  onClaimAllMissions: () => void;
}

export function DailyMissionLogPanel({
  summary,
  highestUnlockedLevel,
  selectedLevelIndex,
  onSelectStage,
  onOpenDailyDive,
  onClaimMission,
  onClaimAllMissions,
}: DailyMissionLogPanelProps) {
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
          {summary.missions.map((mission) => {
            const unlockedTarget = isStageUnlocked(mission.targetLevelIndex);
            const isSelectedStage =
              mission.targetLevelIndex !== null && selectedLevelIndex === mission.targetLevelIndex;

            return (
              <div
                key={mission.id}
                role="listitem"
                data-testid={`daily-mission-item-${mission.id}`}
                className={`rounded-md border px-3 py-2 transition-colors ${
                  mission.isClaimable
                    ? 'bg-[#192822]/95 border-[#FFD166]/65'
                    : mission.isClaimed
                      ? 'bg-[#0C2224]/85 border-[#2EE6A6]/45'
                      : 'bg-[#0A1C2A]/90 border-[#234054]'
                }`}
              >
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
                        className="px-2.5 py-1 rounded bg-[#E5A135] text-[#07131D] hover:bg-[#FFD166] font-mono-num text-[11px] font-bold cursor-pointer whitespace-nowrap"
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

                {/* Progress Bar + Note */}
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full bg-[#06121C] overflow-hidden border border-[#1B3344]">
                    <div
                      className={`h-full transition-all duration-300 ${
                        mission.isCompleted ? 'bg-[#2EE6A6]' : 'bg-[#FF8AA5]'
                      }`}
                      style={{ width: `${Math.round(mission.progressRatio * 100)}%` }}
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

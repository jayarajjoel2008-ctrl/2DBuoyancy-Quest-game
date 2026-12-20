import { useEffect } from 'react';
import { CalendarCheck, Check, Coins, Flame, Lock, Sparkles, X } from 'lucide-react';
import type { PilotBadgeDefinition } from '../game/achievements';
import { resolveBadgePalette } from './holographicBadgeUtils';
import {
  EquippedBadgeFxOverlay,
  getTierGlowVars,
  PilotBadgeEmblem,
} from './PilotBadgeEffects';

export interface DailyStreakSkinView {
  id: string;
  name: string;
  rarity: string;
  description: string;
  streakDaysRequired: number;
  accentHex: string;
  isUnlocked: boolean;
  isEquipped: boolean;
}

export interface DailyStreakMilestoneView {
  id: string;
  daysRequired: number;
  title: string;
  description: string;
  rewardCredits: number;
  unlocksSkinId: string;
  skin: DailyStreakSkinView | { id: string; name: string; rarity: string; accentHex: string };
  isUnlocked: boolean;
  isClaimed: boolean;
  isClaimable: boolean;
  loginProgress: number;
  missionProgress: number;
}

export interface DailyStreakSummaryView {
  todayKey: string;
  loginStreak: number;
  bestLoginStreak: number;
  missionClearStreak: number;
  bestMissionStreak: number;
  combinedStreak: number;
  loggedInToday: boolean;
  clearedMissionToday: boolean;
  dailyLoginBonusCredits: number;
  isDailyLoginBonusClaimed: boolean;
  isDailyLoginBonusClaimable: boolean;
  milestones: DailyStreakMilestoneView[];
  nextMilestone: DailyStreakMilestoneView | null;
  claimableMilestoneCount: number;
  claimableMilestoneCredits: number;
  totalClaimableCredits: number;
  skins: DailyStreakSkinView[];
  unlockedSkinIds: string[];
  equippedSkin: { id: string; name: string; rarity: string; accentHex: string };
}

interface DailyStreakModalProps {
  isOpen: boolean;
  salvagedCredits: number;
  equippedBadge: PilotBadgeDefinition;
  streakSummary: DailyStreakSummaryView;
  onClaimDailyLogin: () => void;
  onClaimMilestone: (milestoneId: string) => void;
  onClaimAllStreakRewards: () => void;
  onEquipSkin: (skinId: string) => void;
  onClose: () => void;
}

export function DailyStreakModal({
  isOpen,
  salvagedCredits,
  equippedBadge,
  streakSummary,
  onClaimDailyLogin,
  onClaimMilestone,
  onClaimAllStreakRewards,
  onEquipSkin,
  onClose,
}: DailyStreakModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030A10]/85 px-4 py-5"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Streak Bonus and Rare Pilot Badge Skins"
      data-testid="daily-streak-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[min(88vh,760px)] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#E5A135]/50 bg-[#071622] text-[#E6F1F5] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/50 bg-[#051019] px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <Flame className="h-5 w-5 shrink-0 text-[#FFD166]" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold tracking-tight text-[#F4F9FC]">
                Daily Streak Bonus &amp; Rare Badge Skins
              </h2>
              <p className="mt-0.5 font-mono-num text-xs text-[#90B5C9]">
                Log in and clear at least 1 Daily Mission on consecutive days to earn bonus CR &amp; rare holographic skins.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {streakSummary.totalClaimableCredits > 0 && (
              <button
                type="button"
                data-testid="streak-modal-claim-all-btn"
                onClick={onClaimAllStreakRewards}
                className="flex h-9 items-center gap-1.5 rounded-md bg-[#E5A135] px-3.5 text-xs font-bold text-[#06121C] hover:bg-[#FFD166] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Claim All (+{streakSummary.totalClaimableCredits} CR)</span>
              </button>
            )}
            <div className="flex h-9 items-center gap-1.5 rounded-md border border-[#C99B4E]/45 bg-[#121D1A] px-3 font-mono-num text-xs font-bold text-[#FFE29A] whitespace-nowrap">
              <Coins className="h-3.5 w-3.5 text-[#FFD166]" aria-hidden="true" />
              <span>{salvagedCredits.toLocaleString()} CR</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Daily Streak Bonus"
              data-testid="daily-streak-close-btn"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-[#2B485B] bg-[#0B2132] text-[#B8D4E3] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Streak Summary & Today's Check-In */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-lg border border-[#27465B] bg-[#0A1E2D] px-4 py-3">
              <div className="text-[11px] font-mono-num text-[#83A7BC]">LOGIN STREAK</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-display text-2xl font-extrabold text-[#FFD166]">
                  {streakSummary.loginStreak} {streakSummary.loginStreak === 1 ? 'Day' : 'Days'}
                </span>
                <span className="font-mono-num text-[11px] text-[#7FA2B8]">
                  Best: {streakSummary.bestLoginStreak}d
                </span>
              </div>
              <div className="mt-1 font-mono-num text-[11px] text-[#2EE6A6]">
                {streakSummary.loggedInToday ? 'Checked in today' : 'Log in to start'}
              </div>
            </div>

            <div className="rounded-lg border border-[#27465B] bg-[#0A1E2D] px-4 py-3">
              <div className="text-[11px] font-mono-num text-[#83A7BC]">MISSION CLEAR STREAK</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-display text-2xl font-extrabold text-[#FF8AA5]">
                  {streakSummary.missionClearStreak}{' '}
                  {streakSummary.missionClearStreak === 1 ? 'Day' : 'Days'}
                </span>
                <span className="font-mono-num text-[11px] text-[#7FA2B8]">
                  Best: {streakSummary.bestMissionStreak}d
                </span>
              </div>
              <div className="mt-1 font-mono-num text-[11px] text-[#A8C8D9]">
                {streakSummary.clearedMissionToday
                  ? 'Daily mission cleared today'
                  : 'Clear 1 Hard mission today'}
              </div>
            </div>

            <div className="rounded-lg border border-[#E5A135]/50 bg-[#171E1C] px-4 py-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-[11px] font-mono-num text-[#FFE29A]">
                  <span>DAILY LOGIN BONUS</span>
                  <span className="font-bold text-[#FFD166]">
                    +{streakSummary.dailyLoginBonusCredits} CR
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#B8D4E3]">
                  Scales +25 CR per consecutive login day (up to +200 CR/day).
                </p>
              </div>
              <div className="mt-2.5">
                {streakSummary.isDailyLoginBonusClaimable ? (
                  <button
                    type="button"
                    data-testid="streak-modal-checkin-btn"
                    onClick={onClaimDailyLogin}
                    className="w-full flex items-center justify-center gap-1.5 h-8 rounded-md bg-[#E5A135] text-[#06121C] hover:bg-[#FFD166] font-mono-num text-xs font-bold cursor-pointer transition-colors"
                  >
                    <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Claim Today&apos;s +{streakSummary.dailyLoginBonusCredits} CR</span>
                  </button>
                ) : (
                  <div className="w-full flex items-center justify-center gap-1.5 h-8 rounded-md bg-[#103028] border border-[#2EE6A6]/50 text-[#8BF7D0] font-mono-num text-xs font-bold">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Today&apos;s Check-In Claimed</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Consecutive Streak Milestones */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-display text-sm font-bold text-[#F4F9FC] uppercase tracking-wider">
                Consecutive-Day Milestone Rewards
              </h3>
              <span className="font-mono-num text-xs text-[#8CB3C7]">
                Active Combined Streak: {streakSummary.combinedStreak}d
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {streakSummary.milestones.map((ms) => {
                const progressPct = Math.round(
                  (Math.min(ms.loginProgress, ms.missionProgress) / ms.daysRequired) * 100
                );
                const pal = resolveBadgePalette(equippedBadge.tier, ms.skin.id);
                const skinUnlocked = streakSummary.unlockedSkinIds.includes(ms.skin.id);
                const skinEquipped = streakSummary.equippedSkin.id === ms.skin.id;

                return (
                  <article
                    key={ms.id}
                    data-testid={`streak-milestone-${ms.id}`}
                    className={`rounded-lg border p-3.5 flex flex-col justify-between transition-colors ${
                      ms.isClaimable
                        ? 'border-[#FFD166]/75 bg-[#18251F]'
                        : ms.isUnlocked
                          ? 'border-[#2EE6A6]/50 bg-[#0B2026]'
                          : 'border-[#213B4D] bg-[#081723]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          style={getTierGlowVars(equippedBadge.tier, ms.skin.id)}
                          className={`relative overflow-hidden rounded-lg border p-1.5 shrink-0 ${pal.equippedBorder} ${pal.equippedSurface}`}
                        >
                          {skinUnlocked && (
                            <EquippedBadgeFxOverlay
                              tier={equippedBadge.tier}
                              density="compact"
                              skinId={ms.skin.id}
                            />
                          )}
                          <div className="relative z-10">
                            <PilotBadgeEmblem
                              insignia={equippedBadge.insignia}
                              tier={equippedBadge.tier}
                              skinId={ms.skin.id}
                              locked={!skinUnlocked}
                              equipped={skinUnlocked}
                              size={36}
                            />
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#142D40] text-[#FFD166]">
                              DAY {ms.daysRequired}
                            </span>
                            <span className={`font-mono-num text-[10px] font-bold ${pal.text}`}>
                              {ms.skin.rarity.toUpperCase()} SKIN
                            </span>
                          </div>
                          <h4 className="font-display text-sm font-bold text-[#F4F9FC] mt-0.5">
                            {ms.title}
                          </h4>
                          <p className="text-[11px] text-[#9BC0D4] mt-0.5 leading-snug">
                            {ms.description}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right font-mono-num">
                        <div className="text-xs font-bold text-[#FFD166]">+{ms.rewardCredits} CR</div>
                        <div className="text-[10px] text-[#8BB4C9] mt-0.5">{ms.skin.name}</div>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-700/40">
                      <div className="flex items-center justify-between text-[10px] font-mono-num text-[#8CB3C7] mb-1">
                        <span>
                          Login {ms.loginProgress}/{ms.daysRequired}d · Clear {ms.missionProgress}/
                          {ms.daysRequired}d
                        </span>
                        <span className={ms.isUnlocked ? 'text-[#2EE6A6] font-bold' : ''}>
                          {progressPct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#051018] overflow-hidden border border-[#1B3344]">
                        <div
                          className={`mission-progress-fill h-full rounded-full ${
                            ms.isUnlocked
                              ? 'bg-gradient-to-r from-[#2EE6A6] to-[#67E8F9]'
                              : 'bg-gradient-to-r from-[#E5A135] to-[#FFD166]'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        {ms.isClaimable ? (
                          <button
                            type="button"
                            data-testid={`claim-streak-milestone-${ms.id}`}
                            onClick={() => onClaimMilestone(ms.id)}
                            className="h-7 px-3 rounded bg-[#E5A135] text-[#06121C] hover:bg-[#FFD166] font-mono-num text-[11px] font-bold cursor-pointer transition-colors"
                          >
                            Claim +{ms.rewardCredits} CR
                          </button>
                        ) : ms.isClaimed ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono-num font-bold text-[#2EE6A6]">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Credits Claimed</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#7495A9]">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>Reach {ms.daysRequired}-Day Streak</span>
                          </span>
                        )}

                        {skinUnlocked && (
                          <button
                            type="button"
                            data-testid={`equip-skin-${ms.skin.id}`}
                            disabled={skinEquipped}
                            onClick={() => onEquipSkin(ms.skin.id)}
                            className={`h-7 px-2.5 rounded border font-mono-num text-[11px] font-bold transition-colors ${
                              skinEquipped
                                ? 'border-[#2EE6A6]/60 bg-[#0F2F28] text-[#8BF7D0] cursor-default'
                                : 'border-[#67E8F9]/60 bg-[#0E2B3E] text-[#D8F3FF] hover:border-[#67E8F9] cursor-pointer'
                            }`}
                          >
                            {skinEquipped ? 'Skin Equipped' : 'Equip Skin'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* All Pilot Badge Skins Selector */}
          <div>
            <div className="flex items-center gap-2 mb-2.5">
              <Sparkles className="h-4 w-4 text-[#67E8F9]" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-[#F4F9FC] uppercase tracking-wider">
                Pilot Badge Skin Loadout
              </h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {streakSummary.skins.map((skin) => {
                const pal = resolveBadgePalette(equippedBadge.tier, skin.id);
                return (
                  <button
                    key={skin.id}
                    type="button"
                    disabled={!skin.isUnlocked}
                    data-testid={`loadout-skin-${skin.id}`}
                    onClick={() => onEquipSkin(skin.id)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      skin.isEquipped
                        ? `${pal.equippedBorder} ${pal.equippedSurface} cursor-default`
                        : skin.isUnlocked
                          ? `${pal.border} bg-[#0A1E2C] hover:border-[#67E8F9] cursor-pointer`
                          : 'border-[#1B3141] bg-[#07141F] opacity-70 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <PilotBadgeEmblem
                        insignia={equippedBadge.insignia}
                        tier={equippedBadge.tier}
                        skinId={skin.id}
                        locked={!skin.isUnlocked}
                        equipped={skin.isEquipped}
                        size={28}
                      />
                      <span className={`font-mono-num text-[9px] font-bold ${pal.text}`}>
                        {skin.rarity.toUpperCase()}
                      </span>
                    </div>
                    <div className="font-display text-xs font-bold text-[#F4F9FC] truncate">
                      {skin.name}
                    </div>
                    <div className="font-mono-num text-[10px] text-[#83A7BC] mt-0.5">
                      {skin.isEquipped
                        ? 'Equipped'
                        : skin.isUnlocked
                          ? 'Unlocked'
                          : `${skin.streakDaysRequired}d Streak`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

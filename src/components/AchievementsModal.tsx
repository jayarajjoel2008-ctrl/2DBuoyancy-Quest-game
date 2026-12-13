import React, { useEffect, useMemo, useState } from 'react';
import { Award, Check, Coins, Lock, Shield, Trophy, X } from 'lucide-react';
import {
  ACHIEVEMENT_CATEGORY_LABELS,
  AchievementCategory,
  EvaluatedAchievementsSummary,
  PILOT_BADGES,
  PilotInsigniaKind,
  TROPHY_TIER_LABELS,
  TrophyTier,
} from '../game/achievements';

interface AchievementsModalProps {
  isOpen: boolean;
  pilotName: string;
  salvagedCredits: number;
  summary: EvaluatedAchievementsSummary;
  onClaimReward: (achievementId: string) => void;
  onClaimAllRewards: () => void;
  onEquipBadge: (badgeId: string) => void;
  onClose: () => void;
}

const TIER_PALETTE: Record<
  TrophyTier,
  { stroke: string; fill: string; text: string; border: string; surface: string }
> = {
  bronze: {
    stroke: '#D99B5E',
    fill: '#6E421B',
    text: 'text-[#EAB67E]',
    border: 'border-[#C98A4B]/45',
    surface: 'bg-[#1D1712]',
  },
  silver: {
    stroke: '#C7DCE8',
    fill: '#334E61',
    text: 'text-[#D6EAF5]',
    border: 'border-[#94B8CC]/45',
    surface: 'bg-[#111E28]',
  },
  gold: {
    stroke: '#FFD166',
    fill: '#6B4C0E',
    text: 'text-[#FFE29A]',
    border: 'border-[#E5A93B]/55',
    surface: 'bg-[#1D1B10]',
  },
  abyssal: {
    stroke: '#2EE6A6',
    fill: '#0E4A45',
    text: 'text-[#8BF7D0]',
    border: 'border-[#2EE6A6]/55',
    surface: 'bg-[#0C2224]',
  },
};

export function PilotBadgeEmblem({
  insignia,
  tier,
  locked = false,
  size = 44,
}: {
  insignia: PilotInsigniaKind;
  tier: TrophyTier;
  locked?: boolean;
  size?: number;
}) {
  const pal = TIER_PALETTE[tier];
  const stroke = locked ? '#536D7D' : pal.stroke;
  const fill = locked ? '#0B1A24' : pal.fill;
  const accent = locked ? '#3F5666' : tier === 'abyssal' ? '#67E8F9' : '#FFF4D2';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className="shrink-0"
      role="img"
      aria-label={`${insignia} pilot badge emblem`}
    >
      {/* Octagonal Naval Crest Shield */}
      <polygon
        points="24,3 39,10 44,24 39,38 24,45 9,38 4,24 9,10"
        fill={fill}
        fillOpacity={locked ? '0.45' : '0.42'}
        stroke={stroke}
        strokeWidth="2"
      />
      <polygon
        points="24,7 36,12.5 40,24 36,35.5 24,41 12,35.5 8,24 12,12.5"
        fill="none"
        stroke={stroke}
        strokeOpacity="0.4"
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
  );
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  isOpen,
  pilotName,
  salvagedCredits,
  summary,
  onClaimReward,
  onClaimAllRewards,
  onEquipBadge,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'trophies' | 'badges'>('trophies');
  const [categoryFilter, setCategoryFilter] = useState<AchievementCategory | 'all'>('all');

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

  const filteredItems = useMemo(() => {
    if (categoryFilter === 'all') return summary.items;
    return summary.items.filter((item) => item.definition.category === categoryFilter);
  }, [summary.items, categoryFilter]);

  if (!isOpen) return null;

  const unlockedBadgeSet = new Set(summary.unlockedBadgeIds);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030A10]/85 px-4 py-5"
      role="dialog"
      aria-modal="true"
      aria-label="Achievements and Trophies"
      data-testid="achievements-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[min(88vh,780px)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#C99B4E]/45 bg-[#071622] text-[#E6F1F5] shadow-2xl">
        {/* Top Instrument Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-700/50 bg-[#051019] px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <Trophy className="h-5 w-5 shrink-0 text-[#FFD166]" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold tracking-tight text-[#F4F9FC] whitespace-nowrap">
                Achievements &amp; Trophies
              </h2>
              <p className="mt-0.5 font-mono text-xs text-[#90B5C9] tabular-nums">
                {summary.unlockedCount} of {summary.totalCount} Trophies · {summary.earnedPoints} /{' '}
                {summary.totalPoints} pts · {summary.unlockedBadgeIds.length} / {PILOT_BADGES.length}{' '}
                Pilot Badges
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {summary.unclaimedCount > 0 && (
              <button
                type="button"
                data-testid="claim-all-rewards-btn"
                onClick={onClaimAllRewards}
                className="flex h-9 items-center gap-2 rounded-md bg-[#E5A135] px-4 text-xs font-bold text-[#06121C] hover:bg-[#FFD166] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Claim All (+{summary.unclaimedCredits} CR)</span>
              </button>
            )}

            <div
              className="flex h-9 items-center gap-1.5 rounded-md border border-[#C99B4E]/45 bg-[#121D1A] px-3 font-mono text-xs font-bold text-[#FFE29A] tabular-nums whitespace-nowrap"
              data-testid="achievements-credits-balance"
            >
              <Coins className="h-3.5 w-3.5 text-[#FFD166]" aria-hidden="true" />
              <span>{salvagedCredits.toLocaleString()} CR</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Achievements and Trophies"
              data-testid="achievements-close-btn"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#2B485B] bg-[#0B2132] text-[#B8D4E3] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Active Equipped Pilot Crest Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-700/45 bg-[#081A27] px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <PilotBadgeEmblem
              insignia={summary.equippedBadge.insignia}
              tier={summary.equippedBadge.tier}
              size={40}
            />
            <div className="min-w-0">
              <div className="text-xs text-[#85A9BE]">
                Active Pilot Crest · <span className="text-[#E6F1F5] font-semibold">{pilotName}</span>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  className="font-display text-sm font-bold text-[#F4F9FC] truncate"
                  data-testid="equipped-badge-name"
                >
                  {summary.equippedBadge.name}
                </span>
                <span className="text-xs text-[#8EB2C7] font-mono">
                  · {TROPHY_TIER_LABELS[summary.equippedBadge.tier]} Tier
                </span>
              </div>
            </div>
          </div>

          {/* Primary View Mode Tabs */}
          <div
            className="flex items-center gap-1 rounded-lg bg-[#05111B] p-1 border border-slate-700/50"
            role="tablist"
            aria-label="Achievements Sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'trophies'}
              data-testid="achievements-tab-trophies"
              onClick={() => setActiveTab('trophies')}
              className={`flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'trophies'
                  ? 'bg-[#123044] text-[#F4F9FC]'
                  : 'text-[#8EB2C7] hover:text-[#F4F9FC]'
              }`}
            >
              <Trophy className="h-3.5 w-3.5 text-[#FFD166]" aria-hidden="true" />
              <span>Trophies</span>
              <span className="font-mono text-[11px] tabular-nums opacity-80">
                {summary.unlockedCount}/{summary.totalCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'badges'}
              data-testid="achievements-tab-badges"
              onClick={() => setActiveTab('badges')}
              className={`flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'badges'
                  ? 'bg-[#123044] text-[#F4F9FC]'
                  : 'text-[#8EB2C7] hover:text-[#F4F9FC]'
              }`}
            >
              <Shield className="h-3.5 w-3.5 text-[#67E8F9]" aria-hidden="true" />
              <span>Pilot Badges</span>
              <span className="font-mono text-[11px] tabular-nums opacity-80">
                {summary.unlockedBadgeIds.length}/{PILOT_BADGES.length}
              </span>
            </button>
          </div>
        </div>

        {/* Category Filter Strip (Trophies view only) */}
        {activeTab === 'trophies' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/40 bg-[#06131E] px-6 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'navigation', 'sonar', 'salvage', 'mastery'] as const).map((cat) => {
                const isActive = categoryFilter === cat;
                const label = cat === 'all' ? 'All Milestones' : ACHIEVEMENT_CATEGORY_LABELS[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    data-testid={`achievements-cat-${cat}`}
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                      isActive
                        ? 'bg-[#10293B] border-[#67E8F9]/60 text-[#F4F9FC]'
                        : 'bg-transparent border-transparent text-[#8EB2C7] hover:bg-[#0C2232] hover:text-[#F4F9FC]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="font-mono text-xs text-[#83A6BA] tabular-nums">
              {summary.unclaimedCount > 0
                ? `${summary.unclaimedCount} reward${summary.unclaimedCount === 1 ? '' : 's'} ready to claim`
                : 'All earned milestone rewards claimed'}
            </div>
          </div>
        )}

        {/* Main Scrollable Content Area */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {activeTab === 'trophies' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredItems.map((item) => {
                const { definition: def } = item;
                const pal = TIER_PALETTE[def.tier];
                const pct = Math.round(item.progressRatio * 100);
                return (
                  <article
                    key={def.id}
                    data-testid={`achievement-card-${def.id}`}
                    className={`flex flex-col justify-between rounded-lg border p-4 transition-colors ${
                      item.isClaimable
                        ? 'border-[#E5A93B]/65 bg-[#0D212F]'
                        : item.isUnlocked
                          ? `${pal.border} bg-[#0A1D2B]`
                          : 'border-[#1E3647] bg-[#081622]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border ${
                              item.isUnlocked
                                ? `${pal.border} ${pal.surface}`
                                : 'border-[#22394A] bg-[#06121C]'
                            }`}
                          >
                            {item.isUnlocked ? (
                              <Award
                                className="h-5 w-5"
                                style={{ color: pal.stroke }}
                                aria-hidden="true"
                              />
                            ) : (
                              <Lock className="h-4 w-4 text-[#5D7B8E]" aria-hidden="true" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <h3 className="font-display text-base font-bold text-[#F4F9FC] leading-snug">
                              {def.name}
                            </h3>
                            <div className="mt-0.5 text-xs text-[#8EB2C7] font-mono tabular-nums">
                              <span className={item.isUnlocked ? pal.text : 'text-[#7394A8]'}>
                                {TROPHY_TIER_LABELS[def.tier]}
                              </span>
                              <span aria-hidden="true"> · </span>
                              <span>{ACHIEVEMENT_CATEGORY_LABELS[def.category]}</span>
                              <span aria-hidden="true"> · </span>
                              <span>{def.points} pts</span>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                          <div className="font-bold text-[#FFE29A]">+{def.rewardCredits} CR</div>
                          <div className="text-[11px] text-[#7D9FB3]">{def.code}</div>
                        </div>
                      </div>

                      <p className="mt-3 text-xs leading-relaxed text-[#BFD9E7]">
                        {def.description}
                      </p>

                      {item.unlockedBadge && (
                        <div className="mt-2.5 flex items-center gap-2 text-xs text-[#9BD8EA]">
                          <Shield className="h-3.5 w-3.5 shrink-0 text-[#67E8F9]" aria-hidden="true" />
                          <span>
                            Unlocks Pilot Badge:{' '}
                            <strong className="text-[#F4F9FC]">{item.unlockedBadge.name}</strong>
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Progress Bar & Claim Action */}
                    <div className="mt-4 pt-3 border-t border-slate-700/40">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums mb-1.5">
                        <span className="text-[#8EB2C7]">
                          {item.current} / {item.target} {def.unitLabel}
                        </span>
                        <span className={item.isUnlocked ? 'text-[#2EE6A6] font-bold' : 'text-[#7FA2B8]'}>
                          {pct}%
                        </span>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#051018]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: item.isUnlocked ? '#2EE6A6' : '#38BDF8',
                          }}
                        />
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        {item.isClaimable ? (
                          <button
                            type="button"
                            data-testid={`claim-achievement-${def.id}`}
                            onClick={() => onClaimReward(def.id)}
                            className="flex h-8 items-center gap-1.5 rounded-md bg-[#E5A135] px-3.5 text-xs font-bold text-[#06121C] hover:bg-[#FFD166] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Claim +{def.rewardCredits} CR</span>
                          </button>
                        ) : item.isClaimed ? (
                          <span
                            className="flex items-center gap-1.5 text-xs font-semibold text-[#2EE6A6]"
                            data-testid={`claimed-state-${def.id}`}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Reward Claimed</span>
                          </span>
                        ) : (
                          <span className="text-xs text-[#7394A8]">Locked · Complete milestone</span>
                        )}

                        {item.unlockedBadge && item.isUnlocked && (
                          <button
                            type="button"
                            onClick={() => onEquipBadge(item.unlockedBadge!.id)}
                            disabled={summary.equippedBadge.id === item.unlockedBadge.id}
                            className={`h-8 rounded-md px-3 text-xs font-semibold border transition-colors whitespace-nowrap ${
                              summary.equippedBadge.id === item.unlockedBadge.id
                                ? 'border-[#2EE6A6]/50 bg-[#0F2C27] text-[#8BF7D0] cursor-default'
                                : 'border-[#38BDF8]/55 bg-[#0C2536] text-[#B8F2FF] hover:border-[#67E8F9] hover:text-white cursor-pointer'
                            }`}
                          >
                            {summary.equippedBadge.id === item.unlockedBadge.id
                              ? 'Badge Equipped'
                              : 'Equip Badge'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PILOT_BADGES.map((badge) => {
                const isUnlocked = unlockedBadgeSet.has(badge.id);
                const isEquipped = summary.equippedBadge.id === badge.id;
                const pal = TIER_PALETTE[badge.tier];
                const sourceAch = badge.unlockAchievementId
                  ? summary.items.find((i) => i.definition.id === badge.unlockAchievementId)
                  : null;

                return (
                  <article
                    key={badge.id}
                    data-testid={`pilot-badge-card-${badge.id}`}
                    className={`flex flex-col justify-between rounded-lg border p-4 ${
                      isEquipped
                        ? 'border-[#2EE6A6]/70 bg-[#0D262B]'
                        : isUnlocked
                          ? `${pal.border} bg-[#0A1E2C]`
                          : 'border-[#1E3445] bg-[#071520]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <PilotBadgeEmblem
                          insignia={badge.insignia}
                          tier={badge.tier}
                          locked={!isUnlocked}
                          size={48}
                        />
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            isUnlocked ? pal.text : 'text-[#668499]'
                          }`}
                        >
                          {TROPHY_TIER_LABELS[badge.tier]}
                        </span>
                      </div>

                      <h3 className="mt-3 font-display text-base font-bold text-[#F4F9FC]">
                        {badge.name}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#A8C8D9]">
                        {badge.description}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-700/40">
                      {isUnlocked ? (
                        <button
                          type="button"
                          data-testid={`equip-badge-${badge.id}`}
                          onClick={() => onEquipBadge(badge.id)}
                          disabled={isEquipped}
                          className={`w-full h-9 rounded-md text-xs font-bold border transition-colors whitespace-nowrap ${
                            isEquipped
                              ? 'border-[#2EE6A6]/60 bg-[#10302A] text-[#8BF7D0] cursor-default'
                              : 'border-[#67E8F9]/60 bg-[#102E42] text-[#E0F7FF] hover:bg-[#163D57] cursor-pointer'
                          }`}
                        >
                          {isEquipped ? 'Equipped' : 'Equip Badge'}
                        </button>
                      ) : (
                        <div className="text-[11px] text-[#789AB0] leading-snug">
                          <span className="font-semibold text-[#9BBCD0]">Unlock: </span>
                          {sourceAch ? sourceAch.definition.name : 'Complete milestone'}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

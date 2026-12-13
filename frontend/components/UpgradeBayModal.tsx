import React from 'react';
import { Coins, Gauge, RotateCcw, Shield, ShieldCheck, Wind, Wrench, X } from 'lucide-react';
import { UpgradeState, UpgradeTrackId } from '../game/types';
import {
  MAX_UPGRADE_TIER,
  UPGRADE_TRACKS,
  getCurrentTierLabel,
  getNextTierInfo,
  getTotalInvestedCredits,
  getUpgradeModifiers,
} from '../game/upgrades';

interface UpgradeBayModalProps {
  credits: number;
  upgrades: UpgradeState;
  contextLabel?: string;
  onPurchase: (trackId: UpgradeTrackId) => void;
  onRefundAll: () => void;
  onClose: () => void;
}

const ACCENT_STYLES = {
  amber: {
    border: 'border-amber-400/35',
    badge: 'text-amber-300 bg-amber-500/15 border-amber-400/35',
    pipActive: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.55)]',
    button:
      'bg-amber-400 text-[#04121b] hover:bg-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.28)]',
    iconBg: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
  },
  cyan: {
    border: 'border-cyan-400/35',
    badge: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/35',
    pipActive: 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.6)]',
    button:
      'bg-cyan-400 text-[#04121b] hover:bg-cyan-300 shadow-[0_0_18px_rgba(34,211,238,0.28)]',
    iconBg: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/35',
  },
  emerald: {
    border: 'border-emerald-400/35',
    badge: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35',
    pipActive: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.55)]',
    button:
      'bg-emerald-400 text-[#04121b] hover:bg-emerald-300 shadow-[0_0_18px_rgba(52,211,153,0.28)]',
    iconBg: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
  },
} as const;

export const UpgradeBayModal: React.FC<UpgradeBayModalProps> = ({
  credits,
  upgrades,
  contextLabel = 'Ready to Deploy',
  onPurchase,
  onRefundAll,
  onClose,
}) => {
  const mods = getUpgradeModifiers(upgrades);
  const totalInvested = getTotalInvestedCredits(upgrades);

  const renderTrackIcon = (trackId: UpgradeTrackId) => {
    if (trackId === 'hullPlating') return <Shield className="w-5 h-5" />;
    if (trackId === 'pressureShield') return <ShieldCheck className="w-5 h-5" />;
    return <Wind className="w-5 h-5" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030a10]/85 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-label="Drydock Upgrade Bay"
      data-testid="upgrade-bay-modal"
    >
      <div className="w-full max-w-4xl rounded-xl border border-amber-400/35 bg-[#071622] shadow-2xl overflow-hidden">
        {/* Top Brass Instrument Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cyan-300/15 bg-[#051019] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold tracking-wide text-slate-50 uppercase">
                Drydock Upgrade Bay
              </h2>
              <p className="text-xs text-slate-400">
                Spend Salvaged Credits between dives to reinforce hull plating, shields, and air tanks.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className="flex items-center gap-2 rounded-lg border border-amber-400/45 bg-amber-500/15 px-4 py-2"
              data-testid="upgrade-credits-balance"
            >
              <Coins className="h-4 w-4 text-amber-300" />
              <span className="font-mono text-lg font-bold text-amber-200 tabular-nums">
                {credits.toLocaleString()}
              </span>
              <span className="text-[11px] font-bold tracking-wider text-amber-300/90 uppercase">
                CR
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-600/60 bg-slate-800/70 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
              aria-label="Close Upgrade Bay"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Active Capsule Spec Summary Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/50 bg-[#091c2b] px-6 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-slate-300">
            <Gauge className="h-4 w-4 text-cyan-300" />
            <span>Active Capsule Rig</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
            <span className="text-amber-200">
              HULL <strong className="text-amber-300">+{mods.bonusHull} PIP{mods.bonusHull === 1 ? '' : 'S'}</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-cyan-200">
              SHIELD{' '}
              <strong className="text-cyan-300">
                {mods.maxShield === 0
                  ? 'OFFLINE'
                  : mods.shieldRechargeSeconds > 0
                    ? `${mods.maxShield} CHARGE${mods.maxShield > 1 ? 'S' : ''} · ${mods.shieldRechargeSeconds}s REGEN`
                    : `${mods.maxShield} CHARGE`}
              </strong>
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-emerald-200">
              AIR RESERVE <strong className="text-emerald-300">+{mods.bonusAir} MAX</strong>
            </span>
          </div>
        </div>

        {/* Three Upgrade Track Cards */}
        <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-3">
          {UPGRADE_TRACKS.map((track) => {
            const currentTier = upgrades[track.id];
            const nextTier = getNextTierInfo(upgrades, track.id);
            const currentLabel = getCurrentTierLabel(upgrades, track.id);
            const style = ACCENT_STYLES[track.accent];
            const canAfford = Boolean(nextTier && credits >= nextTier.cost);
            const isMaxed = !nextTier;

            return (
              <div
                key={track.id}
                className={`flex flex-col justify-between rounded-xl border ${style.border} bg-[#0b2132] p-4`}
                data-testid={`upgrade-card-${track.id}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-lg border ${style.iconBg}`}
                    >
                      {renderTrackIcon(track.id)}
                    </div>
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider uppercase ${style.badge}`}
                    >
                      Tier {currentTier}/{MAX_UPGRADE_TIER}
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-base font-bold text-slate-50">
                    {track.title}
                  </h3>
                  <p className="mt-1 min-h-[2.25rem] text-xs leading-relaxed text-slate-300">
                    {track.tagline}
                  </p>

                  {/* 3-Segment Tier Progress Meter */}
                  <div className="mt-3 grid grid-cols-3 gap-1.5" aria-label={`Tier ${currentTier} of 3`}>
                    {[1, 2, 3].map((segment) => (
                      <div
                        key={segment}
                        className={`h-2 rounded-sm transition-colors ${
                          segment <= currentTier ? style.pipActive : 'bg-slate-800 border border-slate-700/80'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Current Spec */}
                  <div className="mt-3 rounded-lg border border-slate-700/70 bg-[#071622] px-3 py-2">
                    <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      Installed Spec
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-slate-100">
                      {currentLabel}
                    </div>
                  </div>

                  {/* Next Upgrade Preview */}
                  {nextTier ? (
                    <div className="mt-2.5 rounded-lg border border-slate-600/50 bg-[#0d273b] px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="shrink-0 whitespace-nowrap text-[10px] font-bold tracking-wider text-amber-300 uppercase">
                          Next · T{nextTier.tier}
                        </span>
                        <span className="whitespace-nowrap font-mono text-[11px] font-bold text-cyan-200">
                          {nextTier.effectLabel}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-white">
                        {nextTier.name}
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-300">
                        {nextTier.summary}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-2.5 rounded-lg border border-emerald-400/35 bg-emerald-950/35 px-3 py-3 text-center">
                      <div className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-300">
                        Max Tier Installed
                      </div>
                      <p className="mt-0.5 text-[11px] text-emerald-200/80">
                        Full abyssal specification unlocked.
                      </p>
                    </div>
                  )}
                </div>

                {/* Purchase Button */}
                <div className="mt-4">
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onPurchase(track.id)}
                    data-testid={`upgrade-buy-${track.id}`}
                    className={`w-full rounded-lg px-3.5 py-2.5 font-mono text-xs font-bold tracking-wider uppercase transition-all ${
                      isMaxed
                        ? 'cursor-not-allowed border border-emerald-500/30 bg-emerald-950/40 text-emerald-300/75'
                        : canAfford
                          ? `${style.button} cursor-pointer active:scale-[0.99]`
                          : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                    }`}
                  >
                    {isMaxed
                      ? 'Maxed Out'
                      : canAfford
                        ? `Install · ${nextTier.cost} CR`
                        : `Need ${nextTier.cost} CR`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cyan-300/15 bg-[#051019] px-6 py-4">
          <button
            type="button"
            disabled={totalInvested <= 0}
            onClick={onRefundAll}
            data-testid="upgrade-refund-btn"
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold uppercase tracking-wider transition-colors ${
              totalInvested > 0
                ? 'border-amber-400/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 cursor-pointer'
                : 'border-slate-700/60 bg-slate-800/40 text-slate-500 cursor-not-allowed'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>
              {totalInvested > 0
                ? `Refund All (+${totalInvested} CR)`
                : 'No Upgrades Installed'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            data-testid="upgrade-close-btn"
            className="rounded-lg bg-cyan-400 px-5 py-2.5 font-display text-sm font-bold tracking-wide text-[#04121b] uppercase hover:bg-cyan-300 transition-colors cursor-pointer"
          >
            {contextLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

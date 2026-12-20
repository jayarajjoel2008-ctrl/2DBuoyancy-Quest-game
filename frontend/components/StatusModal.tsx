import { useEffect, useState } from 'react';
import { DailyDiveMeta } from '../game/dailyDive';
import { LEVELS } from '../game/levels';
import { getMedalLabel } from '../game/medals';
import { formatClearTime } from '../game/storage';
import { HudSnapshot } from '../game/types';
import { MedalEmblem } from './MedalEmblem';

export interface DailyRunSummary {
  entryId: string;
  rank: number | null;
  shareToken: string;
  isNewPersonalBest: boolean;
}

interface StatusModalProps {
  hud: HudSnapshot;
  dailyDiveMeta?: DailyDiveMeta | null;
  dailyRunResult?: DailyRunSummary | null;
  onResume: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onNextExpeditionStage?: () => void;
  onRestartExpedition?: () => void;
  onApplyRunAsPar?: (parTime: number, parAir: number) => void;
  onReturnTitle: () => void;
  onReturnEditor?: () => void;
  onOpenDailyHub?: () => void;
  onOpenLeaderboard: (filter?: number | 'all') => void;
  onOpenUpgradeBay: () => void;
  onOpenSettings: () => void;
}

export function StatusModal({
  hud,
  dailyDiveMeta,
  dailyRunResult,
  onResume,
  onRestart,
  onNextLevel,
  onNextExpeditionStage,
  onRestartExpedition,
  onApplyRunAsPar,
  onReturnTitle,
  onReturnEditor,
  onOpenDailyHub,
  onOpenLeaderboard,
  onOpenUpgradeBay,
  onOpenSettings,
}: StatusModalProps) {
  const [parApplied, setParApplied] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  useEffect(() => {
    if (hud.phase !== 'victory') {
      setParApplied(false);
      setCopiedToken(false);
    }
  }, [hud.phase]);

  if (hud.phase !== 'paused' && hud.phase !== 'victory' && hud.phase !== 'defeat') {
    return null;
  }

  const exp = hud.expedition;
  const hasNextLevel = !hud.isCustomLevel && hud.levelIndex + 1 < LEVELS.length;
  const stageRecord = hud.records[hud.levelNumber];
  const bestScore = stageRecord?.bestScore ?? (hud.phase === 'victory' ? Math.round(hud.score) : 0);
  const bestTime = stageRecord?.bestTime ?? null;

  const defeatCopy =
    hud.defeatReason === 'hull'
      ? { title: 'Hull Breached', detail: 'Hazard impact destroyed the salvage capsule.' }
      : hud.defeatReason === 'air'
        ? {
            title: 'Ballast Air Depleted',
            detail: 'Compressed air ran dry before reaching the extraction dock.',
          }
        : { title: 'Time Expired', detail: 'The salvage window closed before docking.' };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ background: 'rgba(3, 10, 16, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label={
        hud.phase === 'paused'
          ? 'Game Paused'
          : hud.phase === 'victory'
            ? exp && !exp.hasNextStage
              ? 'Expedition Complete'
              : 'Level Complete'
            : 'Game Over'
      }
    >
      <div
        className="w-full max-w-md rounded-lg border px-6 py-6 sm:px-8 sm:py-7 text-center"
        style={{
          background: 'rgba(8, 22, 34, 0.96)',
          borderColor:
            hud.phase === 'victory'
              ? 'rgba(46, 230, 166, 0.55)'
              : hud.phase === 'defeat'
                ? 'rgba(239, 71, 111, 0.55)'
                : 'rgba(201, 155, 78, 0.5)',
          boxShadow: '0 24px 64px rgba(1, 6, 12, 0.82)',
        }}
      >
        {hud.phase === 'paused' && (
          <>
            <h2 className="font-display font-extrabold text-3xl text-[#F2F8FB] mb-1">
              Paused
            </h2>
            <p className="text-sm text-[#95B9CE] mb-6">
              {dailyDiveMeta
                ? `${dailyDiveMeta.title} · Seed ${dailyDiveMeta.seed} (${dailyDiveMeta.mutator.name}${dailyDiveMeta.advancedModifier ? ' · Rogue Surge' : ''})`
                : exp
                  ? `${exp.expeditionName} · Stage ${exp.currentStageNumber}/${exp.totalStages}`
                  : `${hud.levelName} · ${hud.difficulty === 'hard' ? 'Hard' : 'Moderate'}`}
            </p>

            <div className="grid grid-cols-3 gap-2.5 mb-6 text-left">
              <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                <div className="text-[10px] font-mono-num text-[#83A7BC]">TIME</div>
                <div className="font-mono-num font-bold text-lg text-[#F2F8FB]">
                  {Math.ceil(hud.timeRemaining)}s
                </div>
              </div>
              <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                <div className="text-[10px] font-mono-num text-[#83A7BC]">AIR</div>
                <div className="font-mono-num font-bold text-lg text-[#FFD166]">
                  {Math.round(hud.air)}
                </div>
              </div>
              <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                <div className="text-[10px] font-mono-num text-[#83A7BC]">HULL</div>
                <div className="font-mono-num font-bold text-lg text-[#2EE6A6]">
                  {hud.hull}/{hud.maxHull}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3 rounded-md font-display font-bold text-base bg-[#E5A135] text-[#07131D] hover:bg-[#FFD166] transition-colors cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                data-testid="pause-settings-btn"
                onClick={onOpenSettings}
                className="w-full py-2.5 rounded-md font-semibold text-sm bg-[#0D2535] border border-[#67E8F9]/55 text-[#8CEBFF] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer"
              >
                HUD &amp; FX Settings
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="py-2.5 rounded-md font-semibold text-sm bg-[#10293B] border border-[#315064] text-[#D7EBF4] hover:border-[#78BED9] transition-colors cursor-pointer"
                >
                  {exp ? 'Restart Stage' : 'Restart'}
                </button>
                {dailyDiveMeta && onOpenDailyHub ? (
                  <button
                    type="button"
                    onClick={onOpenDailyHub}
                    className="py-2.5 rounded-md font-semibold text-sm bg-[#0A2B3F] border border-[#38BDF8]/60 text-[#B8F2FF] hover:border-[#67E8F9] transition-colors cursor-pointer"
                  >
                    Daily Hub
                  </button>
                ) : hud.isCustomLevel && onReturnEditor ? (
                  <button
                    type="button"
                    onClick={onReturnEditor}
                    className="py-2.5 rounded-md font-semibold text-sm bg-[#0F3132] border border-[#2EE6A6]/60 text-[#8BF7D0] hover:border-[#2EE6A6] transition-colors cursor-pointer"
                  >
                    {exp ? 'Expeditions' : 'Back to Editor'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onReturnTitle}
                    className="py-2.5 rounded-md font-semibold text-sm bg-[#0B1D2B] border border-[#264052] text-[#A2C3D6] hover:border-[#78BED9] transition-colors cursor-pointer"
                  >
                    Title Screen
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {hud.phase === 'victory' && exp && (
          <>
            <div className="flex justify-center mb-2">
              <MedalEmblem
                tier={exp.hasNextStage ? hud.stageMedal : exp.overallMedal}
                size="lg"
              />
            </div>
            <h2 className="font-display font-extrabold text-3xl text-[#2EE6A6] mb-0.5">
              {exp.hasNextStage
                ? `Stage ${exp.currentStageNumber}/${exp.totalStages} Complete`
                : 'Expedition Complete!'}
            </h2>
            <p className="font-mono-num text-xs font-bold text-[#FFD166] uppercase tracking-wider mb-1">
              {exp.hasNextStage
                ? `${getMedalLabel(hud.stageMedal)} Stage Medal`
                : `${getMedalLabel(exp.overallMedal)} Expedition Medal${
                    exp.isNewBestMedal ? ' · NEW BEST' : ''
                  }`}
            </p>
            <p className="text-sm text-[#A5C8DC] mb-4">
              {exp.hasNextStage
                ? `${exp.expeditionName} · Next: ${exp.nextStageName ?? 'Next Stage'}`
                : `${exp.expeditionName} · All ${exp.totalStages} Stages Cleared`}
            </p>

            {/* Expedition Metrics */}
            <div className="grid grid-cols-3 gap-2.5 mb-3 text-left">
              <div className="px-3 py-2 rounded-md bg-[#0B2030] border border-[#243E50]">
                <div className="text-[10px] font-mono-num text-[#83A7BC]">
                  {exp.hasNextStage ? 'STAGE TIME' : 'TOTAL TIME'}
                </div>
                <div className="font-mono-num font-bold text-base text-[#2EE6A6]">
                  {formatClearTime(exp.hasNextStage ? hud.elapsed : exp.cumulativeTime)}
                </div>
                <div className="font-mono-num text-[10px] text-[#83A7BC]">
                  Par {exp.hasNextStage ? hud.parTime ?? '--' : exp.totalParTime}s ·{' '}
                  <strong
                    className={
                      (exp.hasNextStage ? hud.metParTime : exp.metTotalParTime)
                        ? 'text-[#2EE6A6]'
                        : 'text-[#FF8AA5]'
                    }
                  >
                    {(exp.hasNextStage ? hud.metParTime : exp.metTotalParTime) ? 'MET' : 'OVER'}
                  </strong>
                </div>
              </div>
              <div className="px-3 py-2 rounded-md bg-[#0B2030] border border-[#243E50]">
                <div className="text-[10px] font-mono-num text-[#83A7BC]">
                  {exp.hasNextStage ? 'AIR USED' : 'TOTAL AIR'}
                </div>
                <div className="font-mono-num font-bold text-base text-[#FFD166]">
                  {exp.hasNextStage ? Math.round(hud.airConsumed) : exp.cumulativeAirConsumed}
                </div>
                <div className="font-mono-num text-[10px] text-[#83A7BC]">
                  Par ≤{exp.hasNextStage ? hud.parAir ?? '--' : exp.totalParAir} ·{' '}
                  <strong
                    className={
                      (exp.hasNextStage ? hud.metParAir : exp.metTotalParAir)
                        ? 'text-[#2EE6A6]'
                        : 'text-[#FF8AA5]'
                    }
                  >
                    {(exp.hasNextStage ? hud.metParAir : exp.metTotalParAir) ? 'MET' : 'OVER'}
                  </strong>
                </div>
              </div>
              <div className="px-3 py-2 rounded-md bg-[#0B2030] border border-[#243E50]">
                <div className="text-[10px] font-mono-num text-[#83A7BC]">
                  {exp.hasNextStage ? 'RUN SCORE' : 'TOTAL SCORE'}
                </div>
                <div className="font-mono-num font-bold text-base text-[#F2F8FB]">
                  {exp.cumulativeScore}
                </div>
                <div className="font-mono-num text-[10px] text-[#83A7BC]">
                  Stage +{Math.round(hud.score)}
                </div>
              </div>
            </div>

            {!exp.hasNextStage && exp.stageResults.length > 0 ? (
              <div className="mb-4 rounded-md bg-[#071825] border border-[#1E3647] p-2.5 text-left max-h-36 overflow-y-auto space-y-1">
                {exp.stageResults.map((res) => (
                  <div
                    key={res.stageIndex}
                    className="flex items-center justify-between gap-2 text-xs font-mono-num px-1.5 py-1 rounded-xs bg-[#0B2030]/70"
                  >
                    <span className="flex items-center gap-1.5 text-[#D8EEF7] truncate">
                      <MedalEmblem tier={res.medal} size="sm" />
                      <strong className="text-[#FFD166]">S{res.stageIndex + 1}</strong>
                      <span className="truncate">{res.stageName}</span>
                    </span>
                    <span className="shrink-0 text-[#9AC0D4]">
                      {formatClearTime(res.clearTime)} · {res.airConsumed}A
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs font-mono-num text-[#9AC0D4] flex flex-wrap justify-between gap-2 px-1 mb-4">
                <span>
                  Buoys {hud.buoysCollected}/{hud.totalBuoys} · Hull {hud.hull}/{hud.maxHull}
                </span>
                <span>Run Time {formatClearTime(exp.cumulativeTime)}</span>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {exp.hasNextStage && onNextExpeditionStage ? (
                <button
                  type="button"
                  data-start="true"
                  data-testid="next-expedition-stage-btn"
                  onClick={onNextExpeditionStage}
                  className="w-full py-3 rounded-md font-display font-bold text-base bg-[#2EE6A6] text-[#06151C] hover:bg-[#6DF2C4] transition-colors cursor-pointer"
                >
                  Next Stage ({exp.currentStageNumber + 1}/{exp.totalStages})
                </button>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  data-testid="restart-expedition-btn"
                  onClick={onRestartExpedition ?? onRestart}
                  className="w-full py-3 rounded-md font-display font-bold text-base bg-[#2EE6A6] text-[#06151C] hover:bg-[#6DF2C4] transition-colors cursor-pointer"
                >
                  Play Expedition Again
                </button>
              )}

              <button
                type="button"
                data-testid="status-upgrade-bay-btn"
                onClick={onOpenUpgradeBay}
                className="w-full py-2.5 rounded-md font-mono-num font-bold text-xs sm:text-sm bg-[#1B261C] border border-[#E5A135]/60 text-[#FFE29A] hover:border-[#FFD166] hover:bg-[#253224] transition-colors cursor-pointer"
              >
                Drydock Upgrade Bay · {hud.salvagedCredits} CR
                {hud.lastCreditsEarned > 0 ? ` (+${hud.lastCreditsEarned} CR)` : ''}
              </button>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onRestart}
                  className="py-2.5 rounded-md font-semibold text-xs sm:text-sm bg-[#10293B] border border-[#315064] text-[#D7EBF4] hover:border-[#78BED9] transition-colors cursor-pointer"
                >
                  Replay Stage
                </button>
                {onReturnEditor && (
                  <button
                    type="button"
                    onClick={onReturnEditor}
                    className="py-2.5 rounded-md font-semibold text-xs sm:text-sm bg-[#0F3132] border border-[#2EE6A6]/55 text-[#8BF7D0] hover:border-[#2EE6A6] transition-colors cursor-pointer"
                  >
                    Expeditions
                  </button>
                )}
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="py-2.5 rounded-md font-semibold text-xs sm:text-sm bg-[#0B1D2B] border border-[#264052] text-[#A2C3D6] hover:border-[#78BED9] transition-colors cursor-pointer"
                >
                  Title
                </button>
              </div>
            </div>
          </>
        )}

        {hud.phase === 'victory' && !exp && (
          <>
            {hud.isCustomLevel && hud.stageMedal !== 'none' && (
              <div className="flex justify-center mb-2">
                <MedalEmblem tier={hud.stageMedal} size="lg" />
              </div>
            )}
            <h2 className="font-display font-extrabold text-3xl text-[#2EE6A6] mb-1">
              {hud.isCustomLevel
                ? 'Custom Stage Cleared'
                : hasNextLevel
                  ? 'Stage Complete'
                  : 'All 10 Stages Cleared'}
            </h2>
            {hud.isCustomLevel && hud.stageMedal !== 'none' && (
              <p className="font-mono-num text-xs font-bold text-[#FFD166] uppercase tracking-wider mb-1">
                {getMedalLabel(hud.stageMedal)} Medal
              </p>
            )}
            <p className="text-sm text-[#A5C8DC] mb-2">
              {hud.levelName} · {hud.difficulty === 'hard' ? 'Hard' : 'Moderate'}
              {dailyDiveMeta?.advancedModifier ? ' · Rogue Surge (2× Spikes)' : ''}
            </p>

            {!hud.isCustomLevel && (hud.isNewBestScore || hud.isNewBestTime) && (
              <div className="text-xs font-mono-num font-bold text-[#FFD166] mb-4 tracking-wide">
                {hud.isNewBestScore && hud.isNewBestTime
                  ? 'NEW HIGH SCORE · NEW BEST TIME'
                  : hud.isNewBestScore
                    ? 'NEW HIGH SCORE RECORD'
                    : 'NEW FASTEST CLEAR TIME'}
              </div>
            )}

            {/* Mastery Metrics */}
            <div className="grid grid-cols-3 gap-2.5 mb-3.5 text-left">
              <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                <div className="text-[10px] font-mono-num text-[#83A7BC]">SCORE</div>
                <div className="font-mono-num font-bold text-lg text-[#FFD166]">
                  {Math.round(hud.score)}
                </div>
              </div>
              <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                <div className="text-[10px] font-mono-num text-[#83A7BC]">CLEAR TIME</div>
                <div className="font-mono-num font-bold text-lg text-[#2EE6A6]">
                  {formatClearTime(hud.elapsed)}
                </div>
                {hud.isCustomLevel && hud.parTime !== null && (
                  <div className="font-mono-num text-[10px] text-[#83A7BC]">
                    Par {hud.parTime}s ·{' '}
                    <strong className={hud.metParTime ? 'text-[#2EE6A6]' : 'text-[#FF8AA5]'}>
                      {hud.metParTime ? 'MET' : 'OVER'}
                    </strong>
                  </div>
                )}
              </div>
              <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                <div className="text-[10px] font-mono-num text-[#83A7BC]">
                  {hud.isCustomLevel ? 'AIR USED' : 'AIR LEFT'}
                </div>
                <div className="font-mono-num font-bold text-lg text-[#F2F8FB]">
                  {hud.isCustomLevel ? Math.round(hud.airConsumed) : Math.round(hud.air)}
                </div>
                {hud.isCustomLevel && hud.parAir !== null && (
                  <div className="font-mono-num text-[10px] text-[#83A7BC]">
                    Par ≤{hud.parAir} ·{' '}
                    <strong className={hud.metParAir ? 'text-[#2EE6A6]' : 'text-[#FF8AA5]'}>
                      {hud.metParAir ? 'MET' : 'OVER'}
                    </strong>
                  </div>
                )}
              </div>
            </div>

            <div className="text-xs font-mono-num text-[#9AC0D4] flex flex-wrap justify-between gap-2 px-1 mb-4">
              <span>
                Buoys {hud.buoysCollected}/{hud.totalBuoys}
                {hud.totalCaches > 0 ? ` · Caches ${hud.cachesCollected}/${hud.totalCaches}` : ''} · Hull{' '}
                {hud.hull}/{hud.maxHull}
              </span>
              {!hud.isCustomLevel && (
                <span>
                  Best {bestScore} · Fastest {formatClearTime(bestTime)}
                </span>
              )}
            </div>

            {dailyDiveMeta && dailyRunResult && (
              <div className="mb-3 px-3 py-2 rounded-md bg-[#0B2538] border border-[#38BDF8]/55 flex items-center justify-between gap-2 text-xs font-mono-num">
                <div className="text-left">
                  <div className="text-[#67E8F9] font-bold">
                    SEED {dailyDiveMeta.seed} · {dailyRunResult.rank ? `RANK #${dailyRunResult.rank}` : 'RANKED'}
                  </div>
                  <div className="text-[11px] text-[#9BC4D9]">
                    {dailyRunResult.isNewPersonalBest ? 'New Personal Best on this Seed!' : 'Recorded to Seed Leaderboard'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                      navigator.clipboard.writeText(dailyRunResult.shareToken).catch(() => {});
                    }
                    setCopiedToken(true);
                  }}
                  className="px-2.5 py-1.5 rounded bg-[#0E3133] border border-[#2EE6A6]/65 text-[#8BF7D0] hover:border-[#2EE6A6] font-bold text-[11px] whitespace-nowrap cursor-pointer"
                >
                  {copiedToken ? 'Code Copied!' : 'Copy Run Code'}
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {dailyDiveMeta && onOpenDailyHub ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={onOpenDailyHub}
                  className="w-full py-3 rounded-md font-display font-bold text-base bg-[#38BDF8] text-[#05131E] hover:bg-[#67E8F9] transition-colors cursor-pointer"
                >
                  View Seed Leaderboard ({dailyDiveMeta.seed})
                </button>
              ) : hud.isCustomLevel && onReturnEditor ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={onReturnEditor}
                  className="w-full py-3 rounded-md font-display font-bold text-base bg-[#2EE6A6] text-[#06151C] hover:bg-[#6DF2C4] transition-colors cursor-pointer"
                >
                  Back to Level Creator
                </button>
              ) : hasNextLevel ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={onNextLevel}
                  className="w-full py-3 rounded-md font-display font-bold text-base bg-[#2EE6A6] text-[#06151C] hover:bg-[#6DF2C4] transition-colors cursor-pointer"
                >
                  Next Level (Level {hud.levelNumber + 1})
                </button>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestart}
                  className="w-full py-3 rounded-md font-display font-bold text-base bg-[#2EE6A6] text-[#06151C] hover:bg-[#6DF2C4] transition-colors cursor-pointer"
                >
                  Play Again
                </button>
              )}

              {!dailyDiveMeta && hud.isCustomLevel && onApplyRunAsPar && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyRunAsPar(
                      Math.max(5, Math.ceil(hud.elapsed)),
                      Math.max(5, Math.ceil(hud.airConsumed))
                    );
                    setParApplied(true);
                  }}
                  className="w-full py-2 rounded-md font-mono-num font-bold text-xs bg-[#123044] border border-[#C99B4E]/55 text-[#FFD166] hover:border-[#FFD166] transition-colors cursor-pointer"
                >
                  {parApplied
                    ? 'Author Par Updated from This Run!'
                    : `Set Run as Author Par (${Math.max(5, Math.ceil(hud.elapsed))}s · ${Math.max(5, Math.ceil(hud.airConsumed))} Air)`}
                </button>
              )}

              <button
                type="button"
                data-testid="status-upgrade-bay-btn"
                onClick={onOpenUpgradeBay}
                className="w-full py-2.5 rounded-md font-mono-num font-bold text-xs sm:text-sm bg-[#1B261C] border border-[#E5A135]/60 text-[#FFE29A] hover:border-[#FFD166] hover:bg-[#253224] transition-colors cursor-pointer"
              >
                Drydock Upgrade Bay · {hud.salvagedCredits} CR
                {hud.lastCreditsEarned > 0 ? ` (+${hud.lastCreditsEarned} CR)` : ''}
              </button>
              {hud.lastCreditBreakdown && hud.lastCreditBreakdown.cargoJettisonPenalty > 0 && (
                <div className="text-[11px] font-mono-num text-[#FF9BB3]">
                  Emergency cargo jettisoned: -{hud.lastCreditBreakdown.cargoJettisonPenalty} CR
                </div>
              )}

              <div className={`grid gap-2 ${hud.isCustomLevel ? 'grid-cols-2' : 'grid-cols-3'}`}>
                <button
                  type="button"
                  onClick={onRestart}
                  className="py-2.5 rounded-md font-semibold text-xs sm:text-sm bg-[#10293B] border border-[#315064] text-[#D7EBF4] hover:border-[#78BED9] transition-colors cursor-pointer"
                >
                  Replay
                </button>
                {!hud.isCustomLevel && (
                  <button
                    type="button"
                    onClick={() => onOpenLeaderboard(hud.levelNumber)}
                    className="py-2.5 rounded-md font-semibold text-xs sm:text-sm bg-[#10293B] border border-[#C99B4E]/45 text-[#FFD166] hover:border-[#FFD166] transition-colors cursor-pointer"
                  >
                    Leaderboard
                  </button>
                )}
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="py-2.5 rounded-md font-semibold text-xs sm:text-sm bg-[#0B1D2B] border border-[#264052] text-[#A2C3D6] hover:border-[#78BED9] transition-colors cursor-pointer"
                >
                  Title
                </button>
              </div>
            </div>
          </>
        )}

        {hud.phase === 'defeat' && (
          <>
            <h2 className="font-display font-extrabold text-3xl text-[#EF476F] mb-1">
              {defeatCopy.title}
            </h2>
            <p className="text-sm text-[#A5C8DC] mb-5">
              {exp
                ? `${exp.expeditionName} · Stage ${exp.currentStageNumber}/${exp.totalStages} — ${defeatCopy.detail}`
                : defeatCopy.detail}
            </p>

            {/* Progress-Toward-Goal Metrics */}
            <div className="grid grid-cols-3 gap-2.5 mb-6 text-left">
              <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                <div className="text-[10px] font-mono-num text-[#83A7BC]">
                  {hud.totalSwitches > 0 ? 'LOCKS' : 'BUOYS'}
                </div>
                <div className="font-mono-num font-bold text-lg text-[#F2F8FB]">
                  {hud.totalSwitches > 0
                    ? `${hud.switchesActivated}/${hud.totalSwitches}`
                    : `${hud.buoysCollected}/${hud.totalBuoys}`}
                </div>
              </div>
              {exp ? (
                <>
                  <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                    <div className="text-[10px] font-mono-num text-[#83A7BC]">STAGE</div>
                    <div className="font-mono-num font-bold text-lg text-[#FFD166]">
                      {exp.currentStageNumber}/{exp.totalStages}
                    </div>
                  </div>
                  <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                    <div className="text-[10px] font-mono-num text-[#83A7BC]">RUN SCORE</div>
                    <div className="font-mono-num font-bold text-lg text-[#2EE6A6]">
                      {exp.cumulativeScore}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                    <div className="text-[10px] font-mono-num text-[#83A7BC]">BEST SCORE</div>
                    <div className="font-mono-num font-bold text-lg text-[#FFD166]">
                      {bestScore || '--'}
                    </div>
                  </div>
                  <div className="px-3 py-2.5 rounded-md bg-[#0B2030] border border-[#243E50]">
                    <div className="text-[10px] font-mono-num text-[#83A7BC]">BEST TIME</div>
                    <div className="font-mono-num font-bold text-lg text-[#2EE6A6]">
                      {formatClearTime(bestTime)}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="w-full py-3 rounded-md font-display font-bold text-base bg-[#E5A135] text-[#07131D] hover:bg-[#FFD166] transition-colors cursor-pointer"
              >
                {exp ? 'Retry Stage' : 'Try Again'}
              </button>
              <button
                type="button"
                data-testid="status-upgrade-bay-btn"
                onClick={onOpenUpgradeBay}
                className="w-full py-2.5 rounded-md font-mono-num font-bold text-xs sm:text-sm bg-[#1B261C] border border-[#E5A135]/60 text-[#FFE29A] hover:border-[#FFD166] hover:bg-[#253224] transition-colors cursor-pointer"
              >
                Drydock Upgrade Bay · {hud.salvagedCredits} CR
                {hud.lastCreditsEarned > 0 ? ` (+${hud.lastCreditsEarned} CR salvaged)` : ''}
              </button>
              {hud.lastCreditBreakdown && hud.lastCreditBreakdown.cargoJettisonPenalty > 0 && (
                <div className="text-[11px] font-mono-num text-[#FF9BB3]">
                  Emergency cargo jettisoned: -{hud.lastCreditBreakdown.cargoJettisonPenalty} CR
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                {dailyDiveMeta && onOpenDailyHub ? (
                  <button
                    type="button"
                    onClick={onOpenDailyHub}
                    className="py-2.5 rounded-md font-semibold text-sm bg-[#0A2B3F] border border-[#38BDF8]/60 text-[#B8F2FF] hover:border-[#67E8F9] transition-colors cursor-pointer"
                  >
                    Daily Hub
                  </button>
                ) : hud.isCustomLevel && onReturnEditor ? (
                  <button
                    type="button"
                    onClick={onReturnEditor}
                    className="py-2.5 rounded-md font-semibold text-sm bg-[#0F3132] border border-[#2EE6A6]/60 text-[#8BF7D0] hover:border-[#2EE6A6] transition-colors cursor-pointer"
                  >
                    {exp ? 'Expeditions' : 'Back to Editor'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenLeaderboard(hud.levelNumber)}
                    className="py-2.5 rounded-md font-semibold text-sm bg-[#10293B] border border-[#C99B4E]/45 text-[#FFD166] hover:border-[#FFD166] transition-colors cursor-pointer"
                  >
                    Leaderboard
                  </button>
                )}
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="py-2.5 rounded-md font-semibold text-sm bg-[#0B1D2B] border border-[#264052] text-[#A2C3D6] hover:border-[#78BED9] transition-colors cursor-pointer"
                >
                  Title Screen
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

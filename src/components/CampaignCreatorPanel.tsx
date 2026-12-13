import { useMemo, useState } from 'react';
import {
  addStageToExpedition,
  createNewExpedition,
  CustomExpedition,
  getCombinedStageLibrary,
  removeStageFromExpedition,
  reorderExpeditionStage,
  resolveExpeditionStages,
} from '../game/expedition';
import { ExpeditionMedalRecord } from '../game/medals';
import { SandboxBlueprint } from '../game/sandbox';
import { formatClearTime } from '../game/storage';
import { MedalEmblem } from './MedalEmblem';

interface CampaignCreatorPanelProps {
  expedition: CustomExpedition;
  savedExpeditions: CustomExpedition[];
  expeditionMedals: Record<string, ExpeditionMedalRecord>;
  savedBlueprints: SandboxBlueprint[];
  activeDraft: SandboxBlueprint;
  onChangeExpedition: (next: CustomExpedition) => void;
  onSaveExpedition: (exp: CustomExpedition) => void;
  onSelectExpedition: (exp: CustomExpedition) => void;
  onDeleteExpedition: (id: string) => void;
  onPlayExpedition: (exp: CustomExpedition, library: SandboxBlueprint[]) => void;
  onEditStageInBuilder: (bp: SandboxBlueprint) => void;
  onCreateNewStage: () => void;
}

export function CampaignCreatorPanel({
  expedition,
  savedExpeditions,
  expeditionMedals,
  savedBlueprints,
  activeDraft,
  onChangeExpedition,
  onSaveExpedition,
  onSelectExpedition,
  onDeleteExpedition,
  onPlayExpedition,
  onEditStageInBuilder,
  onCreateNewStage,
}: CampaignCreatorPanelProps) {
  const [savedToast, setSavedToast] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stageLibrary = useMemo(
    () => getCombinedStageLibrary(savedBlueprints, activeDraft),
    [savedBlueprints, activeDraft]
  );

  const resolvedStages = useMemo(
    () => resolveExpeditionStages(expedition, stageLibrary),
    [expedition, stageLibrary]
  );

  const validStageCount = resolvedStages.filter((s) => s.blueprint !== null).length;
  const totalParTime = resolvedStages.reduce(
    (sum, s) => sum + (s.blueprint?.parTime ?? 0),
    0
  );
  const totalParAir = resolvedStages.reduce(
    (sum, s) => sum + (s.blueprint?.parAir ?? 0),
    0
  );
  const activeMedalRecord = expeditionMedals[expedition.id];

  const handleSave = () => {
    onSaveExpedition(expedition);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <div
      className="flex-1 flex min-h-0 bg-[#051019] text-[#E6F1F5]"
      data-testid="campaign-creator"
    >
      {/* Left Column: Saved Expeditions Roster */}
      <aside className="w-60 shrink-0 bg-[#071622] border-r border-[#1F3748] p-3 flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-2.5">
          <span className="font-mono-num text-[11px] font-bold tracking-wider text-[#9AC0D4]">
            EXPEDITIONS ({savedExpeditions.length})
          </span>
          <button
            type="button"
            onClick={() => {
              setConfirmDeleteId(null);
              onChangeExpedition(createNewExpedition([]));
            }}
            className="px-2 py-1 rounded-xs bg-[#123044] border border-[#325970] text-[11px] font-semibold text-[#FFD166] hover:border-[#FFD166] transition-colors cursor-pointer"
          >
            + New
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
          {savedExpeditions.map((item) => {
            const isSelected = item.id === expedition.id;
            const confirming = confirmDeleteId === item.id;
            const medalRec = expeditionMedals[item.id];
            return (
              <div
                key={item.id}
                className={`rounded-sm border p-2 transition-colors ${
                  isSelected
                    ? 'bg-[#123044] border-[#FFD166]'
                    : 'bg-[#0A1C29] border-[#1F3647] hover:border-[#5D95B0]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteId(null);
                    onSelectExpedition(item);
                  }}
                  className="w-full text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-display font-bold text-xs text-[#F4F9FC] truncate">
                      {item.name}
                    </span>
                    {medalRec && medalRec.bestMedal !== 'none' && (
                      <MedalEmblem tier={medalRec.bestMedal} size="sm" />
                    )}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#8EB4C9] mt-0.5">
                    {item.stageIds.length} {item.stageIds.length === 1 ? 'Stage' : 'Stages'}
                    {medalRec ? ` · Best ${formatClearTime(medalRec.bestTime)}` : ''}
                  </div>
                </button>

                <div className="flex justify-end mt-1.5 pt-1 border-t border-[#183040]">
                  {confirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteExpedition(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-1.5 py-0.5 rounded-xs bg-[#EF476F] text-[#07131D] text-[10px] font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[10px] text-[#95B9CE] hover:text-[#F4F9FC] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete expedition ${item.name}`}
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="text-[10px] font-mono-num text-[#7DA2B8] hover:text-[#FF8AA5] cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Center Column: Multi-Stage Sequence Builder */}
      <section className="flex-1 flex flex-col min-w-0 p-4 sm:p-5 overflow-hidden">
        {/* Expedition Header Form */}
        <div className="rounded-md bg-[#081A27] border border-[#243E50] p-3.5 mb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex-1 min-w-[220px] space-y-2">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="expedition-name"
                  className="text-[10px] font-mono-num tracking-wider text-[#8EB4C9] shrink-0"
                >
                  EXPEDITION
                </label>
                <input
                  id="expedition-name"
                  type="text"
                  maxLength={32}
                  value={expedition.name}
                  onChange={(e) =>
                    onChangeExpedition({ ...expedition, name: e.target.value })
                  }
                  placeholder="Custom Salvage Expedition"
                  className="flex-1 px-2.5 py-1.5 rounded-sm bg-[#06131D] border border-[#2D4D62] font-display font-bold text-sm text-[#F4F9FC] focus:outline-none focus:border-[#FFD166]"
                />
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="expedition-desc"
                  className="text-[10px] font-mono-num tracking-wider text-[#8EB4C9] shrink-0"
                >
                  BRIEFING
                </label>
                <input
                  id="expedition-desc"
                  type="text"
                  maxLength={110}
                  value={expedition.description}
                  onChange={(e) =>
                    onChangeExpedition({ ...expedition, description: e.target.value })
                  }
                  placeholder="Describe your sequential salvage route..."
                  className="flex-1 px-2.5 py-1 rounded-sm bg-[#06131D] border border-[#233D4E] text-xs text-[#C5DFED] focus:outline-none focus:border-[#78BED9]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSave}
                className="px-3.5 py-2 rounded-sm bg-[#123044] border border-[#C99B4E]/55 text-xs font-semibold text-[#FFD166] hover:border-[#FFD166] transition-colors cursor-pointer whitespace-nowrap"
              >
                {savedToast ? 'Saved!' : 'Save Expedition'}
              </button>
              <button
                type="button"
                data-testid="play-expedition-btn"
                disabled={validStageCount === 0}
                onClick={() => onPlayExpedition(expedition, stageLibrary)}
                className="px-4 py-2 rounded-sm font-display font-bold text-xs sm:text-sm bg-[#2EE6A6] text-[#06151C] hover:bg-[#6DF2C4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                Play Expedition ▶
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 mt-2.5 pt-2 border-t border-[#183040] font-mono-num text-[11px] text-[#8EB4C9]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                STAGES <strong className="text-[#F4F9FC]">{validStageCount}</strong>/12
              </span>
              <span>
                PAR TIME <strong className="text-[#2EE6A6]">≤ {totalParTime}s</strong>
              </span>
              <span>
                PAR AIR <strong className="text-[#FFD166]">≤ {totalParAir}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              {activeMedalRecord && activeMedalRecord.bestMedal !== 'none' ? (
                <>
                  <MedalEmblem tier={activeMedalRecord.bestMedal} size="sm" showLabel />
                  <span className="text-[#9AC0D4]">
                    · {formatClearTime(activeMedalRecord.bestTime)} · {activeMedalRecord.lowestAirUsed} Air
                  </span>
                </>
              ) : (
                <span className="text-[#789AB0]">MEDAL: UNCLAIMED</span>
              )}
            </div>
          </div>
        </div>

        {/* Sequential Stage Chain */}
        <div className="flex-1 overflow-y-auto pr-1">
          {resolvedStages.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center rounded-md border border-dashed border-[#2C4B5E] bg-[#071622]/70 p-6 text-center">
              <p className="font-display font-bold text-base text-[#D8EEF7]">
                No Stages Linked Yet
              </p>
              <p className="text-xs text-[#8EB4C9] max-w-sm mt-1">
                Click <strong>+ Add</strong> on any custom stage in the library on the right to link levels into a sequential salvage expedition.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {resolvedStages.map((entry, idx) => {
                const bp = entry.blueprint;
                const isFirst = idx === 0;
                const isLast = idx === resolvedStages.length - 1;
                return (
                  <div key={`${entry.blueprintId}-${idx}`}>
                    <div
                      className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 rounded-md border ${
                        bp
                          ? 'bg-[#091D2B] border-[#264357]'
                          : 'bg-[#28151D] border-[#EF476F]/55'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-16 shrink-0 text-center py-1 rounded-xs bg-[#0E283A] border border-[#2F5269] font-mono-num text-[11px] font-bold text-[#FFD166]">
                          STAGE {idx + 1}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-display font-bold text-sm text-[#F4F9FC] truncate">
                              {bp ? bp.name : 'Missing Custom Level'}
                            </span>
                            {bp && (
                              <span
                                className={`font-mono-num text-[10px] font-bold ${
                                  bp.strictAirCap ? 'text-[#FF8AA5]' : 'text-[#2EE6A6]'
                                }`}
                              >
                                {bp.strictAirCap ? 'HARD' : 'MOD'}
                              </span>
                            )}
                          </div>
                          {bp ? (
                            <div className="font-mono-num text-[11px] text-[#89AFC4] mt-0.5">
                              <span className="text-[#2EE6A6]">PAR {bp.parTime}s</span>
                              {' · '}
                              <span className="text-[#FFD166]">PAR AIR ≤{bp.parAir}</span>
                              {' · '}
                              LIMIT {bp.timeLimit}s / AIR {bp.maxAir} · {bp.waterZones.length}W ·{' '}
                              {bp.currents.length}C · {bp.switches.length}S · {bp.spikes.length}Sp
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#FF8AA5] mt-0.5">
                              Blueprint was deleted — remove or replace this stage.
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isFirst}
                          aria-label={`Move Stage ${idx + 1} up`}
                          onClick={() =>
                            onChangeExpedition(reorderExpeditionStage(expedition, idx, idx - 1))
                          }
                          className="w-7 h-7 rounded-xs bg-[#0E2536] border border-[#2B495C] text-xs font-bold text-[#D8EEF7] hover:border-[#FFD166] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={isLast}
                          aria-label={`Move Stage ${idx + 1} down`}
                          onClick={() =>
                            onChangeExpedition(reorderExpeditionStage(expedition, idx, idx + 1))
                          }
                          className="w-7 h-7 rounded-xs bg-[#0E2536] border border-[#2B495C] text-xs font-bold text-[#D8EEF7] hover:border-[#FFD166] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          ↓
                        </button>
                        {bp && (
                          <button
                            type="button"
                            onClick={() => onEditStageInBuilder(bp)}
                            className="px-2.5 h-7 rounded-xs bg-[#10293B] border border-[#315469] text-[11px] font-semibold text-[#C5DFED] hover:border-[#2EE6A6] hover:text-[#2EE6A6] cursor-pointer"
                          >
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Remove Stage ${idx + 1}`}
                          onClick={() =>
                            onChangeExpedition(removeStageFromExpedition(expedition, idx))
                          }
                          className="px-2 h-7 rounded-xs bg-[#2C141E] border border-[#EF476F]/50 text-[11px] font-mono-num text-[#FF8AA5] hover:bg-[#EF476F] hover:text-[#07131D] cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    {!isLast && (
                      <div
                        className="flex justify-center py-0.5 text-[#2EE6A6]/70 font-mono-num text-xs select-none"
                        aria-hidden="true"
                      >
                        ↓
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Right Column: Custom Stage Library */}
      <aside className="w-72 shrink-0 bg-[#071622] border-l border-[#1F3748] p-3 flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-2">
          <span className="font-mono-num text-[11px] font-bold tracking-wider text-[#9AC0D4]">
            STAGE LIBRARY ({stageLibrary.length})
          </span>
          <button
            type="button"
            onClick={onCreateNewStage}
            className="px-2 py-1 rounded-xs bg-[#0F3132] border border-[#2EE6A6]/60 text-[11px] font-semibold text-[#8BF7D0] hover:border-[#2EE6A6] cursor-pointer"
          >
            + Build Stage
          </button>
        </div>

        <p className="text-[11px] text-[#7CA0B6] mb-2.5 leading-snug">
          Add any saved custom level or starter template to chain into your expedition.
        </p>

        <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
          {stageLibrary.map((bp) => {
            const isBuiltin = bp.id.startsWith('tpl-');
            const isActiveDraft = bp.id === activeDraft.id;
            const addedCount = expedition.stageIds.filter((id) => id === bp.id).length;
            return (
              <div
                key={bp.id}
                className="rounded-sm bg-[#0A1C29] border border-[#213B4D] p-2.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display font-bold text-xs text-[#F4F9FC] truncate">
                      {bp.name}
                    </div>
                    <div className="font-mono-num text-[10px] text-[#83A7BC] mt-0.5">
                      {isBuiltin ? 'TEMPLATE' : isActiveDraft ? 'CURRENT DRAFT' : 'SAVED CUSTOM'}
                      {' · '}
                      <span className={bp.strictAirCap ? 'text-[#FF8AA5]' : 'text-[#2EE6A6]'}>
                        {bp.strictAirCap ? 'HARD' : 'MOD'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Add ${bp.name} to expedition`}
                    disabled={expedition.stageIds.length >= 12}
                    onClick={() => onChangeExpedition(addStageToExpedition(expedition, bp.id))}
                    className="px-2.5 py-1 rounded-xs bg-[#123044] border border-[#2EE6A6]/60 text-[11px] font-mono-num font-bold text-[#8BF7D0] hover:bg-[#2EE6A6] hover:text-[#06151C] disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    + Add
                  </button>
                </div>

                <div className="flex items-center justify-between font-mono-num text-[10px] text-[#7B9FB4]">
                  <span>
                    <span className="text-[#2EE6A6]">PAR {bp.parTime}s</span>
                    {' · '}
                    <span className="text-[#FFD166]">AIR ≤{bp.parAir}</span>
                  </span>
                  {addedCount > 0 && (
                    <span className="text-[#FFD166]">In route ×{addedCount}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

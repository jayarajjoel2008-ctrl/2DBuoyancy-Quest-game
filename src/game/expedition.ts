import { evaluateParMedal, MedalTier } from './medals';
import {
  compileSandboxBlueprint,
  createBrineLockTemplate,
  createDualBasinTemplate,
  makeId,
  SandboxBlueprint,
} from './sandbox';
import { ExpeditionHudSummary, ExpeditionStageResultSummary, LevelConfig } from './types';

export interface CustomExpedition {
  id: string;
  name: string;
  description: string;
  stageIds: string[];
  updatedAt: number;
}

export type ExpeditionStageResult = ExpeditionStageResultSummary;

export interface ExpeditionRunState {
  expeditionId: string;
  expeditionName: string;
  stages: LevelConfig[];
  currentStageIndex: number;
  stageResults: ExpeditionStageResult[];
  cumulativeScore: number;
  cumulativeTime: number;
  cumulativeAirConsumed: number;
  totalParTime: number;
  totalParAir: number;
  overallMedal: MedalTier;
  metTotalParTime: boolean;
  metTotalParAir: boolean;
  isNewBestMedal: boolean;
  completed: boolean;
}

const EXPEDITION_STORAGE_KEY = 'buoyancy_quest_expeditions_v1';

export function getBuiltinStageLibrary(): SandboxBlueprint[] {
  return [createBrineLockTemplate(), createDualBasinTemplate()];
}

export function getCombinedStageLibrary(
  savedBlueprints: SandboxBlueprint[],
  activeDraft?: SandboxBlueprint
): SandboxBlueprint[] {
  const byId = new Map<string, SandboxBlueprint>();
  if (activeDraft) {
    byId.set(activeDraft.id, activeDraft);
  }
  for (const bp of savedBlueprints) {
    if (!byId.has(bp.id)) byId.set(bp.id, bp);
  }
  for (const builtin of getBuiltinStageLibrary()) {
    if (!byId.has(builtin.id)) byId.set(builtin.id, builtin);
  }
  return Array.from(byId.values());
}

export function createStarterExpedition(): CustomExpedition {
  return {
    id: 'exp-starter-abyssal',
    name: 'Abyssal Salvage Run',
    description: 'Link brine density locks with dual-pod shear currents in a 2-stage test expedition.',
    stageIds: ['tpl-brine-lock', 'tpl-dual-basin'],
    updatedAt: Date.now(),
  };
}

export function createNewExpedition(defaultStageIds: string[] = []): CustomExpedition {
  return {
    id: makeId('exp'),
    name: 'New Salvage Expedition',
    description: 'Custom multi-stage buoyancy challenge.',
    stageIds: [...defaultStageIds],
    updatedAt: Date.now(),
  };
}

export function addStageToExpedition(
  exp: CustomExpedition,
  blueprintId: string
): CustomExpedition {
  if (exp.stageIds.length >= 12) return exp;
  return {
    ...exp,
    stageIds: [...exp.stageIds, blueprintId],
    updatedAt: Date.now(),
  };
}

export function removeStageFromExpedition(
  exp: CustomExpedition,
  stageIndex: number
): CustomExpedition {
  if (stageIndex < 0 || stageIndex >= exp.stageIds.length) return exp;
  const next = exp.stageIds.filter((_, idx) => idx !== stageIndex);
  return {
    ...exp,
    stageIds: next,
    updatedAt: Date.now(),
  };
}

export function reorderExpeditionStage(
  exp: CustomExpedition,
  fromIndex: number,
  toIndex: number
): CustomExpedition {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= exp.stageIds.length ||
    toIndex >= exp.stageIds.length
  ) {
    return exp;
  }
  const next = [...exp.stageIds];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return {
    ...exp,
    stageIds: next,
    updatedAt: Date.now(),
  };
}

export interface ResolvedStageEntry {
  stageIndex: number;
  blueprintId: string;
  blueprint: SandboxBlueprint | null;
}

export function resolveExpeditionStages(
  exp: CustomExpedition,
  library: SandboxBlueprint[]
): ResolvedStageEntry[] {
  const byId = new Map(library.map((bp) => [bp.id, bp]));
  return exp.stageIds.map((blueprintId, stageIndex) => ({
    stageIndex,
    blueprintId,
    blueprint: byId.get(blueprintId) ?? null,
  }));
}

export function createExpeditionRun(
  exp: CustomExpedition,
  library: SandboxBlueprint[]
): ExpeditionRunState | null {
  const resolved = resolveExpeditionStages(exp, library);
  const validBlueprints = resolved
    .map((r) => r.blueprint)
    .filter((bp): bp is SandboxBlueprint => bp !== null);

  if (validBlueprints.length === 0) return null;

  const total = validBlueprints.length;
  const stages: LevelConfig[] = validBlueprints.map((bp, idx) => {
    const compiled = compileSandboxBlueprint(bp);
    return {
      ...compiled,
      levelNumber: idx + 1,
      name: `Stage ${idx + 1}/${total} · ${bp.name.trim() || 'Untitled'}`,
      shortName: bp.name.trim() || `Stage ${idx + 1}`,
      subtitle: `${exp.name.trim() || 'Custom Expedition'}`,
    };
  });

  const totalParTime = stages.reduce(
    (sum, s) => sum + (s.parTime ?? Math.round(s.timeLimit * 0.55)),
    0
  );
  const totalParAir = stages.reduce(
    (sum, s) => sum + (s.parAir ?? Math.round(s.maxAir * 0.55)),
    0
  );

  return {
    expeditionId: exp.id,
    expeditionName: exp.name.trim() || 'Custom Expedition',
    stages,
    currentStageIndex: 0,
    stageResults: [],
    cumulativeScore: 0,
    cumulativeTime: 0,
    cumulativeAirConsumed: 0,
    totalParTime,
    totalParAir,
    overallMedal: 'none',
    metTotalParTime: false,
    metTotalParAir: false,
    isNewBestMedal: false,
    completed: false,
  };
}

export function recordExpeditionStageClear(
  run: ExpeditionRunState,
  result: {
    score: number;
    clearTime: number;
    airConsumed?: number;
    hullRemaining: number;
    airRemaining: number;
  }
): { nextRun: ExpeditionRunState; hasNextStage: boolean; stageMedal: MedalTier } {
  const currentStage = run.stages[run.currentStageIndex];
  const roundedScore = Math.max(0, Math.round(result.score));
  const roundedTime = Math.max(0.1, Math.round(result.clearTime * 10) / 10);
  const stageMaxAir = currentStage?.maxAir ?? 100;
  const fallbackAirUsed = Math.max(0, stageMaxAir - result.airRemaining);
  const roundedAirUsed = Math.max(0, Math.round(result.airConsumed ?? fallbackAirUsed));
  const stageParTime = currentStage?.parTime ?? Math.round((currentStage?.timeLimit ?? 90) * 0.55);
  const stageParAir = currentStage?.parAir ?? Math.round(stageMaxAir * 0.55);
  const stageEval = evaluateParMedal(roundedTime, roundedAirUsed, {
    parTime: stageParTime,
    parAir: stageParAir,
  });

  // Replace result if player replayed the same stage index, else append
  const filteredResults = run.stageResults.filter(
    (r) => r.stageIndex !== run.currentStageIndex
  );
  const nextResults: ExpeditionStageResult[] = [
    ...filteredResults,
    {
      stageIndex: run.currentStageIndex,
      stageName: currentStage?.shortName ?? `Stage ${run.currentStageIndex + 1}`,
      score: roundedScore,
      clearTime: roundedTime,
      airConsumed: roundedAirUsed,
      parTime: stageParTime,
      parAir: stageParAir,
      medal: stageEval.medal,
      metParTime: stageEval.metParTime,
      metParAir: stageEval.metParAir,
      hullRemaining: result.hullRemaining,
      airRemaining: Math.round(result.airRemaining),
    },
  ].sort((a, b) => a.stageIndex - b.stageIndex);

  const cumulativeScore = nextResults.reduce((acc, r) => acc + r.score, 0);
  const cumulativeTime =
    Math.round(nextResults.reduce((acc, r) => acc + r.clearTime, 0) * 10) / 10;
  const cumulativeAirConsumed = nextResults.reduce((acc, r) => acc + r.airConsumed, 0);
  const hasNextStage = run.currentStageIndex + 1 < run.stages.length;

  let overallMedal: MedalTier = run.overallMedal;
  let metTotalParTime = false;
  let metTotalParAir = false;
  if (!hasNextStage) {
    const overallEval = evaluateParMedal(cumulativeTime, cumulativeAirConsumed, {
      parTime: run.totalParTime,
      parAir: run.totalParAir,
    });
    overallMedal = overallEval.medal;
    metTotalParTime = overallEval.metParTime;
    metTotalParAir = overallEval.metParAir;
  }

  return {
    nextRun: {
      ...run,
      stageResults: nextResults,
      cumulativeScore,
      cumulativeTime,
      cumulativeAirConsumed,
      overallMedal,
      metTotalParTime,
      metTotalParAir,
      completed: !hasNextStage,
    },
    hasNextStage,
    stageMedal: stageEval.medal,
  };
}

export function advanceExpeditionStage(run: ExpeditionRunState): ExpeditionRunState {
  if (run.currentStageIndex + 1 >= run.stages.length) return run;
  return {
    ...run,
    currentStageIndex: run.currentStageIndex + 1,
  };
}

export function toExpeditionHudSummary(
  run: ExpeditionRunState | null
): ExpeditionHudSummary | null {
  if (!run) return null;
  const hasNextStage = run.currentStageIndex + 1 < run.stages.length;
  return {
    expeditionId: run.expeditionId,
    expeditionName: run.expeditionName,
    currentStageNumber: run.currentStageIndex + 1,
    totalStages: run.stages.length,
    cumulativeScore: run.cumulativeScore,
    cumulativeTime: run.cumulativeTime,
    cumulativeAirConsumed: run.cumulativeAirConsumed,
    totalParTime: run.totalParTime,
    totalParAir: run.totalParAir,
    overallMedal: run.overallMedal,
    metTotalParTime: run.metTotalParTime,
    metTotalParAir: run.metTotalParAir,
    isNewBestMedal: run.isNewBestMedal,
    hasNextStage,
    nextStageName: hasNextStage ? run.stages[run.currentStageIndex + 1].shortName : null,
    stageResults: run.stageResults,
  };
}

export function loadSavedExpeditions(): CustomExpedition[] {
  if (typeof window === 'undefined') return [createStarterExpedition()];
  try {
    const raw = window.localStorage.getItem(EXPEDITION_STORAGE_KEY);
    if (!raw) return [createStarterExpedition()];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createStarterExpedition()];
    }
    return parsed.filter(
      (item): item is CustomExpedition =>
        Boolean(
          item &&
            typeof item.id === 'string' &&
            typeof item.name === 'string' &&
            Array.isArray(item.stageIds)
        )
    );
  } catch {
    return [createStarterExpedition()];
  }
}

export function saveExpeditionToStorage(exp: CustomExpedition): CustomExpedition[] {
  const existing = loadSavedExpeditions();
  const stamped: CustomExpedition = {
    ...exp,
    name: exp.name.trim().slice(0, 32) || 'Untitled Expedition',
    description: exp.description.trim().slice(0, 110),
    updatedAt: Date.now(),
  };
  const next = [stamped, ...existing.filter((item) => item.id !== stamped.id)].slice(0, 20);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(EXPEDITION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return next;
}

export function deleteExpeditionFromStorage(id: string): CustomExpedition[] {
  const next = loadSavedExpeditions().filter((item) => item.id !== id);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(EXPEDITION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return next;
}

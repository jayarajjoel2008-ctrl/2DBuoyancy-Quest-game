import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AchievementsModal } from './components/AchievementsModal';
import { DailyDiveModal } from './components/DailyDiveModal';
import { DailyStreakModal } from './components/DailyStreakModal';
import { HudOverlay } from './components/HudOverlay';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MarineEncyclopediaModal } from './components/MarineEncyclopediaModal';
import { ParticleFxPanel } from './components/ParticleFxPanel';
import { SandboxEditor } from './components/SandboxEditor';
import { DailyRunSummary, StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { UpgradeBayModal } from './components/UpgradeBayModal';
import {
  AchievementsStore,
  AchievementTelemetryStats,
  claimAchievementReward,
  claimAllAchievementRewards,
  equipPilotBadge,
  evaluateAchievements,
  loadAchievementsFromStorage,
  recordAchievementTelemetry,
  saveAchievementsToStorage,
} from './game/achievements';
import { AudioMixerConfig } from './game/ambientMixer';
import { soundEngine } from './game/audio';
import {
  DailyDiveMeta,
  GeneratedDailyDive,
  getDailyDiveSeedForDate,
  normalizeDiveSeed,
} from './game/dailyDive';
import {
  DailyLeaderboardEntry,
  encodeDailyRunToken,
  getEntryRank,
  getSeedLeaderboard,
  loadDailyLeaderboardsFromStorage,
  recordDailyDiveRun,
  saveDailyLeaderboardsToStorage,
} from './game/dailyLeaderboard';
import {
  claimAllDailyMissionRewards,
  claimDailyMissionReward,
  evaluateDailyMissions,
  loadDailyMissionsFromStorage,
  recordDailyMissionVictory,
  saveDailyMissionsToStorage,
} from './game/dailyMissions';
import {
  claimAllDailyStreakRewards,
  claimDailyLoginBonus,
  claimDailyStreakMilestone,
  equipPilotBadgeSkin,
  evaluateDailyStreak,
  loadDailyStreakFromStorage,
  recordDailyLogin,
  recordDailyStreakMissionClear,
  saveDailyStreakToStorage,
} from './game/dailyStreak';
import {
  CODEX_ENTRIES,
  CodexDiscoveryState,
  CodexDiscoveryTrigger,
  loadCodexStateFromStorage,
  saveCodexStateToStorage,
  syncCodexWithRecords,
  unlockCodexByTrigger,
} from './game/encyclopedia';
import { GameEngine } from './game/engine';
import {
  createExpeditionRun,
  createStarterExpedition,
  CustomExpedition,
  deleteExpeditionFromStorage,
  loadSavedExpeditions,
  saveExpeditionToStorage,
} from './game/expedition';
import {
  HudCustomizationConfig,
  loadHudConfigFromStorage,
  saveHudConfigToStorage,
} from './game/hudTheme';
import { LEVELS, resolveLevelIndexFromParam } from './game/levels';
import {
  clampParAir,
  clampParTime,
  ExpeditionMedalRecord,
  loadExpeditionMedalRecords,
} from './game/medals';
import {
  loadParticleConfigFromStorage,
  ParticleEmitterConfig,
} from './game/particleConfig';
import { FxPreviewChannel } from './game/particles';
import {
  compileSandboxBlueprint,
  createBrineLockTemplate,
  deleteBlueprintFromStorage,
  loadSavedBlueprints,
  SandboxBlueprint,
  saveBlueprintToStorage,
} from './game/sandbox';
import { DEFAULT_PILOT_NAME } from './game/storage';
import { EmergencyPurgeMode, HudSnapshot, SonarFrequency, UpgradeTrackId } from './game/types';
import { DEFAULT_UPGRADES, STARTER_SALVAGE_CREDITS } from './game/upgrades';

function createInitialSnapshot(): HudSnapshot {
  const first = LEVELS[0];
  return {
    phase: 'title',
    isCustomLevel: false,
    expedition: null,
    levelIndex: 0,
    levelNumber: first.levelNumber,
    difficulty: first.difficulty,
    levelName: first.name,
    objectiveHint: first.objectiveHint,
    elapsed: 0,
    timeRemaining: first.timeLimit,
    parTime: null,
    hull: first.maxHull,
    maxHull: first.maxHull,
    shield: 0,
    maxShield: 0,
    shieldRechargeRatio: 0,
    air: first.maxAir,
    maxAir: first.maxAir,
    airConsumed: 0,
    parAir: null,
    stageMedal: 'none',
    metParTime: false,
    metParAir: false,
    strictAirCap: first.strictAirCap,
    airStallRatio: 0,
    score: 0,
    buoysCollected: 0,
    totalBuoys: first.buoys.length,
    cachesCollected: 0,
    totalCaches: first.secretCaches?.length ?? 0,
    beaconsCollected: 0,
    totalBeacons: first.encryptedBeacons?.length ?? 0,
    sonarCooldown: 0,
    sonarMaxCooldown: 2.8,
    sonarActive: false,
    sonarFrequency: 'wide',
    hasLowVisibility: (first.lowVisibilityZones?.length ?? 0) > 0,
    cargoCredits: 80,
    cargoCreditsJettisoned: 0,
    emergencyPurgeMode: 'cargo',
    emergencyPurgeCooldown: 0,
    emergencyPurgeMaxCooldown: 2.5,
    emergencyAscentActive: false,
    activeCapsuleIndex: 0,
    capsules: first.capsules.map((c) => ({
      id: c.id,
      label: c.label,
      slotNumber: c.slotNumber,
      role: c.role,
      density: c.initialDensity,
      minDensity: c.minDensity,
      maxDensity: c.maxDensity,
      netBuoyancyAccel: 0,
    })),
    switchesActivated: 0,
    totalSwitches: first.switches.length,
    activeTimers: [],
    outcome: 'ongoing',
    defeatReason: null,
    scoreBreakdown: null,
    isNewBestScore: false,
    isNewBestTime: false,
    pilotName: DEFAULT_PILOT_NAME,
    records: {},
    leaderboard: [],
    highestUnlockedLevel: LEVELS.length - 1,
    salvagedCredits: STARTER_SALVAGE_CREDITS,
    lastCreditsEarned: 0,
    lastCreditBreakdown: null,
    upgrades: { ...DEFAULT_UPGRADES },
    depthMeters: 0,
    pressureAtm: 1.0,
    pressureIntensity: 0,
    pressureZone: 'surface',
    depthProfile: null,
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(createInitialSnapshot);
  const [isMuted, setIsMuted] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboardFilter, setLeaderboardFilter] = useState<number | 'all'>('all');
  const [showSandbox, setShowSandbox] = useState(false);
  const [sandboxTab, setSandboxTab] = useState<'builder' | 'campaigns'>('builder');
  const [sandboxBlueprint, setSandboxBlueprint] = useState<SandboxBlueprint>(() => {
    const saved = loadSavedBlueprints();
    return saved[0] ?? createBrineLockTemplate();
  });
  const [savedBlueprints, setSavedBlueprints] = useState<SandboxBlueprint[]>(() =>
    loadSavedBlueprints()
  );
  const [savedExpeditions, setSavedExpeditions] = useState<CustomExpedition[]>(() =>
    loadSavedExpeditions()
  );
  const [activeExpedition, setActiveExpedition] = useState<CustomExpedition>(() => {
    const saved = loadSavedExpeditions();
    return saved[0] ?? createStarterExpedition();
  });
  const [expeditionMedals, setExpeditionMedals] = useState<
    Record<string, ExpeditionMedalRecord>
  >(() => loadExpeditionMedalRecords());
  const [showFxPanel, setShowFxPanel] = useState(false);
  const [showUpgradeBay, setShowUpgradeBay] = useState(false);
  const [showDailyDive, setShowDailyDive] = useState(false);
  const [showDailyStreak, setShowDailyStreak] = useState(false);
  const [showCodex, setShowCodex] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [codexState, setCodexState] = useState<CodexDiscoveryState>(() =>
    loadCodexStateFromStorage()
  );
  const [achievementsStore, setAchievementsStore] = useState<AchievementsStore>(() =>
    loadAchievementsFromStorage()
  );
  const [dailySeed, setDailySeed] = useState<string>(() => getDailyDiveSeedForDate());
  const [dailyAdvancedModifier, setDailyAdvancedModifier] = useState(false);
  const [activeDailyDiveMeta, setActiveDailyDiveMeta] = useState<DailyDiveMeta | null>(null);
  const [dailyLeaderboardStore, setDailyLeaderboardStore] = useState<
    Record<string, DailyLeaderboardEntry[]>
  >(() => loadDailyLeaderboardsFromStorage());
  const [dailyMissionsStore, setDailyMissionsStore] = useState(() =>
    loadDailyMissionsFromStorage()
  );
  const [dailyStreakStore, setDailyStreakStore] = useState(() =>
    saveDailyStreakToStorage(recordDailyLogin(loadDailyStreakFromStorage()).nextStore)
  );
  const [lastDailyRunResult, setLastDailyRunResult] = useState<DailyRunSummary | null>(null);
  const recordedDailyVictoryKeyRef = useRef<string | null>(null);
  const recordedDailyMissionVictoryKeyRef = useRef<string | null>(null);
  const [hudConfig, setHudConfig] = useState<HudCustomizationConfig>(() =>
    loadHudConfigFromStorage()
  );
  const [audioConfig, setAudioConfig] = useState<AudioMixerConfig>(() =>
    soundEngine.getMixerConfig()
  );
  const [particleConfig, setParticleConfig] = useState<ParticleEmitterConfig>(() =>
    loadParticleConfigFromStorage()
  );

  // Mount isolated 60fps Canvas2D simulation engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const params = new URLSearchParams(window.location.search);
    const levelIdx = resolveLevelIndexFromParam(params.get('level'));
    const autostart = params.get('autostart') === '1';
    const mode = params.get('mode');
    const sandboxMode = mode === 'sandbox' || mode === 'campaign';

    const engine = new GameEngine(
      canvas,
      (snapshot) => {
        setHud(snapshot);
        setIsMuted(soundEngine.isMuted());
      },
      levelIdx,
      (trigger: CodexDiscoveryTrigger, sourceLabel: string) => {
        setCodexState((prev) => {
          const { nextState, newlyUnlockedIds } = unlockCodexByTrigger(prev, trigger, sourceLabel);
          if (newlyUnlockedIds.length === 0) return prev;
          return saveCodexStateToStorage(nextState);
        });
      },
      (delta: Partial<AchievementTelemetryStats>) => {
        setAchievementsStore((prev) =>
          saveAchievementsToStorage(recordAchievementTelemetry(prev, delta))
        );
      }
    );
    engineRef.current = engine;
    engine.mount();

    if (sandboxMode) {
      setSandboxTab(mode === 'campaign' ? 'campaigns' : 'builder');
      setShowSandbox(true);
      engine.setSuspended(true);
    } else if (mode === 'daily') {
      const seedParam = params.get('seed');
      if (seedParam) setDailySeed(normalizeDiveSeed(seedParam));
      setShowDailyDive(true);
    } else if (mode === 'codex') {
      setShowCodex(true);
    } else if (mode === 'achievements') {
      setShowAchievements(true);
    } else if (autostart) {
      engine.startLevel(levelIdx, false);
    }

    return () => {
      engine.unmount();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setOverlayOpen(
      showLeaderboard ||
        showFxPanel ||
        showUpgradeBay ||
        showDailyDive ||
        showDailyStreak ||
        showCodex ||
        showAchievements
    );
    engineRef.current?.setFxDrawerOpen(showFxPanel);
  }, [
    showLeaderboard,
    showFxPanel,
    showUpgradeBay,
    showDailyDive,
    showDailyStreak,
    showCodex,
    showAchievements,
  ]);

  useEffect(() => {
    engineRef.current?.setSuspended(showSandbox);
    if (showSandbox) {
      setShowFxPanel(false);
      setShowUpgradeBay(false);
      setShowDailyDive(false);
      setShowDailyStreak(false);
      setShowCodex(false);
      setShowAchievements(false);
      setExpeditionMedals(loadExpeditionMedalRecords());
    }
  }, [showSandbox]);

  const achievementLiveContext = useMemo(
    () => ({
      records: hud.records,
      upgrades: hud.upgrades,
      codexDiscoveredCount: codexState.discoveredIds.length,
      dailyLeaderboardStore,
    }),
    [hud.records, hud.upgrades, codexState.discoveredIds.length, dailyLeaderboardStore]
  );

  const achievementsSummary = useMemo(
    () => evaluateAchievements(achievementsStore, achievementLiveContext),
    [achievementsStore, achievementLiveContext]
  );

  const dailyMissionsSummary = useMemo(
    () => evaluateDailyMissions(dailyMissionsStore),
    [dailyMissionsStore]
  );

  const dailyStreakSummary = useMemo(
    () => evaluateDailyStreak(dailyStreakStore),
    [dailyStreakStore]
  );

  useEffect(() => {
    setCodexState((prev) => {
      const synced = syncCodexWithRecords(prev, hud.records);
      if (synced.discoveredIds.length === prev.discoveredIds.length) return prev;
      return saveCodexStateToStorage(synced);
    });
  }, [hud.records]);

  useEffect(() => {
    if (hud.phase === 'victory' && hud.expedition) {
      setExpeditionMedals(loadExpeditionMedalRecords());
    }
  }, [hud.phase, hud.expedition]);

  // Automatically record Daily Deep Dive victories to the active seed's community leaderboard
  useEffect(() => {
    if (hud.phase !== 'victory' || !activeDailyDiveMeta) {
      if (hud.phase === 'playing') {
        recordedDailyVictoryKeyRef.current = null;
        setLastDailyRunResult(null);
      }
      return;
    }

    const victoryKey = `${activeDailyDiveMeta.seed}:${Math.round(hud.score)}:${hud.elapsed.toFixed(2)}`;
    if (recordedDailyVictoryKeyRef.current === victoryKey) return;
    recordedDailyVictoryKeyRef.current = victoryKey;

    setDailyLeaderboardStore((prev) => {
      const { nextStore, entry, isNewPersonalBest } = recordDailyDiveRun(prev, {
        seed: activeDailyDiveMeta.seed,
        playerName: hud.pilotName,
        score: Math.round(hud.score),
        clearTime: hud.elapsed,
        hullRemaining: hud.hull,
        maxHull: hud.maxHull,
        airConsumed: hud.airConsumed,
        medal: hud.stageMedal,
        source: 'player',
      });
      saveDailyLeaderboardsToStorage(nextStore);
      const ranked = getSeedLeaderboard(nextStore, activeDailyDiveMeta, 'score', true);
      const rank = getEntryRank(ranked, entry.id);
      setLastDailyRunResult({
        entryId: entry.id,
        rank,
        shareToken: encodeDailyRunToken(entry),
        isNewPersonalBest,
      });
      return nextStore;
    });
    setAchievementsStore((prev) =>
      saveAchievementsToStorage(recordAchievementTelemetry(prev, { dailyDiveClears: 1 }))
    );
  }, [
    hud.phase,
    hud.score,
    hud.elapsed,
    hud.hull,
    hud.maxHull,
    hud.airConsumed,
    hud.stageMedal,
    hud.pilotName,
    activeDailyDiveMeta,
  ]);

  // Record high-difficulty victories (Campaign Hard L4-L10 & Daily Deep Dive) into Daily Mission Log
  useEffect(() => {
    if (hud.phase !== 'victory') {
      if (hud.phase === 'playing') {
        recordedDailyMissionVictoryKeyRef.current = null;
      }
      return;
    }
    const isDailyDive = Boolean(activeDailyDiveMeta);
    if (hud.difficulty !== 'hard' || (hud.isCustomLevel && !isDailyDive)) {
      return;
    }

    const missionKey = `${hud.levelNumber}:${isDailyDive ? activeDailyDiveMeta?.seed : 'campaign'}:${Math.round(hud.score)}:${hud.elapsed.toFixed(2)}`;
    if (recordedDailyMissionVictoryKeyRef.current === missionKey) return;
    recordedDailyMissionVictoryKeyRef.current = missionKey;

    const missionResult = recordDailyMissionVictory(dailyMissionsStore, {
      difficulty: hud.difficulty,
      levelNumber: hud.levelNumber,
      isCustomLevel: hud.isCustomLevel,
      isDailyDive,
      dailySeed: activeDailyDiveMeta?.seed ?? null,
      elapsed: hud.elapsed,
      hull: hud.hull,
      maxHull: hud.maxHull,
      buoysCollected: hud.buoysCollected,
      totalBuoys: hud.totalBuoys,
      cargoCreditsJettisoned: hud.cargoCreditsJettisoned,
    });
    setDailyMissionsStore(saveDailyMissionsToStorage(missionResult.nextStore));

    if (missionResult.newlyCompletedIds.length > 0) {
      setDailyStreakStore((prev: any) =>
        saveDailyStreakToStorage(recordDailyStreakMissionClear(prev).nextStore)
      );
    }
  }, [
    hud.phase,
    hud.difficulty,
    hud.isCustomLevel,
    hud.levelNumber,
    hud.score,
    hud.elapsed,
    hud.hull,
    hud.maxHull,
    hud.buoysCollected,
    hud.totalBuoys,
    hud.cargoCreditsJettisoned,
    activeDailyDiveMeta,
    dailyMissionsStore,
  ]);

  const handleStartLevel = useCallback((levelIndex: number) => {
    setShowLeaderboard(false);
    setShowSandbox(false);
    setShowDailyDive(false);
    setShowDailyStreak(false);
    setShowCodex(false);
    setShowAchievements(false);
    setActiveDailyDiveMeta(null);
    setLastDailyRunResult(null);
    engineRef.current?.startLevel(levelIndex);
  }, []);

  const handleRestart = useCallback(() => {
    setShowLeaderboard(false);
    setShowDailyDive(false);
    setShowAchievements(false);
    setLastDailyRunResult(null);
    recordedDailyVictoryKeyRef.current = null;
    engineRef.current?.restartLevel();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleReturnTitle = useCallback(() => {
    setShowLeaderboard(false);
    setShowSandbox(false);
    setShowDailyDive(false);
    setShowDailyStreak(false);
    setShowCodex(false);
    setShowAchievements(false);
    setActiveDailyDiveMeta(null);
    setLastDailyRunResult(null);
    engineRef.current?.returnToTitle();
  }, []);

  const handleOpenDailyDive = useCallback(() => {
    setShowLeaderboard(false);
    setShowFxPanel(false);
    setShowUpgradeBay(false);
    setShowDailyStreak(false);
    setShowCodex(false);
    setShowAchievements(false);
    setShowSandbox(false);
    setShowDailyDive(true);
  }, []);

  const handleCloseDailyDive = useCallback(() => {
    setShowDailyDive(false);
  }, []);

  const handleOpenCodex = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setShowLeaderboard(false);
    setShowFxPanel(false);
    setShowUpgradeBay(false);
    setShowDailyDive(false);
    setShowDailyStreak(false);
    setShowAchievements(false);
    setShowSandbox(false);
    setShowCodex(true);
  }, []);

  const handleCloseCodex = useCallback(() => {
    soundEngine.playUiClick();
    setShowCodex(false);
  }, []);

  const handleOpenAchievements = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setShowLeaderboard(false);
    setShowFxPanel(false);
    setShowUpgradeBay(false);
    setShowDailyDive(false);
    setShowDailyStreak(false);
    setShowCodex(false);
    setShowSandbox(false);
    setShowAchievements(true);
  }, []);

  const handleCloseAchievements = useCallback(() => {
    soundEngine.playUiClick();
    setShowAchievements(false);
  }, []);

  const handleClaimAchievementReward = useCallback(
    (achievementId: string) => {
      soundEngine.unlock();
      const res = claimAchievementReward(achievementsStore, achievementId, achievementLiveContext);
      if (!res.claimed) return;
      setAchievementsStore(saveAchievementsToStorage(res.nextStore));
      if (res.creditsAwarded > 0) {
        engineRef.current?.awardSalvageCredits(res.creditsAwarded);
      }
    },
    [achievementsStore, achievementLiveContext]
  );

  const handleClaimAllAchievementRewards = useCallback(() => {
    soundEngine.unlock();
    const res = claimAllAchievementRewards(achievementsStore, achievementLiveContext);
    if (res.creditsAwarded <= 0) return;
    setAchievementsStore(saveAchievementsToStorage(res.nextStore));
    engineRef.current?.awardSalvageCredits(res.creditsAwarded);
  }, [achievementsStore, achievementLiveContext]);

  const handleClaimDailyMission = useCallback(
    (missionId: string) => {
      soundEngine.unlock();
      const res = claimDailyMissionReward(dailyMissionsStore, missionId);
      if (!res.claimed) return;
      setDailyMissionsStore(saveDailyMissionsToStorage(res.nextStore));
      if (res.creditsAwarded > 0) {
        engineRef.current?.awardSalvageCredits(res.creditsAwarded);
      }
    },
    [dailyMissionsStore]
  );

  const handleClaimAllDailyMissions = useCallback(() => {
    soundEngine.unlock();
    const res = claimAllDailyMissionRewards(dailyMissionsStore);
    if (res.creditsAwarded <= 0) return;
    setDailyMissionsStore(saveDailyMissionsToStorage(res.nextStore));
    engineRef.current?.awardSalvageCredits(res.creditsAwarded);
  }, [dailyMissionsStore]);

  const handleOpenDailyStreak = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setShowLeaderboard(false);
    setShowFxPanel(false);
    setShowUpgradeBay(false);
    setShowDailyDive(false);
    setShowCodex(false);
    setShowAchievements(false);
    setShowSandbox(false);
    setShowDailyStreak(true);
  }, []);

  const handleCloseDailyStreak = useCallback(() => {
    soundEngine.playUiClick();
    setShowDailyStreak(false);
  }, []);

  const handleClaimDailyLogin = useCallback(() => {
    soundEngine.unlock();
    const res = claimDailyLoginBonus(dailyStreakStore);
    if (!res.claimed) return;
    setDailyStreakStore(saveDailyStreakToStorage(res.nextStore));
    if (res.creditsAwarded > 0) {
      engineRef.current?.awardSalvageCredits(res.creditsAwarded);
    }
  }, [dailyStreakStore]);

  const handleClaimStreakMilestone = useCallback(
    (milestoneId: string) => {
      soundEngine.unlock();
      const res = claimDailyStreakMilestone(dailyStreakStore, milestoneId);
      if (!res.claimed) return;
      setDailyStreakStore(saveDailyStreakToStorage(res.nextStore));
      if (res.creditsAwarded > 0) {
        engineRef.current?.awardSalvageCredits(res.creditsAwarded);
      }
    },
    [dailyStreakStore]
  );

  const handleClaimAllStreakRewards = useCallback(() => {
    soundEngine.unlock();
    const res = claimAllDailyStreakRewards(dailyStreakStore);
    if (res.creditsAwarded <= 0) return;
    setDailyStreakStore(saveDailyStreakToStorage(res.nextStore));
    engineRef.current?.awardSalvageCredits(res.creditsAwarded);
  }, [dailyStreakStore]);

  const handleEquipBadgeSkin = useCallback((skinId: string) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setDailyStreakStore((prev: any) => {
      const res = equipPilotBadgeSkin(prev, skinId);
      if (!res.equipped) return prev;
      return saveDailyStreakToStorage(res.nextStore);
    });
  }, []);

  const handleEquipPilotBadge = useCallback(
    (badgeId: string) => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      setAchievementsStore((prev) => {
        const res = equipPilotBadge(prev, badgeId, achievementLiveContext);
        if (!res.equipped) return prev;
        return saveAchievementsToStorage(res.nextStore);
      });
    },
    [achievementLiveContext]
  );

  const handleChangeCodexVariant = useCallback((entryId: string, nextVariant: number) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setCodexState((prev) =>
      saveCodexStateToStorage({
        ...prev,
        variantIndices: {
          ...prev.variantIndices,
          [entryId]: Math.max(0, Math.floor(nextVariant)),
        },
      })
    );
  }, []);

  const handleLaunchDailyDive = useCallback((dive: GeneratedDailyDive) => {
    setDailySeed(dive.meta.seed);
    setActiveDailyDiveMeta(dive.meta);
    setLastDailyRunResult(null);
    recordedDailyVictoryKeyRef.current = null;
    setShowDailyDive(false);
    setShowLeaderboard(false);
    setShowSandbox(false);
    engineRef.current?.startCustomLevel(dive.level, true);
  }, []);

  const handleImportCommunityRun = useCallback(
    (entry: Omit<DailyLeaderboardEntry, 'id' | 'recordedAt'>) => {
      setDailyLeaderboardStore((prev) => {
        const { nextStore } = recordDailyDiveRun(prev, entry);
        saveDailyLeaderboardsToStorage(nextStore);
        return nextStore;
      });
    },
    []
  );

  const handleNextLevel = useCallback(() => {
    setShowLeaderboard(false);
    setActiveDailyDiveMeta(null);
    const nextIdx = Math.min(LEVELS.length - 1, hud.levelIndex + 1);
    engineRef.current?.startLevel(nextIdx);
  }, [hud.levelIndex]);

  const handleNextExpeditionStage = useCallback(() => {
    setShowLeaderboard(false);
    engineRef.current?.advanceCustomExpedition();
  }, []);

  const handleRestartExpedition = useCallback(() => {
    setShowLeaderboard(false);
    engineRef.current?.restartCustomExpedition();
  }, []);

  const handleToggleMute = useCallback(() => {
    const muted = soundEngine.toggleMute();
    setIsMuted(muted);
  }, []);

  const handleOpenFxPanel = useCallback(() => {
    setShowLeaderboard(false);
    setShowUpgradeBay(false);
    setShowDailyStreak(false);
    setShowCodex(false);
    setShowAchievements(false);
    setShowFxPanel(true);
  }, []);

  const handleCloseFxPanel = useCallback(() => {
    setShowFxPanel(false);
  }, []);

  const handleChangeHudConfig = useCallback((next: HudCustomizationConfig) => {
    const saved = saveHudConfigToStorage(next);
    setHudConfig(saved);
    engineRef.current?.setPressureFxIntensity(saved.pressureFxIntensity);
    soundEngine.unlock();
    soundEngine.playUiClick();
  }, []);

  const handleChangeAudioConfig = useCallback((next: AudioMixerConfig) => {
    soundEngine.unlock();
    const saved = soundEngine.setMixerConfig(next);
    setAudioConfig(saved);
  }, []);

  const handleAuditionAudio = useCallback(() => {
    soundEngine.unlock();
    soundEngine.auditionAmbientMix();
  }, []);

  const handleOpenUpgradeBay = useCallback(() => {
    setShowLeaderboard(false);
    setShowFxPanel(false);
    setShowDailyStreak(false);
    setShowCodex(false);
    setShowAchievements(false);
    setShowUpgradeBay(true);
  }, []);

  const handleCloseUpgradeBay = useCallback(() => {
    setShowUpgradeBay(false);
  }, []);

  const handlePurchaseUpgrade = useCallback((trackId: UpgradeTrackId) => {
    engineRef.current?.purchaseUpgradeTrack(trackId);
  }, []);

  const handleRefundUpgrades = useCallback(() => {
    engineRef.current?.refundAllUpgradeTracks();
  }, []);

  const handleChangeParticleConfig = useCallback(
    (next: ParticleEmitterConfig, previewChannel?: FxPreviewChannel) => {
      const saved = engineRef.current?.setParticleConfig(next) ?? next;
      setParticleConfig(saved);
      if (previewChannel) {
        engineRef.current?.triggerFxPreview(previewChannel);
      }
    },
    []
  );

  const handlePreviewFx = useCallback((channel: FxPreviewChannel) => {
    engineRef.current?.triggerFxPreview(channel);
  }, []);

  const handleSelectSlot = useCallback((slot: 1 | 2) => {
    engineRef.current?.selectCapsuleSlot(slot);
  }, []);

  const handleTriggerSonar = useCallback(() => {
    engineRef.current?.triggerSonar();
  }, []);

  const handleSetSonarFrequency = useCallback((freq: SonarFrequency) => {
    engineRef.current?.setSonarFrequency(freq);
  }, []);

  const handleTriggerEmergencyPurge = useCallback(() => {
    engineRef.current?.triggerEmergencyPurge();
  }, []);

  const handleSetEmergencyPurgeMode = useCallback((mode: EmergencyPurgeMode) => {
    engineRef.current?.setEmergencyPurgeMode(mode);
  }, []);

  const handleTouchControl = useCallback(
    (
      control: 'inflate' | 'flood' | 'trimLeft' | 'trimRight' | 'neutralize',
      active: boolean
    ) => {
      engineRef.current?.setTouchControl(control, active);
    },
    []
  );

  const handleOpenLeaderboard = useCallback((filter: number | 'all' = 'all') => {
    setShowCodex(false);
    setShowAchievements(false);
    setLeaderboardFilter(filter);
    setShowLeaderboard(true);
  }, []);

  const handleCloseLeaderboard = useCallback(() => {
    setShowLeaderboard(false);
  }, []);

  const handleSetPilotName = useCallback((name: string) => {
    engineRef.current?.setPilotName(name);
  }, []);

  const handleResetRecords = useCallback(() => {
    engineRef.current?.resetRecords();
  }, []);

  const handleOpenSandbox = useCallback(() => {
    setShowLeaderboard(false);
    setShowCodex(false);
    setShowAchievements(false);
    setSandboxTab('builder');
    setShowSandbox(true);
  }, []);

  const handleSaveBlueprint = useCallback((bp: SandboxBlueprint) => {
    const next = saveBlueprintToStorage(bp);
    setSavedBlueprints(next);
  }, []);

  const handleLoadBlueprint = useCallback((bp: SandboxBlueprint) => {
    setSandboxBlueprint(bp);
  }, []);

  const handleDeleteBlueprint = useCallback((id: string) => {
    const next = deleteBlueprintFromStorage(id);
    setSavedBlueprints(next);
  }, []);

  const handleTestSandboxLevel = useCallback((bp: SandboxBlueprint) => {
    const compiled = compileSandboxBlueprint(bp);
    setActiveDailyDiveMeta(null);
    setShowDailyDive(false);
    setShowSandbox(false);
    engineRef.current?.startCustomLevel(compiled, true);
  }, []);

  const handleSaveExpedition = useCallback((exp: CustomExpedition) => {
    const next = saveExpeditionToStorage(exp);
    setSavedExpeditions(next);
  }, []);

  const handleSelectExpedition = useCallback((exp: CustomExpedition) => {
    setActiveExpedition(exp);
  }, []);

  const handleDeleteExpedition = useCallback(
    (id: string) => {
      const next = deleteExpeditionFromStorage(id);
      setSavedExpeditions(next);
      if (activeExpedition.id === id) {
        setActiveExpedition(next[0] ?? createStarterExpedition());
      }
    },
    [activeExpedition.id]
  );

  const handlePlayExpedition = useCallback(
    (exp: CustomExpedition, library: SandboxBlueprint[]) => {
      const run = createExpeditionRun(exp, library);
      if (!run) return;
      setActiveDailyDiveMeta(null);
      setShowDailyDive(false);
      setShowLeaderboard(false);
      setShowSandbox(false);
      engineRef.current?.startCustomExpedition(run, true);
    },
    []
  );

  const handleApplyRunAsPar = useCallback(
    (parTime: number, parAir: number) => {
      setSandboxBlueprint((prev) => {
        const updated: SandboxBlueprint = {
          ...prev,
          parTime: clampParTime(parTime, prev.timeLimit),
          parAir: clampParAir(parAir, prev.maxAir),
        };
        if (savedBlueprints.some((bp) => bp.id === updated.id)) {
          setSavedBlueprints(saveBlueprintToStorage(updated));
        }
        return updated;
      });
    },
    [savedBlueprints]
  );

  const handleReturnToEditor = useCallback(() => {
    setSandboxTab(hud.expedition ? 'campaigns' : 'builder');
    setShowSandbox(true);
  }, [hud.expedition]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#06111A]">
      {/* Isolated Canvas Container — React HUD updates never tear down or re-render the canvas loop */}
      <div className="fixed inset-0 w-full h-full">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          className="block w-full h-full"
        />
      </div>

      {!showSandbox && hud.phase === 'title' && (
        <TitleOverlay
          highestUnlockedLevel={hud.highestUnlockedLevel}
          records={hud.records}
          leaderboardCount={hud.leaderboard.length}
          salvagedCredits={hud.salvagedCredits}
          pilotName={hud.pilotName}
          equippedBadge={achievementsSummary.equippedBadge}
          achievementsUnlockedCount={achievementsSummary.unlockedCount}
          achievementsTotalCount={achievementsSummary.totalCount}
          achievementsUnclaimedCount={achievementsSummary.unclaimedCount}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onOpenFxPanel={handleOpenFxPanel}
          onOpenUpgradeBay={handleOpenUpgradeBay}
          onOpenAchievements={handleOpenAchievements}
          onOpenLeaderboard={handleOpenLeaderboard}
          onOpenCodex={handleOpenCodex}
          codexDiscoveredCount={codexState.discoveredIds.length}
          codexTotalCount={CODEX_ENTRIES.length}
          onOpenSandbox={handleOpenSandbox}
          onOpenDailyDive={handleOpenDailyDive}
          dailySeed={dailySeed}
          dailyMissionsSummary={dailyMissionsSummary}
          dailyStreakSummary={dailyStreakSummary}
          onClaimDailyMission={handleClaimDailyMission}
          onClaimAllDailyMissions={handleClaimAllDailyMissions}
          onOpenDailyStreak={handleOpenDailyStreak}
          onClaimDailyLogin={handleClaimDailyLogin}
          onClaimStreakMilestone={handleClaimStreakMilestone}
          onStartLevel={handleStartLevel}
        />
      )}

      {!showSandbox && hud.phase !== 'title' && (
        <HudOverlay
          hud={hud}
          hudConfig={hudConfig}
          dailyDiveMeta={activeDailyDiveMeta}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onOpenFxPanel={handleOpenFxPanel}
          onTogglePause={handleTogglePause}
          onRestart={handleRestart}
          onReturnEditor={
            hud.isCustomLevel && !activeDailyDiveMeta ? handleReturnToEditor : undefined
          }
          onOpenDailyHub={activeDailyDiveMeta ? handleOpenDailyDive : undefined}
          onSelectSlot={handleSelectSlot}
          onTriggerSonar={handleTriggerSonar}
          onSetSonarFrequency={handleSetSonarFrequency}
          onTriggerEmergencyPurge={handleTriggerEmergencyPurge}
          onSetEmergencyPurgeMode={handleSetEmergencyPurgeMode}
          onTouchControl={handleTouchControl}
        />
      )}

      {!showSandbox && (
        <StatusModal
          hud={hud}
          dailyDiveMeta={activeDailyDiveMeta}
          dailyRunResult={lastDailyRunResult}
          onResume={handleTogglePause}
          onRestart={handleRestart}
          onNextLevel={handleNextLevel}
          onNextExpeditionStage={handleNextExpeditionStage}
          onRestartExpedition={handleRestartExpedition}
          onApplyRunAsPar={
            hud.isCustomLevel && !hud.expedition && !activeDailyDiveMeta
              ? handleApplyRunAsPar
              : undefined
          }
          onReturnTitle={handleReturnTitle}
          onReturnEditor={
            hud.isCustomLevel && !activeDailyDiveMeta ? handleReturnToEditor : undefined
          }
          onOpenDailyHub={activeDailyDiveMeta ? handleOpenDailyDive : undefined}
          onOpenLeaderboard={handleOpenLeaderboard}
          onOpenUpgradeBay={handleOpenUpgradeBay}
          onOpenSettings={handleOpenFxPanel}
        />
      )}

      {showSandbox && (
        <SandboxEditor
          activeTab={sandboxTab}
          onChangeTab={setSandboxTab}
          blueprint={sandboxBlueprint}
          savedBlueprints={savedBlueprints}
          onChangeBlueprint={setSandboxBlueprint}
          onSaveBlueprint={handleSaveBlueprint}
          onLoadBlueprint={handleLoadBlueprint}
          onDeleteBlueprint={handleDeleteBlueprint}
          onTestLevel={handleTestSandboxLevel}
          expedition={activeExpedition}
          savedExpeditions={savedExpeditions}
          expeditionMedals={expeditionMedals}
          onChangeExpedition={setActiveExpedition}
          onSaveExpedition={handleSaveExpedition}
          onSelectExpedition={handleSelectExpedition}
          onDeleteExpedition={handleDeleteExpedition}
          onPlayExpedition={handlePlayExpedition}
          onExitToTitle={handleReturnTitle}
        />
      )}

      <ParticleFxPanel
        isOpen={showFxPanel && !showSandbox}
        initialTab="hud"
        hudConfig={hudConfig}
        onChangeHudConfig={handleChangeHudConfig}
        audioConfig={audioConfig}
        onChangeAudioConfig={handleChangeAudioConfig}
        onAuditionAudio={handleAuditionAudio}
        isMuted={isMuted}
        config={particleConfig}
        onChange={handleChangeParticleConfig}
        onPreview={handlePreviewFx}
        onClose={handleCloseFxPanel}
      />

      <LeaderboardModal
        isOpen={showLeaderboard}
        initialFilter={leaderboardFilter}
        pilotName={hud.pilotName}
        records={hud.records}
        leaderboard={hud.leaderboard}
        onClose={handleCloseLeaderboard}
        onSetPilotName={handleSetPilotName}
        onResetRecords={handleResetRecords}
        onLaunchLevel={handleStartLevel}
      />

      <DailyDiveModal
        isOpen={showDailyDive && !showSandbox}
        activeSeed={dailySeed}
        advancedModifier={dailyAdvancedModifier}
        pilotName={hud.pilotName}
        leaderboardStore={dailyLeaderboardStore}
        lastRecordedEntryId={lastDailyRunResult?.entryId ?? null}
        onSelectSeed={setDailySeed}
        onToggleAdvancedModifier={setDailyAdvancedModifier}
        onLaunchDive={handleLaunchDailyDive}
        onImportCommunityRun={handleImportCommunityRun}
        onSetPilotName={handleSetPilotName}
        onClose={handleCloseDailyDive}
      />

      <MarineEncyclopediaModal
        isOpen={showCodex && !showSandbox}
        codexState={codexState}
        onChangeVariant={handleChangeCodexVariant}
        onClose={handleCloseCodex}
      />

      <AchievementsModal
        isOpen={showAchievements && !showSandbox}
        pilotName={hud.pilotName}
        salvagedCredits={hud.salvagedCredits}
        summary={achievementsSummary}
        equippedSkin={dailyStreakSummary.equippedSkin}
        onClaimReward={handleClaimAchievementReward}
        onClaimAllRewards={handleClaimAllAchievementRewards}
        onEquipBadge={handleEquipPilotBadge}
        onClose={handleCloseAchievements}
      />

      <DailyStreakModal
        isOpen={showDailyStreak && !showSandbox}
        salvagedCredits={hud.salvagedCredits}
        equippedBadge={achievementsSummary.equippedBadge}
        streakSummary={dailyStreakSummary}
        onClaimDailyLogin={handleClaimDailyLogin}
        onClaimMilestone={handleClaimStreakMilestone}
        onClaimAllStreakRewards={handleClaimAllStreakRewards}
        onEquipSkin={handleEquipBadgeSkin}
        onClose={handleCloseDailyStreak}
      />

      {showUpgradeBay && !showSandbox && (
        <UpgradeBayModal
          credits={hud.salvagedCredits}
          upgrades={hud.upgrades}
          contextLabel={hud.phase === 'title' ? 'Ready to Deploy' : 'Back to Stage Summary'}
          onPurchase={handlePurchaseUpgrade}
          onRefundAll={handleRefundUpgrades}
          onClose={handleCloseUpgradeBay}
        />
      )}
    </main>
  );
}

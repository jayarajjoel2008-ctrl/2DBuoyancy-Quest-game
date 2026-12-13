import {
  LevelDifficulty,
  SalvageCreditBreakdown,
  UpgradeState,
  UpgradeTrackId,
} from './types';

export const MAX_UPGRADE_TIER = 3;
export const STARTER_SALVAGE_CREDITS = 250;

export const DEFAULT_UPGRADES: UpgradeState = {
  hullPlating: 0,
  pressureShield: 0,
  airCapacity: 0,
};

export interface UpgradeTierDefinition {
  tier: 1 | 2 | 3;
  name: string;
  cost: number;
  summary: string;
  effectLabel: string;
}

export interface UpgradeTrackDefinition {
  id: UpgradeTrackId;
  title: string;
  shortTitle: string;
  tagline: string;
  accent: 'amber' | 'cyan' | 'emerald';
  tiers: readonly [UpgradeTierDefinition, UpgradeTierDefinition, UpgradeTierDefinition];
}

export const UPGRADE_TRACKS: readonly UpgradeTrackDefinition[] = [
  {
    id: 'hullPlating',
    title: 'Reinforced Hull Plating',
    shortTitle: 'Hull Plating',
    tagline: 'Riveted bulkhead shells increase permanent hull integrity on every dive.',
    accent: 'amber',
    tiers: [
      {
        tier: 1,
        name: 'Riveted Bulkhead',
        cost: 180,
        summary: 'Adds a bolted brass collar for +1 extra Hull Integrity pip.',
        effectLabel: '+1 Max Hull',
      },
      {
        tier: 2,
        name: 'Titanium Ribbing',
        cost: 340,
        summary: 'Internal pressure ribs withstand heavy mine and spike impacts.',
        effectLabel: '+2 Max Hull',
      },
      {
        tier: 3,
        name: 'Abyssal Aegis Hull',
        cost: 540,
        summary: 'Deep-trench forged plating for maximum durability in Hard stages.',
        effectLabel: '+3 Max Hull',
      },
    ],
  },
  {
    id: 'pressureShield',
    title: 'Pressure-Shield Matrix',
    shortTitle: 'Pressure Shield',
    tagline: 'Active hydrostatic energy field absorbs mine, vent, and spike hits before hull.',
    accent: 'cyan',
    tiers: [
      {
        tier: 1,
        name: 'Hydro-Field Mk I',
        cost: 220,
        summary: 'Deploys 1 hydrostatic shield charge that deflects a hazard impact.',
        effectLabel: '1 Shield Charge',
      },
      {
        tier: 2,
        name: 'Auto-Regen Matrix',
        cost: 400,
        summary: 'Rebuilds your depleted pressure shield after 14s without taking hits.',
        effectLabel: '1 Shield · 14s Regen',
      },
      {
        tier: 3,
        name: 'Dual Bathysphere Field',
        cost: 640,
        summary: 'Twin layered pressure shields with rapid 11s automatic regeneration.',
        effectLabel: '2 Shields · 11s Regen',
      },
    ],
  },
  {
    id: 'airCapacity',
    title: 'High-Pressure Air Tanks',
    shortTitle: 'Air Capacity',
    tagline: 'Expanded compressed-air tanks extend ballast endurance on strict-air stages.',
    accent: 'emerald',
    tiers: [
      {
        tier: 1,
        name: 'Aux O2 Cylinder',
        cost: 160,
        summary: 'Side-mounted reserve cylinder expands maximum compressed air.',
        effectLabel: '+18 Max Air',
      },
      {
        tier: 2,
        name: 'Twin Manifold Tanks',
        cost: 320,
        summary: 'Pressurized dual-manifold tanks for sustained fine buoyancy control.',
        effectLabel: '+38 Max Air',
      },
      {
        tier: 3,
        name: 'High-Bar Reserve Array',
        cost: 520,
        summary: 'Abyssal high-bar reserve cylinders engineered for Level 10 endurance.',
        effectLabel: '+62 Max Air',
      },
    ],
  },
] as const;

export interface UpgradeModifiers {
  bonusHull: number;
  bonusAir: number;
  maxShield: number;
  shieldRechargeSeconds: number;
}

function clampTier(val: unknown): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : 0;
  return Math.max(0, Math.min(MAX_UPGRADE_TIER, n));
}

export function sanitizeUpgrades(raw: unknown): UpgradeState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_UPGRADES };
  }
  const obj = raw as Partial<Record<UpgradeTrackId, unknown>>;
  return {
    hullPlating: clampTier(obj.hullPlating),
    pressureShield: clampTier(obj.pressureShield),
    airCapacity: clampTier(obj.airCapacity),
  };
}

export function sanitizeCredits(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return STARTER_SALVAGE_CREDITS;
  }
  return Math.max(0, Math.floor(raw));
}

export function getUpgradeTrack(trackId: UpgradeTrackId): UpgradeTrackDefinition {
  const found = UPGRADE_TRACKS.find((t) => t.id === trackId);
  return found ?? UPGRADE_TRACKS[0];
}

export function getUpgradeModifiers(upgrades?: Partial<UpgradeState> | null): UpgradeModifiers {
  const safe = sanitizeUpgrades(upgrades);
  const bonusHull = safe.hullPlating;
  const bonusAir =
    safe.airCapacity === 0
      ? 0
      : safe.airCapacity === 1
        ? 18
        : safe.airCapacity === 2
          ? 38
          : 62;
  const maxShield =
    safe.pressureShield === 0 ? 0 : safe.pressureShield >= 3 ? 2 : 1;
  const shieldRechargeSeconds =
    safe.pressureShield <= 1 ? 0 : safe.pressureShield === 2 ? 14 : 11;

  return {
    bonusHull,
    bonusAir,
    maxShield,
    shieldRechargeSeconds,
  };
}

export function getNextTierInfo(
  upgrades: UpgradeState,
  trackId: UpgradeTrackId
): UpgradeTierDefinition | null {
  const safe = sanitizeUpgrades(upgrades);
  const currentTier = safe[trackId];
  if (currentTier >= MAX_UPGRADE_TIER) return null;
  const track = getUpgradeTrack(trackId);
  return track.tiers[currentTier] ?? null;
}

export function getCurrentTierLabel(
  upgrades: UpgradeState,
  trackId: UpgradeTrackId
): string {
  const safe = sanitizeUpgrades(upgrades);
  const tier = safe[trackId];
  if (tier <= 0) {
    if (trackId === 'hullPlating') return 'Standard Hull (+0)';
    if (trackId === 'pressureShield') return 'No Shield Installed';
    return 'Standard Reserve (+0 Air)';
  }
  const track = getUpgradeTrack(trackId);
  return track.tiers[tier - 1]?.effectLabel ?? 'Standard';
}

export function getTotalInvestedCredits(upgrades: UpgradeState): number {
  const safe = sanitizeUpgrades(upgrades);
  let total = 0;
  for (const track of UPGRADE_TRACKS) {
    const tier = safe[track.id];
    for (let i = 0; i < tier; i++) {
      total += track.tiers[i].cost;
    }
  }
  return total;
}

export interface PurchaseUpgradeResult {
  ok: boolean;
  reason?: 'maxed' | 'insufficient_credits';
  credits: number;
  upgrades: UpgradeState;
  spent: number;
  newTier: number;
}

export function purchaseUpgrade(
  credits: number,
  upgrades: UpgradeState,
  trackId: UpgradeTrackId
): PurchaseUpgradeResult {
  const safeCredits = Math.max(0, Math.floor(credits));
  const safeUpgrades = sanitizeUpgrades(upgrades);
  const next = getNextTierInfo(safeUpgrades, trackId);

  if (!next) {
    return {
      ok: false,
      reason: 'maxed',
      credits: safeCredits,
      upgrades: safeUpgrades,
      spent: 0,
      newTier: safeUpgrades[trackId],
    };
  }

  if (safeCredits < next.cost) {
    return {
      ok: false,
      reason: 'insufficient_credits',
      credits: safeCredits,
      upgrades: safeUpgrades,
      spent: 0,
      newTier: safeUpgrades[trackId],
    };
  }

  const nextUpgrades: UpgradeState = {
    ...safeUpgrades,
    [trackId]: next.tier,
  };

  return {
    ok: true,
    credits: safeCredits - next.cost,
    upgrades: nextUpgrades,
    spent: next.cost,
    newTier: next.tier,
  };
}

export interface RefundUpgradesResult {
  credits: number;
  upgrades: UpgradeState;
  refunded: number;
}

export function refundAllUpgrades(
  credits: number,
  upgrades: UpgradeState
): RefundUpgradesResult {
  const safeCredits = Math.max(0, Math.floor(credits));
  const safeUpgrades = sanitizeUpgrades(upgrades);
  const refunded = getTotalInvestedCredits(safeUpgrades);
  return {
    credits: safeCredits + refunded,
    upgrades: { ...DEFAULT_UPGRADES },
    refunded,
  };
}

export interface SalvagePayoutInput {
  outcome: 'victory' | 'defeat';
  levelNumber: number;
  difficulty: LevelDifficulty;
  buoysCollected: number;
  cachesCollected: number;
  hullRemaining: number;
  isCustomLevel?: boolean;
  cargoJettisoned?: number;
  beaconCredits?: number;
}

export function calculateSalvageCredits(
  input: SalvagePayoutInput
): SalvageCreditBreakdown {
  const safeBuoys = Math.max(0, Math.floor(input.buoysCollected));
  const safeCaches = Math.max(0, Math.floor(input.cachesCollected));
  const safeHull = Math.max(0, Math.floor(input.hullRemaining));
  const safeLvl = Math.max(1, Math.floor(input.levelNumber));
  const rawPenalty = Math.max(0, Math.floor(input.cargoJettisoned ?? 0));
  const safeBeaconCredits = Math.max(0, Math.floor(input.beaconCredits ?? 0));

  if (input.outcome === 'victory') {
    const basePayout = input.isCustomLevel
      ? 140
      : input.difficulty === 'hard'
        ? 180 + safeLvl * 35
        : 120 + safeLvl * 30;
    const buoyPayout = safeBuoys * 40;
    const cachePayout = safeCaches * 85;
    const beaconPayout = safeBeaconCredits;
    const hullPayout = safeHull * 25;
    const gross = basePayout + buoyPayout + cachePayout + beaconPayout + hullPayout;
    const cargoJettisonPenalty = Math.min(gross, rawPenalty);
    return {
      basePayout,
      buoyPayout,
      cachePayout,
      beaconPayout,
      hullPayout,
      cargoJettisonPenalty,
      total: Math.max(0, gross - cargoJettisonPenalty),
    };
  }

  // Partial salvage recovery on defeat so players always make progress from buoys, caches & beacons
  const basePayout = 0;
  const buoyPayout = safeBuoys * 25;
  const cachePayout = safeCaches * 50;
  const beaconPayout = Math.round(safeBeaconCredits * 0.6);
  const hullPayout = 0;
  const gross = buoyPayout + cachePayout + beaconPayout;
  const cargoJettisonPenalty = Math.min(gross, rawPenalty);
  return {
    basePayout,
    buoyPayout,
    cachePayout,
    beaconPayout,
    hullPayout,
    cargoJettisonPenalty,
    total: Math.max(0, gross - cargoJettisonPenalty),
  };
}

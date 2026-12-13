import { MedalTier } from './medals';
import type { HullStressShockwave, PressureZoneId } from './pressureFx';
import type { HolographicEcho, RadarRippleRing } from './radarRipples';

export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'defeat';

export type DefeatReason = 'hull' | 'time' | 'air';

export type CapsuleRole = 'core' | 'anchor';

export type UpgradeTrackId = 'hullPlating' | 'pressureShield' | 'airCapacity';

export interface UpgradeState {
  hullPlating: number;
  pressureShield: number;
  airCapacity: number;
}

export type EmergencyPurgeMode = 'cargo' | 'air';

export type SonarFrequency = 'wide' | 'low' | 'high';

export type BeaconFrequency = 'low' | 'high';

export interface SalvageCreditBreakdown {
  basePayout: number;
  buoyPayout: number;
  cachePayout: number;
  beaconPayout: number;
  hullPayout: number;
  cargoJettisonPenalty: number;
  total: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CapsuleConfig {
  id: string;
  label: string;
  slotNumber: 1 | 2;
  role: CapsuleRole;
  x: number;
  y: number;
  radius: number;
  initialDensity: number;
  minDensity: number;
  maxDensity: number;
}

export type BuoyancyState = 'floating' | 'neutral' | 'sinking';

export interface CapsuleState extends CapsuleConfig {
  vx: number;
  vy: number;
  density: number;
  buoyancyState: BuoyancyState;
  targetNeutral: boolean;
  submergedFraction: number;
  netBuoyancyAccel: number;
  inWater: boolean;
  wasCrossingSurface: boolean;
  scaleX: number;
  scaleY: number;
  hitFlashTimer: number;
  invulnTimer: number;
  ventDir: -1 | 0 | 1; // -1 inflating (rising), +1 flooding (sinking), 0 idle
  tiltAngle: number;
  dockedProgress: number;
}

export interface CurrentZone extends Rect {
  id: string;
  vx: number;
  vy: number;
  label?: string;
  hidden?: boolean;
  moveAmpX?: number;
  moveAmpY?: number;
  moveSpeed?: number;
  movePhase?: number;
  reversePeriod?: number;
  reversePhase?: number;
}

export interface ActiveCurrentState extends Rect {
  id: string;
  vx: number;
  vy: number;
  label?: string;
  hidden: boolean;
  revealTimer: number;
  isMoving: boolean;
  isReversing: boolean;
  reversingSoon: boolean;
}

export type SwitchKind = 'weight_plate' | 'buoyancy_valve';

export interface SwitchConfig extends Rect {
  id: string;
  kind: SwitchKind;
  targetGateId: string;
  requiredDensity: number; // >= for weight_plate, <= for buoyancy_valve
  latching: boolean;
  timerDuration?: number; // If > 0, switch stays active for this many seconds after activation
  label: string;
  conduitPoints: Array<{ x: number; y: number }>;
}

export interface SwitchState extends SwitchConfig {
  activated: boolean;
  depressProgress: number; // 0..1 visual animation
  timeRemaining: number; // > 0 while timed switch is counting down
  lastTickSecond: number;
}

export interface GateConfig {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  openOffsetX: number;
  openOffsetY: number;
  label: string;
}

export interface GateState extends GateConfig {
  openProgress: number; // 0 closed .. 1 open
  isOpen: boolean;
}

export interface MineConfig {
  id: string;
  anchorX: number;
  anchorY: number;
  baseX: number;
  baseY: number;
  radius: number;
  patrolAmpX: number;
  patrolAmpY: number;
  patrolSpeed: number;
  patrolPhase: number;
  hidden?: boolean;
}

export interface MineState extends MineConfig {
  x: number;
  y: number;
  warningPulse: number; // 0..1 proximity telegraph
  cooldownTimer: number;
  revealTimer: number;
}

export interface ThermalVentConfig {
  id: string;
  x: number;
  y: number; // base on floor
  width: number;
  jetHeight: number;
  dormantDuration: number;
  telegraphDuration: number;
  activeDuration: number;
  initialOffset: number;
  hidden?: boolean;
}

export type VentPhase = 'dormant' | 'telegraph' | 'active';

export interface ThermalVentState extends ThermalVentConfig {
  cycleTime: number;
  phase: VentPhase;
  phaseProgress: number;
  revealTimer: number;
}

export interface BuoyConfig {
  id: string;
  x: number;
  y: number;
  radius: number;
  points: number;
}

export interface BuoyState extends BuoyConfig {
  collected: boolean;
  bobPhase: number;
}

export interface LowVisibilityZoneConfig extends Rect {
  id: string;
  opacity?: number; // 0.55..0.92 shroud darkness
  label?: string;
}

export interface SecretCacheConfig {
  id: string;
  x: number;
  y: number;
  radius: number;
  points: number;
  airBonus?: number;
  label?: string;
}

export interface SecretCacheState extends SecretCacheConfig {
  revealed: boolean;
  revealTimer: number;
  collected: boolean;
  bobPhase: number;
}

export interface EncryptedBeaconConfig {
  id: string;
  x: number;
  y: number;
  radius: number;
  frequency: BeaconFrequency;
  points: number;
  creditBonus: number;
  airBonus?: number;
  label?: string;
}

export interface EncryptedBeaconState extends EncryptedBeaconConfig {
  decrypted: boolean;
  revealTimer: number;
  hintTimer: number;
  collected: boolean;
  bobPhase: number;
}

export interface SonarPulseState {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  prevRadius: number;
  maxRadius: number;
  speed: number;
  alpha: number;
  hitsCount: number;
  frequency: SonarFrequency;
  angle: number;
  halfArc: number; // Math.PI for omni, ~0.48-0.56 rad for directional sweeping beam
  sweepPhase: number; // 0..1 progress across beam sweep
}

export interface WaterZoneConfig extends Rect {
  id: string;
  density: number; // e.g., 0.75 aerated, 1.0 fresh, 1.35 dense brine
  label?: string;
}

export type SpikeOrientation = 'up' | 'down' | 'left' | 'right';

export interface SpikeHazardConfig extends Rect {
  id: string;
  orientation: SpikeOrientation;
  hidden?: boolean;
}

export interface GuideSign {
  x: number;
  y: number;
  title: string;
  detail: string;
}

export type LevelDifficulty = 'moderate' | 'hard';

export interface LevelConfig {
  index: number;
  levelNumber: number;
  difficulty: LevelDifficulty;
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  objectiveHint: string;
  unlockedByDefault?: boolean;
  isCustom?: boolean;
  waterSurfaceY: number;
  waterDensity: number;
  waterZones?: WaterZoneConfig[];
  timeLimit: number;
  parTime?: number;
  maxHull: number;
  maxAir: number;
  parAir?: number;
  strictAirCap: boolean;
  airCostAdjustPerSec: number;
  airCostTrimPerSec: number;
  airCostNeutralPerSec: number;
  airRegenSurfacePerSec: number;
  walls: Rect[];
  currents: CurrentZone[];
  switches: SwitchConfig[];
  gates: GateConfig[];
  mines: MineConfig[];
  vents: ThermalVentConfig[];
  spikes?: SpikeHazardConfig[];
  buoys: BuoyConfig[];
  lowVisibilityZones?: LowVisibilityZoneConfig[];
  secretCaches?: SecretCacheConfig[];
  encryptedBeacons?: EncryptedBeaconConfig[];
  dock: Rect;
  capsules: CapsuleConfig[];
  guides: GuideSign[];
}

export interface InputState {
  inflate: boolean; // W / ArrowUp (lighter / rise)
  flood: boolean; // S / ArrowDown (heavier / sink)
  trimLeft: boolean; // A / ArrowLeft
  trimRight: boolean; // D / ArrowRight
  neutralize: boolean; // Space
  switchPodPressed: boolean; // Tab edge trigger
  selectSlot: 0 | 1 | 2; // 1 or 2 edge trigger
  sonarPressed?: boolean; // Q / E edge trigger
  sonarFrequency?: SonarFrequency; // Active tuned sonar band
  sonarAimAngle?: number; // Directional beam bearing in radians
  emergencyPurgeMode?: EmergencyPurgeMode | null; // X edge trigger with selected cost mode
}

export interface SimEvent {
  type:
    | 'splash'
    | 'buoyancy_state_change'
    | 'wall_bump'
    | 'mine_hit'
    | 'vent_hit'
    | 'spike_hit'
    | 'shield_hit'
    | 'shield_recharge'
    | 'emergency_purge'
    | 'buoy_collect'
    | 'cache_collect'
    | 'beacon_collect'
    | 'sonar_ping'
    | 'sonar_reveal'
    | 'beacon_decrypt'
    | 'beacon_hint'
    | 'switch_on'
    | 'switch_off'
    | 'gate_open'
    | 'gate_close'
    | 'timer_tick'
    | 'air_empty'
    | 'victory'
    | 'defeat'
    | 'pod_switch';
  x: number;
  y: number;
  intensity?: number;
  buoyancyState?: BuoyancyState;
  revealKind?: 'hazard' | 'cache' | 'current' | 'beacon';
  sonarFrequency?: SonarFrequency;
  beaconFrequency?: BeaconFrequency;
  purgeMode?: EmergencyPurgeMode;
  purgeAmount?: number;
}

export interface ScoreBreakdown {
  baseClear: number;
  timeBonus: number;
  hullBonus: number;
  airBonus: number;
  buoyBonus: number;
  cacheBonus: number;
  total: number;
}

export interface WorldState {
  levelIndex: number;
  level: LevelConfig;
  elapsed: number;
  timeRemaining: number;
  hull: number;
  maxHull: number;
  shield: number;
  maxShield: number;
  shieldRechargeTimer: number;
  shieldRechargeInterval: number;
  upgrades: UpgradeState;
  air: number;
  maxAir: number;
  airConsumed: number;
  strictAirCap: boolean;
  airDepletedStallTimer: number;
  score: number;
  buoysCollected: number;
  totalBuoys: number;
  cachesCollected: number;
  totalCaches: number;
  beaconsCollected: number;
  totalBeacons: number;
  beaconCreditsCollected: number;
  activeCapsuleIndex: number;
  capsules: CapsuleState[];
  switches: SwitchState[];
  gates: GateState[];
  mines: MineState[];
  vents: ThermalVentState[];
  buoys: BuoyState[];
  secretCaches: SecretCacheState[];
  encryptedBeacons: EncryptedBeaconState[];
  sonar: SonarPulseState;
  radarRipples: RadarRippleRing[];
  holographicEchoes: HolographicEcho[];
  sonarEchoHitIds: string[];
  sonarFrequency: SonarFrequency;
  sonarAimAngle: number;
  sonarCooldown: number;
  sonarMaxCooldown: number;
  cargoCredits: number;
  cargoCreditsJettisoned: number;
  emergencyPurgeCount: number;
  emergencyPurgeCooldown: number;
  emergencyPurgeMaxCooldown: number;
  emergencyAscentTimer: number;
  currentRevealTimers: Record<string, number>;
  spikeRevealTimers: Record<string, number>;
  outcome: 'ongoing' | 'victory' | 'defeat';
  defeatReason: DefeatReason | null;
  scoreBreakdown: ScoreBreakdown | null;
  hitstopTimer: number;
  shakeTrauma: number;
  damageVignette: number;
  hullShockwaves: HullStressShockwave[];
  impactChromaticPulse: number;
  events: SimEvent[];
}

export interface ActiveTimerHud {
  id: string;
  label: string;
  timeRemaining: number;
  duration: number;
}

export interface LevelRecord {
  bestScore: number;
  bestTime: number | null;
  clears: number;
}

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  levelNumber: number;
  levelName: string;
  difficulty: LevelDifficulty;
  score: number;
  clearTime: number;
  hullRemaining: number;
  airRemaining: number;
  timestamp: number;
}

export interface SavedProgress {
  pilotName: string;
  highestUnlockedLevel: number;
  records: Record<number, LevelRecord>; // keyed by levelNumber (1..10)
  leaderboard: LeaderboardEntry[];
  salvagedCredits: number;
  upgrades: UpgradeState;
}

export interface ExpeditionStageResultSummary {
  stageIndex: number;
  stageName: string;
  score: number;
  clearTime: number;
  airConsumed: number;
  parTime: number;
  parAir: number;
  medal: MedalTier;
  metParTime: boolean;
  metParAir: boolean;
  hullRemaining: number;
  airRemaining: number;
}

export interface ExpeditionHudSummary {
  expeditionId: string;
  expeditionName: string;
  currentStageNumber: number;
  totalStages: number;
  cumulativeScore: number;
  cumulativeTime: number;
  cumulativeAirConsumed: number;
  totalParTime: number;
  totalParAir: number;
  overallMedal: MedalTier;
  metTotalParTime: boolean;
  metTotalParAir: boolean;
  isNewBestMedal: boolean;
  hasNextStage: boolean;
  nextStageName: string | null;
  stageResults: ExpeditionStageResultSummary[];
}

export interface HudSnapshot {
  phase: GamePhase;
  isCustomLevel: boolean;
  expedition: ExpeditionHudSummary | null;
  levelIndex: number;
  levelNumber: number;
  difficulty: LevelDifficulty;
  levelName: string;
  objectiveHint: string;
  elapsed: number;
  timeRemaining: number;
  parTime: number | null;
  hull: number;
  maxHull: number;
  shield: number;
  maxShield: number;
  shieldRechargeRatio: number;
  air: number;
  maxAir: number;
  airConsumed: number;
  parAir: number | null;
  stageMedal: MedalTier;
  metParTime: boolean;
  metParAir: boolean;
  strictAirCap: boolean;
  airStallRatio: number;
  score: number;
  buoysCollected: number;
  totalBuoys: number;
  cachesCollected: number;
  totalCaches: number;
  beaconsCollected: number;
  totalBeacons: number;
  sonarCooldown: number;
  sonarMaxCooldown: number;
  sonarActive: boolean;
  sonarFrequency: SonarFrequency;
  hasLowVisibility: boolean;
  cargoCredits: number;
  cargoCreditsJettisoned: number;
  emergencyPurgeMode: EmergencyPurgeMode;
  emergencyPurgeCooldown: number;
  emergencyPurgeMaxCooldown: number;
  emergencyAscentActive: boolean;
  activeCapsuleIndex: number;
  capsules: Array<{
    id: string;
    label: string;
    slotNumber: 1 | 2;
    role: CapsuleRole;
    density: number;
    minDensity: number;
    maxDensity: number;
    netBuoyancyAccel: number;
  }>;
  switchesActivated: number;
  totalSwitches: number;
  activeTimers: ActiveTimerHud[];
  outcome: 'ongoing' | 'victory' | 'defeat';
  defeatReason: DefeatReason | null;
  scoreBreakdown: ScoreBreakdown | null;
  isNewBestScore: boolean;
  isNewBestTime: boolean;
  pilotName: string;
  records: Record<number, LevelRecord>;
  leaderboard: LeaderboardEntry[];
  highestUnlockedLevel: number;
  salvagedCredits: number;
  lastCreditsEarned: number;
  lastCreditBreakdown: SalvageCreditBreakdown | null;
  upgrades: UpgradeState;
  depthMeters: number;
  pressureAtm: number;
  pressureIntensity: number;
  pressureZone: PressureZoneId;
}

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

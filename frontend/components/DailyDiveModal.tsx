import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  createRandomDiveSeed,
  GeneratedDailyDive,
  generateDailyDeepDive,
  getDailyDiveSeedForDate,
  getRecentDailySeeds,
  normalizeDiveSeed,
} from '../game/dailyDive';
import {
  DailyLeaderboardEntry,
  DailyLeaderboardSort,
  decodeDailyRunToken,
  encodeDailyRunToken,
  getSeedLeaderboard,
} from '../game/dailyLeaderboard';
import { formatClearTime } from '../game/storage';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../game/types';
import { MedalEmblem } from './MedalEmblem';

interface DailyDiveModalProps {
  isOpen: boolean;
  activeSeed: string;
  advancedModifier?: boolean;
  pilotName: string;
  leaderboardStore: Record<string, DailyLeaderboardEntry[]>;
  lastRecordedEntryId?: string | null;
  onSelectSeed: (seed: string) => void;
  onToggleAdvancedModifier?: (next: boolean) => void;
  onLaunchDive: (dive: GeneratedDailyDive) => void;
  onImportCommunityRun: (entry: Omit<DailyLeaderboardEntry, 'id' | 'recordedAt'>) => void;
  onSetPilotName: (name: string) => void;
  onClose: () => void;
}

export function DailyDiveModal({
  isOpen,
  activeSeed,
  advancedModifier,
  pilotName,
  leaderboardStore,
  lastRecordedEntryId,
  onSelectSeed,
  onToggleAdvancedModifier,
  onLaunchDive,
  onImportCommunityRun,
  onSetPilotName,
  onClose,
}: DailyDiveModalProps) {
  const [seedDraft, setSeedDraft] = useState(activeSeed);
  const [localAdvancedModifier, setLocalAdvancedModifier] = useState(false);
  const isAdvancedModifier =
    typeof advancedModifier === 'boolean' ? advancedModifier : localAdvancedModifier;
  const [sortBy, setSortBy] = useState<DailyLeaderboardSort>('score');
  const [showBenchmarks, setShowBenchmarks] = useState(true);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState('');
  const [tokenFeedback, setTokenFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [callsignDraft, setCallsignDraft] = useState(pilotName);

  const handleToggleAdvanced = () => {
    const next = !isAdvancedModifier;
    setLocalAdvancedModifier(next);
    onToggleAdvancedModifier?.(next);
  };

  useEffect(() => {
    setSeedDraft(activeSeed);
    setTokenFeedback(null);
  }, [activeSeed]);

  useEffect(() => {
    setCallsignDraft(pilotName);
  }, [pilotName]);

  const recentSeeds = useMemo(() => getRecentDailySeeds(5), []);
  const dive = useMemo(
    () => generateDailyDeepDive(activeSeed, new Date(), { advancedModifier: isAdvancedModifier }),
    [activeSeed, isAdvancedModifier]
  );
  const { meta, level } = dive;

  const rankedEntries = useMemo(
    () => getSeedLeaderboard(leaderboardStore, meta, sortBy, showBenchmarks),
    [leaderboardStore, meta, sortBy, showBenchmarks]
  );

  const playerBestEntry = useMemo(
    () => rankedEntries.find((e) => e.source === 'player') ?? null,
    [rankedEntries]
  );

  if (!isOpen) return null;

  const flashCopyNotice = (label: string) => {
    setCopiedLabel(label);
    window.setTimeout(() => {
      setCopiedLabel((prev) => (prev === label ? null : prev));
    }, 2200);
  };

  const copyText = (text: string, label: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    flashCopyNotice(label);
  };

  const handleLoadSeedSubmit = (e: FormEvent) => {
    e.preventDefault();
    const normalized = normalizeDiveSeed(seedDraft);
    setSeedDraft(normalized);
    onSelectSeed(normalized);
  };

  const handleRandomSeed = () => {
    const next = createRandomDiveSeed();
    setSeedDraft(next);
    onSelectSeed(next);
  };

  const handleImportSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = decodeDailyRunToken(tokenInput, meta.seed);
    if (!res.ok) {
      setTokenFeedback({ ok: false, text: res.error });
      return;
    }
    onImportCommunityRun(res.entry);
    setTokenInput('');
    setTokenFeedback({
      ok: true,
      text: `Added ${res.entry.playerName} (${res.entry.score} pts · ${formatClearTime(res.entry.clearTime)}) to ${meta.seed}.`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5"
      style={{ background: 'rgba(2, 9, 15, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Daily Deep Dives"
      data-testid="daily-dive-modal"
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-lg border border-[#38BDF8]/45 overflow-hidden"
        style={{
          background: 'rgba(6, 18, 29, 0.98)',
          boxShadow: '0 26px 72px rgba(1, 5, 11, 0.88)',
        }}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#1E3B4E] bg-[#081A29]">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#F2F8FB] tracking-tight">
                Daily Deep Dives
              </h2>
              <span
                className="font-mono-num text-xs font-bold px-2 py-0.5 rounded border"
                style={{
                  color: meta.mutator.accentHex,
                  borderColor: `${meta.mutator.accentHex}70`,
                  backgroundColor: `${meta.mutator.accentHex}16`,
                }}
                data-testid="daily-active-mutator"
              >
                {meta.mutator.name.toUpperCase()}
              </span>
              <span
                className="font-mono-num text-xs font-bold text-[#67E8F9]"
                data-testid="daily-active-seed-label"
              >
                SEED {meta.seed}
              </span>
              {isAdvancedModifier && (
                <span
                  data-testid="daily-surge-header-badge"
                  className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded border border-[#EF476F]/75 bg-[#EF476F]/18 text-[#FF9DB4]"
                >
                  ROGUE SURGE
                </span>
              )}
            </div>
            <p className="text-xs text-[#8DB3C8] mt-0.5">
              Procedural trench hazards generated identically for every diver sharing this seed.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="flex items-center gap-1.5 text-[11px] font-mono-num text-[#8DB3C8]">
              <span>CALLSIGN</span>
              <input
                type="text"
                maxLength={14}
                value={callsignDraft}
                onChange={(e) => setCallsignDraft(e.target.value)}
                onBlur={() => onSetPilotName(callsignDraft)}
                className="w-28 px-2 py-1 rounded bg-[#0C2233] border border-[#2C4E63] text-[#F2F8FB] font-mono-num text-xs focus:outline-none focus:border-[#67E8F9]"
              />
            </label>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Daily Deep Dives"
              className="flex items-center justify-center w-9 h-9 rounded-md border border-[#2B495C] bg-[#0C2130] text-[#B8D7E8] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M6 6l12 12M18 6l-12 12" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        {/* Two-Column Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT COLUMN: Seed Picker, Procedural Trench Minimap, Hazard Manifest & Launch */}
          <div className="lg:col-span-6 flex flex-col gap-3.5">
            {/* 5-Day Daily Archive Strip */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono-num text-[#80A6BC] mb-1.5">
                <span>DAILY ROTATION ARCHIVE</span>
                <span>{meta.isTodayDaily ? 'ACTIVE TODAY' : 'CUSTOM / ARCHIVE SEED'}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {recentSeeds.map((item, idx) => {
                  const selected = item.seed === meta.seed;
                  return (
                    <button
                      key={item.seed}
                      type="button"
                      data-testid={`daily-archive-btn-${idx}`}
                      onClick={() => onSelectSeed(item.seed)}
                      className={`px-2 py-1.5 rounded border text-center font-mono-num text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'bg-[#12384C] border-[#67E8F9] text-[#F2F8FB]'
                          : 'bg-[#091D2B] border-[#223E50] text-[#8FB3C7] hover:border-[#67E8F9]/60 hover:text-[#D8EFFA]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Seed Loader */}
            <form onSubmit={handleLoadSeedSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                data-testid="daily-seed-input"
                aria-label="Custom trench seed"
                value={seedDraft}
                onChange={(e) => setSeedDraft(e.target.value.toUpperCase())}
                maxLength={20}
                placeholder="DD-2026-12-10 or ABYSS-7419"
                className="flex-1 min-w-0 px-3 py-2 rounded-md bg-[#0A1E2D] border border-[#2B4E64] text-[#F2F8FB] font-mono-num text-xs font-bold tracking-wider focus:outline-none focus:border-[#67E8F9]"
              />
              <button
                type="submit"
                data-testid="daily-load-seed-btn"
                className="px-3 py-2 rounded-md bg-[#113146] border border-[#38BDF8]/65 text-[#B4EEFF] hover:bg-[#16425C] font-mono-num text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Load Seed
              </button>
              <button
                type="button"
                data-testid="daily-random-seed-btn"
                onClick={handleRandomSeed}
                className="px-2.5 py-2 rounded-md bg-[#0C2232] border border-[#2C4B5E] text-[#C8E1EE] hover:border-[#FFD166] hover:text-[#FFD166] font-mono-num text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Random
              </button>
              <button
                type="button"
                data-testid="daily-copy-seed-btn"
                onClick={() => copyText(meta.seed, 'seed')}
                className="px-2.5 py-2 rounded-md bg-[#0C2232] border border-[#2C4B5E] text-[#8CEBFF] hover:border-[#67E8F9] font-mono-num text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                {copiedLabel === 'seed' ? 'Copied' : 'Copy'}
              </button>
            </form>

            {/* Advanced Modifier Toggle: Rogue Currents & Doubled Pressure Spikes */}
            <div
              data-testid="daily-advanced-modifier-card"
              className={`rounded-md border px-3 py-2.5 transition-colors ${
                isAdvancedModifier
                  ? 'border-[#EF476F]/70 bg-[#211321]/90'
                  : 'border-[#25455A] bg-[#081926]/95'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display font-bold text-xs sm:text-sm text-[#F4F9FC]">
                      Advanced Modifier · Rogue Surge
                    </span>
                    <span
                      className={`font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        isAdvancedModifier
                          ? 'bg-[#EF476F]/25 text-[#FF9DB4] border border-[#EF476F]/55'
                          : 'bg-[#0E283B] text-[#8CB3C7] border border-[#24455B]'
                      }`}
                    >
                      {isAdvancedModifier ? 'ACTIVE' : 'STANDARD'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9BC0D4] mt-0.5 leading-snug">
                    Enables <span className="text-[#67E8F9] font-semibold">Rogue Currents</span> (+2 shear/vortex streams, 1.32× velocity) and{' '}
                    <span className="text-[#FF8AA5] font-semibold">Doubled Pressure Spikes</span> (2× spike banks, 1.16 brine density).
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isAdvancedModifier}
                  aria-label="Toggle advanced modifier for rogue currents and doubled pressure spikes"
                  data-testid="daily-advanced-modifier-toggle"
                  onClick={handleToggleAdvanced}
                  className={`relative shrink-0 inline-flex items-center h-7 w-14 rounded-full border transition-colors cursor-pointer px-1 ${
                    isAdvancedModifier
                      ? 'bg-[#EF476F] border-[#FF9DB4]'
                      : 'bg-[#0D2434] border-[#32576E]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-[#F4F9FC] shadow transition-transform ${
                      isAdvancedModifier ? 'translate-x-7' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Procedural Trench Sonar Schematic Preview */}
            <div className="rounded-md border border-[#25475C] bg-[#04111B] p-2.5">
              <div className="flex items-center justify-between text-[11px] font-mono-num mb-1.5">
                <span className="font-bold text-[#E6F4FA]">
                  {meta.title} · Sonar Recon Schematic
                </span>
                <span className="text-[#80A7BD]">
                  BEACON {meta.beaconFrequency === 'low' ? '0.6k LO' : '4.2k HI'}
                </span>
              </div>
              <svg
                viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
                className="w-full h-auto rounded border border-[#173447] bg-[#061826]"
                role="img"
                aria-label={`Procedural trench schematic for seed ${meta.seed}`}
                data-testid="daily-trench-preview"
              >
                {/* Water surface */}
                <rect x={0} y={level.waterSurfaceY} width={WORLD_WIDTH} height={WORLD_HEIGHT - level.waterSurfaceY} fill="#0A293E" />
                <line
                  x1={0}
                  y1={level.waterSurfaceY}
                  x2={WORLD_WIDTH}
                  y2={level.waterSurfaceY}
                  stroke="#67E8F9"
                  strokeWidth={5}
                  strokeOpacity={0.7}
                />

                {/* Abyssal Silt Zones */}
                {(level.lowVisibilityZones ?? []).map((z) => (
                  <rect
                    key={z.id}
                    x={z.x}
                    y={z.y}
                    width={z.w}
                    height={z.h}
                    fill="#030B13"
                    fillOpacity={0.74}
                    stroke="#67E8F9"
                    strokeOpacity={0.35}
                    strokeWidth={4}
                    strokeDasharray="16 12"
                  />
                ))}

                {/* Hydro-Currents (including Rogue Shear & Whirlpool Vortexes) */}
                {level.currents.map((cur) =>
                  cur.whirlpool ? (
                    <g key={cur.id}>
                      <circle
                        cx={cur.x + cur.w * 0.5}
                        cy={cur.y + cur.h * 0.5}
                        r={Math.min(cur.w, cur.h) * 0.45}
                        fill="#FF8C42"
                        fillOpacity={0.16}
                        stroke="#FF8C42"
                        strokeWidth={4}
                        strokeDasharray="14 8"
                      />
                      <circle
                        cx={cur.x + cur.w * 0.5}
                        cy={cur.y + cur.h * 0.5}
                        r={Math.min(cur.w, cur.h) * 0.22}
                        fill="none"
                        stroke="#67E8F9"
                        strokeWidth={3}
                      />
                    </g>
                  ) : (
                    <rect
                      key={cur.id}
                      x={cur.x}
                      y={cur.y}
                      width={cur.w}
                      height={cur.h}
                      fill={
                        cur.id.includes('rogue')
                          ? '#FF8C42'
                          : cur.hidden
                            ? '#2EE6A6'
                            : '#38BDF8'
                      }
                      fillOpacity={cur.id.includes('rogue') ? 0.24 : cur.hidden ? 0.14 : 0.18}
                      stroke={
                        cur.id.includes('rogue')
                          ? '#FF8C42'
                          : cur.hidden
                            ? '#2EE6A6'
                            : '#38BDF8'
                      }
                      strokeOpacity={cur.id.includes('rogue') ? 0.85 : 0.55}
                      strokeWidth={cur.id.includes('rogue') ? 4 : 3}
                      strokeDasharray="12 10"
                    />
                  )
                )}

                {/* Bulkhead Walls */}
                {level.walls.map((w, i) => (
                  <rect
                    key={i}
                    x={w.x}
                    y={w.y}
                    width={w.w}
                    height={w.h}
                    fill="#263B4C"
                    stroke="#6D8CA1"
                    strokeWidth={3}
                  />
                ))}

                {/* Lock Gates */}
                {level.gates.map((g) => (
                  <rect
                    key={g.id}
                    x={g.x}
                    y={g.y}
                    width={g.w}
                    height={g.h}
                    fill="#E5A135"
                    fillOpacity={0.75}
                    stroke="#FFE08A"
                    strokeWidth={4}
                  />
                ))}

                {/* Switches */}
                {level.switches.map((sw) => (
                  <rect
                    key={sw.id}
                    x={sw.x}
                    y={sw.y}
                    width={sw.w}
                    height={sw.h}
                    fill="#2EE6A6"
                    stroke="#B8FFE6"
                    strokeWidth={3}
                  />
                ))}

                {/* Spikes */}
                {(level.spikes ?? []).map((sp) => (
                  <rect
                    key={sp.id}
                    x={sp.x}
                    y={sp.y}
                    width={sp.w}
                    height={sp.h}
                    fill={isAdvancedModifier ? '#FF5C8A' : '#FBBF24'}
                    fillOpacity={0.92}
                    stroke={isAdvancedModifier ? '#FBBF24' : undefined}
                    strokeWidth={isAdvancedModifier ? 2.5 : undefined}
                  />
                ))}

                {/* Thermal Vents */}
                {level.vents.map((v) => (
                  <g key={v.id}>
                    <rect
                      x={v.x - v.width * 0.5}
                      y={v.y - v.jetHeight * 0.55}
                      width={v.width}
                      height={v.jetHeight * 0.55}
                      fill="#FF8C42"
                      fillOpacity={0.35}
                    />
                    <rect
                      x={v.x - v.width * 0.6}
                      y={v.y - 20}
                      width={v.width * 1.2}
                      height={20}
                      fill="#FF8C42"
                    />
                  </g>
                ))}

                {/* Mines */}
                {level.mines.map((m) => (
                  <circle
                    key={m.id}
                    cx={m.baseX}
                    cy={m.baseY}
                    r={m.radius}
                    fill="#FF5C8A"
                    fillOpacity={m.hidden ? 0.55 : 0.9}
                    stroke="#FFD0DE"
                    strokeWidth={4}
                  />
                ))}

                {/* Buoys */}
                {level.buoys.map((b) => (
                  <circle key={b.id} cx={b.x} cy={b.y} r={14} fill="#FFD166" />
                ))}

                {/* Secret Cache & Encrypted Beacon */}
                {(level.secretCaches ?? []).map((c) => (
                  <polygon
                    key={c.id}
                    points={`${c.x},${c.y - 16} ${c.x + 16},${c.y} ${c.x},${c.y + 16} ${c.x - 16},${c.y}`}
                    fill="#2EE6A6"
                  />
                ))}
                {(level.encryptedBeacons ?? []).map((b) => (
                  <polygon
                    key={b.id}
                    points={`${b.x},${b.y - 18} ${b.x + 18},${b.y} ${b.x},${b.y + 18} ${b.x - 18},${b.y}`}
                    fill={b.frequency === 'low' ? '#F59E0B' : '#C084FC'}
                    stroke="#FFFFFF"
                    strokeWidth={3}
                  />
                ))}

                {/* Extraction Dock */}
                <rect
                  x={level.dock.x}
                  y={level.dock.y}
                  width={level.dock.w}
                  height={level.dock.h}
                  fill="#2EE6A6"
                  fillOpacity={0.22}
                  stroke="#2EE6A6"
                  strokeWidth={5}
                />

                {/* Launch Pod */}
                {level.capsules[0] && (
                  <circle
                    cx={level.capsules[0].x}
                    cy={level.capsules[0].y}
                    r={24}
                    fill="#38BDF8"
                    stroke="#FFFFFF"
                    strokeWidth={6}
                  />
                )}
              </svg>
              <p className="text-[11px] text-[#8FB3C7] mt-1.5 leading-snug">
                {meta.mutator.description}
              </p>
            </div>

            {/* Hazard Manifest Telemetry Strip */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center font-mono-num">
              <div className="px-2 py-1.5 rounded bg-[#091D2B] border border-[#1E3B4F]">
                <div className="text-[10px] text-[#7BA2B8]">MINES</div>
                <div className="text-sm font-bold text-[#FF8AA5]">{meta.hazardSummary.mines}</div>
              </div>
              <div className="px-2 py-1.5 rounded bg-[#091D2B] border border-[#1E3B4F]">
                <div className="text-[10px] text-[#7BA2B8]">VENTS</div>
                <div className="text-sm font-bold text-[#FFA35C]">{meta.hazardSummary.vents}</div>
              </div>
              <div
                className={`px-2 py-1.5 rounded border ${
                  isAdvancedModifier
                    ? 'bg-[#211220] border-[#EF476F]/60'
                    : 'bg-[#091D2B] border-[#1E3B4F]'
                }`}
              >
                <div className="text-[10px] text-[#7BA2B8]">
                  SPIKES{isAdvancedModifier ? ' · 2×' : ''}
                </div>
                <div
                  data-testid="daily-manifest-spikes"
                  className="text-sm font-bold text-[#FBBF24]"
                >
                  {meta.hazardSummary.spikes}
                </div>
              </div>
              <div
                className={`px-2 py-1.5 rounded border ${
                  isAdvancedModifier
                    ? 'bg-[#112433] border-[#38BDF8]/65'
                    : 'bg-[#091D2B] border-[#1E3B4F]'
                }`}
              >
                <div className="text-[10px] text-[#7BA2B8]">
                  STREAMS{isAdvancedModifier ? ' +' : ''}
                </div>
                <div
                  data-testid="daily-manifest-currents"
                  className="text-sm font-bold text-[#67E8F9]"
                >
                  {meta.hazardSummary.currents}
                </div>
              </div>
              <div className="px-2 py-1.5 rounded bg-[#091D2B] border border-[#1E3B4F]">
                <div className="text-[10px] text-[#7BA2B8]">PAR TIME</div>
                <div className="text-sm font-bold text-[#2EE6A6]">{meta.parTime}s</div>
              </div>
              <div className="px-2 py-1.5 rounded bg-[#091D2B] border border-[#1E3B4F]">
                <div className="text-[10px] text-[#7BA2B8]">PAR AIR</div>
                <div className="text-sm font-bold text-[#FFD166]">{meta.parAir}</div>
              </div>
            </div>

            {/* Primary Launch CTA */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                data-testid="daily-dive-launch-btn"
                onClick={() => onLaunchDive(dive)}
                className={`flex-1 py-3 px-5 rounded-md font-display font-bold text-base active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap ${
                  isAdvancedModifier
                    ? 'bg-[#EF476F] text-[#F4F9FC] hover:bg-[#FF5C8A]'
                    : 'bg-[#E5A135] text-[#07131D] hover:bg-[#FFD166]'
                }`}
                style={{
                  boxShadow: isAdvancedModifier
                    ? '0 6px 22px rgba(239, 71, 111, 0.38)'
                    : '0 6px 20px rgba(229, 161, 53, 0.3)',
                }}
              >
                {isAdvancedModifier
                  ? `Launch Surge Dive (${meta.seed})`
                  : `Launch Daily Dive (${meta.seed})`}
              </button>
              {!meta.isTodayDaily && (
                <button
                  type="button"
                  onClick={() => onSelectSeed(getDailyDiveSeedForDate())}
                  className="py-3 px-3.5 rounded-md font-mono-num text-xs font-bold bg-[#0E2738] border border-[#345B73] text-[#B8D7E8] hover:border-[#67E8F9] hover:text-[#F2F8FB] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Today&apos;s Seed
                </button>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Seed-Based Community Leaderboard */}
          <div className="lg:col-span-6 flex flex-col rounded-md border border-[#1E3C50] bg-[#071825] overflow-hidden">
            {/* Leaderboard Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#1A3548] bg-[#0A2030]">
              <div>
                <h3 className="font-display font-bold text-sm text-[#F2F8FB]">
                  Seed Leaderboard · <span className="font-mono-num text-[#67E8F9]">{meta.seed}</span>
                </h3>
                <p className="text-[11px] text-[#7EA3B8]">
                  Local &amp; shared community runs ranked on this exact trench seed
                </p>
              </div>
              <div className="flex items-center gap-1.5 font-mono-num text-[11px]">
                <button
                  type="button"
                  onClick={() => setSortBy('score')}
                  className={`px-2 py-1 rounded border font-bold cursor-pointer ${
                    sortBy === 'score'
                      ? 'bg-[#14394E] border-[#67E8F9] text-[#F2F8FB]'
                      : 'bg-[#091B28] border-[#244154] text-[#8BB0C4]'
                  }`}
                >
                  Top Score
                </button>
                <button
                  type="button"
                  onClick={() => setSortBy('time')}
                  className={`px-2 py-1 rounded border font-bold cursor-pointer ${
                    sortBy === 'time'
                      ? 'bg-[#14394E] border-[#2EE6A6] text-[#F2F8FB]'
                      : 'bg-[#091B28] border-[#244154] text-[#8BB0C4]'
                  }`}
                >
                  Fastest
                </button>
                <button
                  type="button"
                  onClick={() => setShowBenchmarks((v) => !v)}
                  title="Toggle seeded benchmark targets"
                  className={`px-2 py-1 rounded border font-bold cursor-pointer ${
                    showBenchmarks
                      ? 'bg-[#0D2838] border-[#385E75] text-[#C8E4F2]'
                      : 'bg-[#091B28] border-[#244154] text-[#6E91A6]'
                  }`}
                >
                  Targets
                </button>
              </div>
            </div>

            {/* Leaderboard Rows */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#132B3C] max-h-[320px]" data-testid="daily-leaderboard-list">
              {rankedEntries.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#7FA4B8]">
                  No runs recorded on seed <span className="font-mono-num text-[#67E8F9]">{meta.seed}</span> yet. Launch a dive or import a community run code below.
                </div>
              ) : (
                rankedEntries.map((entry, idx) => {
                  const isHighlighted = entry.id === lastRecordedEntryId;
                  const isPlayer = entry.source === 'player';
                  const isCommunity = entry.source === 'community';
                  const rowTag = isPlayer ? 'YOU' : isCommunity ? 'SHARED' : 'TARGET';
                  const tagColor = isPlayer
                    ? 'text-[#2EE6A6]'
                    : isCommunity
                      ? 'text-[#67E8F9]'
                      : 'text-[#6D90A5]';

                  return (
                    <div
                      key={entry.id}
                      data-testid={`daily-lb-row-${idx}`}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2 text-xs font-mono-num ${
                        isHighlighted
                          ? 'bg-[#103647]'
                          : isPlayer
                            ? 'bg-[#0B2736]/80'
                            : isCommunity
                              ? 'bg-[#0B2335]/60'
                              : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 text-right font-bold shrink-0 ${
                            idx === 0
                              ? 'text-[#FFD166]'
                              : idx === 1
                                ? 'text-[#DCE7F2]'
                                : idx === 2
                                  ? 'text-[#E39D64]'
                                  : 'text-[#6D90A5]'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <MedalEmblem tier={entry.medal} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-[#EFF7FB] truncate max-w-[130px]">
                              {entry.playerName}
                            </span>
                            <span className={`text-[10px] font-bold ${tagColor}`}>{rowTag}</span>
                          </div>
                          <div className="text-[10px] text-[#7297AD]">
                            HULL {entry.hullRemaining}/{entry.maxHull} · AIR {entry.airConsumed}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="font-bold text-[#FFD166]">{entry.score}</div>
                          <div className="text-[10px] text-[#2EE6A6]">
                            {formatClearTime(entry.clearTime)}
                          </div>
                        </div>
                        {isPlayer && (
                          <button
                            type="button"
                            onClick={() => copyText(encodeDailyRunToken(entry), entry.id)}
                            title="Copy shareable community run code"
                            className="px-2 py-1 rounded border border-[#2EE6A6]/55 bg-[#0E3030] text-[#8BF7D0] hover:border-[#2EE6A6] text-[10px] font-bold cursor-pointer"
                          >
                            {copiedLabel === entry.id ? 'Copied' : 'Share'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Community Run Share & Import Footer */}
            <div className="p-3 border-t border-[#1A3548] bg-[#081A28] space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
                <span className="text-[#8DB3C8] font-bold">COMMUNITY RUN EXCHANGE</span>
                {playerBestEntry && (
                  <button
                    type="button"
                    data-testid="daily-copy-best-token-btn"
                    onClick={() => copyText(encodeDailyRunToken(playerBestEntry), 'best-token')}
                    className="text-[#2EE6A6] hover:text-[#8BF7D0] font-bold cursor-pointer"
                  >
                    {copiedLabel === 'best-token'
                      ? 'Run Code Copied!'
                      : 'Copy My Best Run Code'}
                  </button>
                )}
              </div>

              <form onSubmit={handleImportSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  data-testid="daily-import-token-input"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Paste friend's BQD1-... run code for this seed"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-[#0C2232] border border-[#29495E] text-[#EFF7FB] font-mono-num text-[11px] focus:outline-none focus:border-[#67E8F9]"
                />
                <button
                  type="submit"
                  data-testid="daily-import-token-btn"
                  className="px-3 py-1.5 rounded bg-[#103247] border border-[#67E8F9]/60 text-[#B8F2FF] hover:bg-[#164561] font-mono-num text-[11px] font-bold whitespace-nowrap cursor-pointer"
                >
                  Import Run
                </button>
              </form>

              {tokenFeedback && (
                <p
                  data-testid="daily-import-feedback"
                  className={`text-[11px] font-mono-num ${
                    tokenFeedback.ok ? 'text-[#2EE6A6]' : 'text-[#FF8AA5]'
                  }`}
                >
                  {tokenFeedback.text}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, ChevronLeft, Lock, RefreshCw, Search, X } from 'lucide-react';
import {
  CODEX_CATEGORY_LABELS,
  CODEX_ENTRIES,
  CodexCategory,
  CodexDiagramKind,
  CodexDiscoveryState,
  CodexEntry,
  filterCodexEntries,
  generateProceduralLore,
  getCodexStats,
} from '../game/encyclopedia';

interface MarineEncyclopediaModalProps {
  isOpen: boolean;
  codexState: CodexDiscoveryState;
  onChangeVariant: (entryId: string, nextVariant: number) => void;
  onClose: () => void;
}

function SpecimenBlueprintSvg({
  kind,
  category,
  locked,
}: {
  kind: CodexDiagramKind;
  category: CodexCategory;
  locked: boolean;
}) {
  const accent =
    category === 'fauna' ? '#2EE6A6' : category === 'vents' ? '#F59E0B' : '#67E8F9';
  const secondary =
    category === 'fauna' ? '#67E8F9' : category === 'vents' ? '#FB7185' : '#FFD166';

  return (
    <svg
      viewBox="0 0 480 280"
      className="h-full w-full"
      role="img"
      aria-label={locked ? 'Uncharted acoustic sonar signature' : `Technical specimen plate: ${kind}`}
    >
      <defs>
        <radialGradient id={`plate-glow-${kind}`} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor={accent} stopOpacity={locked ? '0.12' : '0.2'} />
          <stop offset="70%" stopColor="#071926" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#040E17" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="480" height="280" fill="#05111B" />
      <rect width="480" height="280" fill={`url(#plate-glow-${kind})`} />

      {/* Subtle calibrated oceanographic depth grid */}
      <g stroke="#29485C" strokeOpacity="0.32" strokeWidth="1">
        <line x1="0" y1="70" x2="480" y2="70" strokeDasharray="3 6" />
        <line x1="0" y1="140" x2="480" y2="140" strokeDasharray="3 6" />
        <line x1="0" y1="210" x2="480" y2="210" strokeDasharray="3 6" />
        <line x1="120" y1="0" x2="120" y2="280" strokeDasharray="3 6" />
        <line x1="240" y1="0" x2="240" y2="280" strokeDasharray="3 6" />
        <line x1="360" y1="0" x2="360" y2="280" strokeDasharray="3 6" />
      </g>

      {/* Concentric sonar range reticle */}
      <g fill="none" stroke={accent} strokeOpacity={locked ? '0.25' : '0.18'} strokeWidth="1">
        <circle cx="240" cy="140" r="46" />
        <circle cx="240" cy="140" r="88" strokeDasharray="5 5" />
        <circle cx="240" cy="140" r="126" strokeOpacity="0.1" />
      </g>

      {locked ? (
        <g transform="translate(240 140)">
          <polygon
            points="0,-54 47,-27 47,27 0,54 -47,27 -47,-27"
            fill="none"
            stroke={accent}
            strokeOpacity="0.55"
            strokeWidth="1.6"
            strokeDasharray="6 4"
          />
          <line x1="-68" y1="0" x2="-24" y2="0" stroke={accent} strokeOpacity="0.45" />
          <line x1="24" y1="0" x2="68" y2="0" stroke={accent} strokeOpacity="0.45" />
          <line x1="0" y1="-68" x2="0" y2="-24" stroke={accent} strokeOpacity="0.45" />
          <line x1="0" y1="24" x2="0" y2="68" stroke={accent} strokeOpacity="0.45" />
          <circle cx="0" cy="0" r="14" fill="#071926" stroke={secondary} strokeWidth="1.5" />
          <circle cx="0" cy="0" r="4" fill={secondary} />
        </g>
      ) : (
        <g transform="translate(240 140)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {kind === 'tubeworm' && (
            <>
              <path d="M-90,74 Q-40,52 0,60 T90,74" stroke="#64748B" strokeWidth="2" />
              {[-52, -26, 0, 28, 56].map((x, idx) => (
                <g key={x}>
                  <path
                    d={`M${x},64 Q${x + (idx % 2 === 0 ? -8 : 8)},10 ${x + (idx - 2) * 5},-44`}
                    stroke="#E2E8F0"
                    strokeWidth="6"
                    strokeOpacity="0.82"
                  />
                  <path
                    d={`M${x + (idx - 2) * 5},-44 C${x + (idx - 2) * 5 - 14},-66 ${x + (idx - 2) * 5 + 14},-66 ${x + (idx - 2) * 5},-44`}
                    fill="#FB7185"
                    fillOpacity="0.7"
                    stroke="#FDA4AF"
                    strokeWidth="1.8"
                  />
                </g>
              ))}
            </>
          )}

          {kind === 'nautilus' && (
            <>
              <path
                d="M-54,10 C-58,-48 16,-78 60,-34 C94,2 72,66 12,68 C-34,70 -56,36 -40,2 C-26,-26 16,-28 30,-2 C40,18 22,38 2,32 C-12,28 -14,10 -2,4"
                stroke={accent}
                strokeWidth="2.4"
                fill={accent}
                fillOpacity="0.08"
              />
              <path d="M12,68 L-4,-8 M44,44 L-2,-2 M64,-8 L10,-6 M40,-46 L8,-10 M-14,-56 L2,-12" stroke={secondary} strokeOpacity="0.6" strokeWidth="1.4" />
              <path d="M-48,20 C-74,26 -88,16 -96,28 M-46,34 C-72,44 -86,42 -94,54 M-40,46 C-62,62 -76,60 -82,70" stroke="#93C5FD" strokeWidth="1.8" />
              <circle cx="-30" cy="4" r="6" fill="#05111B" stroke="#FFD166" strokeWidth="1.8" />
            </>
          )}

          {kind === 'squid' && (
            <>
              <path
                d="M0,-82 C26,-62 34,-26 24,2 L-24,2 C-34,-26 -26,-62 0,-82 Z"
                fill={accent}
                fillOpacity="0.12"
                stroke={accent}
                strokeWidth="2.2"
              />
              <path d="M-24,-34 C-58,-48 -72,-28 -44,-14 M24,-34 C58,-48 72,-28 44,-14" stroke={secondary} strokeWidth="2" />
              <path
                d="M-24,2 C-66,24 -76,58 -58,76 C-34,62 -20,46 0,66 C20,46 34,62 58,76 C76,58 66,24 24,2"
                fill={accent}
                fillOpacity="0.08"
                stroke={accent}
                strokeWidth="2"
              />
              {[-36, -18, 0, 18, 36].map((px) => (
                <circle key={px} cx={px} cy={38 + Math.abs(px) * 0.25} r="2.6" fill="#FFD166" />
              ))}
              <circle cx="-11" cy="-6" r="4.5" fill={secondary} />
              <circle cx="11" cy="-6" r="4.5" fill={secondary} />
            </>
          )}

          {kind === 'fumarole' && (
            <>
              <path d="M-96,76 L-52,18 L-28,28 L-8,-36 L14,-36 L34,26 L56,14 L96,76 Z" fill="#F59E0B" fillOpacity="0.12" stroke="#F59E0B" strokeWidth="2.2" />
              <path d="M-12,-42 C-28,-66 8,-78 -6,-98 M8,-42 C24,-62 -8,-78 10,-98" stroke="#FDE68A" strokeWidth="2.2" />
              {[-18, 4, 22, -6, 12].map((bx, i) => (
                <circle key={i} cx={bx} cy={-56 - i * 9} r={3 + (i % 2)} stroke="#67E8F9" strokeWidth="1.4" />
              ))}
            </>
          )}

          {kind === 'pillow_vent' && (
            <>
              <ellipse cx="-52" cy="48" rx="46" ry="26" fill="#334155" fillOpacity="0.35" stroke="#94A3B8" strokeWidth="2" />
              <ellipse cx="48" cy="48" rx="48" ry="26" fill="#334155" fillOpacity="0.35" stroke="#94A3B8" strokeWidth="2" />
              <ellipse cx="0" cy="36" rx="42" ry="24" fill="#1E293B" fillOpacity="0.5" stroke={accent} strokeWidth="2" />
              <path d="M-4,12 L2,-14 L-8,-36 L6,-62 L-2,-88" stroke="#FB7185" strokeWidth="2.6" />
              <path d="M12,18 L24,-10 L14,-44 M-14,18 L-26,-16 L-18,-48" stroke="#F59E0B" strokeOpacity="0.7" strokeWidth="1.6" />
            </>
          )}

          {kind === 'methane_seep' && (
            <>
              <path d="M-104,72 Q-52,32 0,46 T104,72" fill="#38BDF8" fillOpacity="0.12" stroke="#67E8F9" strokeWidth="2" />
              <polygon points="-44,54 -22,22 6,34 26,18 52,52" fill="#FDE68A" fillOpacity="0.14" stroke="#FDE68A" strokeWidth="1.8" />
              {[-28, -10, 4, 18, 32, -16, 12].map((mx, i) => (
                <circle
                  key={i}
                  cx={mx}
                  cy={8 - i * 14}
                  r={3 + (i % 3)}
                  fill="#A5F3FC"
                  fillOpacity="0.3"
                  stroke="#67E8F9"
                  strokeWidth="1.5"
                />
              ))}
            </>
          )}

          {kind === 'acoustic_relay' && (
            <>
              <polygon points="0,-64 56,-32 56,32 0,64 -56,32 -56,-32" fill="#67E8F9" fillOpacity="0.1" stroke="#67E8F9" strokeWidth="2.2" />
              <polygon points="0,-38 34,-19 34,19 0,38 -34,19 -34,-19" stroke="#C084FC" strokeWidth="1.8" />
              <circle cx="0" cy="0" r="12" fill="#67E8F9" fillOpacity="0.3" stroke="#E0F2FE" strokeWidth="2" />
              <path d="M-86,-22 Q-70,0 -86,22 M86,-22 Q70,0 86,22" stroke="#FFD166" strokeWidth="2" />
              <path d="M-104,-34 Q-82,0 -104,34 M104,-34 Q82,0 104,34" stroke="#C084FC" strokeOpacity="0.6" strokeWidth="1.5" />
            </>
          )}

          {kind === 'sextant' && (
            <>
              <path d="M0,-66 L-64,46 A78,78 0 0,0 64,46 Z" fill="#FFD166" fillOpacity="0.1" stroke="#FFD166" strokeWidth="2.2" />
              <path d="M-54,32 A66,66 0 0,0 54,32" stroke="#67E8F9" strokeWidth="1.6" strokeDasharray="3 4" />
              <line x1="0" y1="-66" x2="18" y2="58" stroke="#F8FAFC" strokeWidth="2.2" />
              <circle cx="0" cy="-66" r="8" fill="#05111B" stroke="#FFD166" strokeWidth="2" />
              <rect x="-32" y="-12" width="22" height="12" rx="2" stroke="#67E8F9" strokeWidth="1.6" />
            </>
          )}

          {kind === 'blackbox' && (
            <>
              <rect x="-74" y="-42" width="148" height="84" rx="10" fill="#67E8F9" fillOpacity="0.08" stroke="#67E8F9" strokeWidth="2.2" />
              <rect x="-56" y="-26" width="66" height="52" rx="4" stroke="#FFD166" strokeWidth="1.6" />
              <polyline points="-48,6 -36,-10 -24,12 -12,-6 0,2" stroke="#2EE6A6" strokeWidth="2" />
              <circle cx="42" cy="-12" r="14" stroke="#94A3B8" strokeWidth="1.8" />
              <circle cx="42" cy="-12" r="4" fill="#FFD166" />
              <line x1="26" y1="18" x2="58" y2="18" stroke="#67E8F9" strokeWidth="2" />
              <line x1="26" y1="26" x2="48" y2="26" stroke="#67E8F9" strokeOpacity="0.6" strokeWidth="1.6" />
            </>
          )}

          {/* Fallback silhouettes for image-backed entries if an image ever fails to load */}
          {(kind === 'angler' ||
            kind === 'medusa' ||
            kind === 'black_smoker' ||
            kind === 'brine_chimney' ||
            kind === 'bathysphere' ||
            kind === 'cipher_beacon') && (
            <>
              <circle cx="0" cy="0" r="54" fill={accent} fillOpacity="0.1" stroke={accent} strokeWidth="2.2" />
              <circle cx="0" cy="0" r="30" stroke={secondary} strokeWidth="1.6" strokeDasharray="6 4" />
              <circle cx="0" cy="0" r="8" fill={secondary} />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

export const MarineEncyclopediaModal: React.FC<MarineEncyclopediaModalProps> = ({
  isOpen,
  codexState,
  onChangeVariant,
  onClose,
}) => {
  const [activeCategory, setActiveCategory] = useState<CodexCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyDiscovered, setOnlyDiscovered] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(CODEX_ENTRIES[0].id);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const discoveredSet = useMemo(
    () => new Set(codexState.discoveredIds),
    [codexState.discoveredIds]
  );

  const stats = useMemo(
    () => getCodexStats(CODEX_ENTRIES, codexState.discoveredIds),
    [codexState.discoveredIds]
  );

  const visibleEntries = useMemo(
    () =>
      filterCodexEntries(
        CODEX_ENTRIES,
        codexState.discoveredIds,
        activeCategory,
        searchQuery,
        onlyDiscovered
      ),
    [codexState.discoveredIds, activeCategory, searchQuery, onlyDiscovered]
  );

  const activeEntry: CodexEntry | null = useMemo(() => {
    const found = visibleEntries.find((e) => e.id === selectedId);
    return found ?? visibleEntries[0] ?? null;
  }, [visibleEntries, selectedId]);

  const isSelectedDiscovered = activeEntry ? discoveredSet.has(activeEntry.id) : false;
  const activeVariant = activeEntry ? codexState.variantIndices[activeEntry.id] ?? 0 : 0;

  const dossier = useMemo(() => {
    if (!activeEntry || !isSelectedDiscovered) return null;
    return generateProceduralLore(activeEntry, activeVariant);
  }, [activeEntry, isSelectedDiscovered, activeVariant]);

  // Keyboard navigation: Escape closes modal; ArrowUp/ArrowDown moves through catalog list
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'INPUT') return;
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && visibleEntries.length > 0) {
        e.preventDefault();
        const curIdx = visibleEntries.findIndex((item) => item.id === activeEntry?.id);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = (curIdx + delta + visibleEntries.length) % visibleEntries.length;
        setSelectedId(visibleEntries[nextIdx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, visibleEntries, activeEntry?.id]);

  if (!isOpen) return null;

  const categoryTabs: Array<{ id: CodexCategory | 'all'; label: string; countText: string }> = [
    { id: 'all', label: 'All Specimens', countText: `${stats.discovered}/${stats.total}` },
    {
      id: 'fauna',
      label: CODEX_CATEGORY_LABELS.fauna,
      countText: `${stats.byCategory.fauna.discovered}/${stats.byCategory.fauna.total}`,
    },
    {
      id: 'vents',
      label: CODEX_CATEGORY_LABELS.vents,
      countText: `${stats.byCategory.vents.discovered}/${stats.byCategory.vents.total}`,
    },
    {
      id: 'artifacts',
      label: CODEX_CATEGORY_LABELS.artifacts,
      countText: `${stats.byCategory.artifacts.discovered}/${stats.byCategory.artifacts.total}`,
    },
  ];

  const showImagePlate = Boolean(
    activeEntry &&
      isSelectedDiscovered &&
      activeEntry.imageUrl &&
      !failedImages[activeEntry.id]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030A10]/85 px-4 py-5"
      role="dialog"
      aria-modal="true"
      aria-label="Marine Encyclopedia Codex"
      data-testid="marine-encyclopedia-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[min(88vh,780px)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#C99B4E]/40 bg-[#071622] text-[#E6F1F5] shadow-2xl">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-700/50 bg-[#051019] px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <BookOpen className="h-5 w-5 shrink-0 text-[#FFD166]" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold tracking-tight text-[#F4F9FC] whitespace-nowrap">
                Marine Encyclopedia
              </h2>
              <p className="text-xs text-[#90B5C9] font-mono tabular-nums mt-0.5">
                {stats.discovered} of {stats.total} specimens cataloged · Deep-Sea Fauna, Hydrothermal Vents &amp; Salvaged Artifacts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7FA2B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search catalog..."
                aria-label="Search Marine Encyclopedia"
                data-testid="codex-search-input"
                className="h-9 w-48 sm:w-56 rounded-md border border-[#2B485B] bg-[#091D2C] pl-8 pr-3 text-xs text-[#F4F9FC] placeholder-[#7395AA] focus:border-[#67E8F9] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Marine Encyclopedia"
              data-testid="codex-close-btn"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#2B485B] bg-[#0B2132] text-[#B8D4E3] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Category Filter Tabs & Discovered Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/45 bg-[#081A27] px-6 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Specimen Categories">
            {categoryTabs.map((tab) => {
              const isActive = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`codex-tab-${tab.id}`}
                  onClick={() => setActiveCategory(tab.id)}
                  className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#123044] text-[#F4F9FC] border border-[#67E8F9]/60'
                      : 'bg-transparent text-[#94B6C9] border border-transparent hover:text-[#F4F9FC] hover:bg-[#0D2435]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-75">
                    {tab.countText}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-pressed={onlyDiscovered}
            data-testid="codex-discovered-only-btn"
            onClick={() => setOnlyDiscovered((prev) => !prev)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              onlyDiscovered
                ? 'bg-[#12332B] border-[#2EE6A6]/65 text-[#8BF7D0]'
                : 'bg-[#091D2C] border-[#284558] text-[#9EBDCF] hover:border-[#67E8F9]/50 hover:text-[#F4F9FC]'
            }`}
          >
            {onlyDiscovered ? 'Showing Discovered' : 'Discovered Only'}
          </button>
        </div>

        {/* 2-Column Codex Body */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Left Specimen Catalog Index */}
          <aside
            className="h-48 md:h-auto w-full md:w-[325px] shrink-0 overflow-y-auto border-b md:border-b-0 md:border-r border-slate-700/45 bg-[#06131E] p-3"
            aria-label="Specimen List"
          >
            {visibleEntries.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 py-8 text-center text-xs text-[#85A7BC]">
                <p className="font-semibold text-[#C9E0EC]">No matching specimens</p>
                <p className="mt-1">Try another category or clear your search filter.</p>
              </div>
            ) : (
              <div className="space-y-1">
                {visibleEntries.map((entry) => {
                  const isDiscovered = discoveredSet.has(entry.id);
                  const isSelected = activeEntry?.id === entry.id;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      data-testid={`codex-item-${entry.id}`}
                      onClick={() => setSelectedId(entry.id)}
                      className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors cursor-pointer border ${
                        isSelected
                          ? 'bg-[#10293B] border-[#67E8F9]/55 text-[#F4F9FC]'
                          : 'bg-transparent border-transparent text-[#B4D1E0] hover:bg-[#0B2030] hover:border-[#244052]'
                      }`}
                    >
                      <span className="font-mono text-[11px] font-bold tabular-nums text-[#7DA2B8] pt-0.5 shrink-0">
                        {entry.indexCode}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-[#F4F9FC]">
                            {isDiscovered ? entry.name : 'Uncharted Signal'}
                          </span>
                          {!isDiscovered && (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-[#68889C]" aria-hidden="true" />
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#83A6BA]">
                          {isDiscovered ? (
                            <>
                              <span>{CODEX_CATEGORY_LABELS[entry.category]}</span>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono tabular-nums">{entry.depthRangeLabel}</span>
                            </>
                          ) : (
                            <>
                              <span>{CODEX_CATEGORY_LABELS[entry.category]}</span>
                              <span aria-hidden="true"> · </span>
                              <span>Uncharted</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Right Detailed Field Dossier */}
          <section className="min-h-0 flex-1 overflow-y-auto bg-[#071622] p-6">
            {activeEntry ? (
              <div className="mx-auto max-w-2xl space-y-5">
                {/* Specimen Plate Frame */}
                <div className="overflow-hidden rounded-lg border border-[#244154] bg-[#051019]">
                  <div className="relative h-56 sm:h-64 w-full overflow-hidden bg-[#05111B]">
                    {showImagePlate && activeEntry.imageUrl ? (
                      <img
                        src={activeEntry.imageUrl}
                        alt={`${activeEntry.name} scientific field plate`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [activeEntry.id]: true }))
                        }
                        className={`h-full w-full object-cover object-center ${
                          activeEntry.imageCropZoom ? 'scale-[1.52]' : ''
                        }`}
                      />
                    ) : (
                      <SpecimenBlueprintSvg
                        kind={activeEntry.diagramKind}
                        category={activeEntry.category}
                        locked={!isSelectedDiscovered}
                      />
                    )}
                  </div>

                  {/* Clean Plate Caption Line below media (no overlaid text) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/45 bg-[#06141F] px-4 py-2 text-[11px] font-mono text-[#8EB2C7] tabular-nums">
                    <span>
                      Plate {activeEntry.indexCode} · {CODEX_CATEGORY_LABELS[activeEntry.category]}
                    </span>
                    <span>
                      {isSelectedDiscovered
                        ? `Cataloged via ${codexState.discoverySource[activeEntry.id] ?? 'Field Survey'}`
                        : `Acoustic Band: ${activeEntry.sonarSignature}`}
                    </span>
                  </div>
                </div>

                {/* Specimen Heading & Taxonomy */}
                <div>
                  <h3
                    className="font-display text-2xl font-bold text-[#F4F9FC] leading-tight"
                    style={{ textWrap: 'balance' }}
                    data-testid="codex-detail-title"
                  >
                    {isSelectedDiscovered ? activeEntry.name : `Uncharted Contact ${activeEntry.indexCode}`}
                  </h3>
                  <p className="mt-1 text-sm italic text-[#93B8CC]">
                    {isSelectedDiscovered
                      ? activeEntry.scientificName
                      : 'Classified sonar return — complete field discovery to unlock full taxonomy'}
                  </p>
                </div>

                {/* Unboxed 4-Column Calibrated Telemetry Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-slate-700/50 py-3.5">
                  <div>
                    <div className="text-[11px] text-[#7DA2B8]">Depth Band</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-[#F4F9FC] tabular-nums">
                      {activeEntry.depthRangeLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#7DA2B8]">Hydrostatic Load</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-[#F4F9FC] tabular-nums">
                      {activeEntry.pressureAtmRange}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#7DA2B8]">Thermal Range</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-[#F4F9FC] tabular-nums">
                      {isSelectedDiscovered ? activeEntry.tempRangeC : 'Pending Probe'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#7DA2B8]">Sonar Signature</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-[#67E8F9] tabular-nums">
                      {activeEntry.sonarSignature}
                    </div>
                  </div>
                </div>

                {/* Discovered Procedural Lore Dossier OR Uncharted Discovery Guide */}
                {isSelectedDiscovered && dossier ? (
                  <div className="space-y-4">
                    {/* Procedural Lore Controls Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-[#94B7CA] font-mono tabular-nums" data-testid="codex-lore-meta">
                        {dossier.logId} · {dossier.vesselName} · {dossier.loggedDate}
                      </div>

                      <div className="flex items-center gap-2">
                        {activeVariant > 0 && (
                          <button
                            type="button"
                            onClick={() => onChangeVariant(activeEntry.id, activeVariant - 1)}
                            aria-label="Previous field note"
                            className="flex h-8 items-center gap-1 rounded-md border border-[#2B485B] bg-[#091D2C] px-2.5 text-xs font-semibold text-[#B4D1E0] hover:border-[#67E8F9] hover:text-[#F4F9FC] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            <span>Prev</span>
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="codex-regenerate-lore-btn"
                          onClick={() => onChangeVariant(activeEntry.id, activeVariant + 1)}
                          className="flex h-8 items-center gap-1.5 rounded-md border border-[#C99B4E]/55 bg-[#19261F] px-3 text-xs font-semibold text-[#FFE29A] hover:border-[#FFD166] hover:bg-[#243225] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>New Field Note</span>
                        </button>
                      </div>
                    </div>

                    {/* Procedural Prose Sections */}
                    <div className="space-y-3.5 text-sm leading-relaxed text-[#D2E6F0]">
                      <div>
                        <h4 className="text-xs font-semibold text-[#8EC2DC] mb-1">
                          Field Observation
                        </h4>
                        <p data-testid="codex-field-observation">{dossier.fieldObservation}</p>
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold text-[#8EC2DC] mb-1">
                          Acoustic &amp; Pressure Analysis
                        </h4>
                        <p>
                          {dossier.acousticAndPressureNotes}{' '}
                          <span className="font-mono text-xs text-[#8CEBFF] tabular-nums">
                            (Sampled return: {dossier.acousticReturnDb} at {dossier.sampledDepthM.toLocaleString()}m)
                          </span>
                        </p>
                      </div>

                      <div className="rounded-lg border border-[#233E50] bg-[#0A1E2E] px-4 py-3.5">
                        <p className="text-[13px] italic leading-relaxed text-[#E9F4FA]">
                          {dossier.expeditionExcerpt}
                        </p>
                        <div className="mt-2 text-xs text-[#90B5C9] font-mono tabular-nums">
                          {dossier.researcher} · {dossier.vesselName} · Log #{activeVariant + 1}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-[#244052] bg-[#0A1D2B] p-5 space-y-2.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F9FC]">
                      <Lock className="h-4 w-4 text-[#FFD166]" aria-hidden="true" />
                      <span>Discovery Requirement</span>
                    </div>
                    <p className="text-sm leading-relaxed text-[#BDD8E6]">
                      {activeEntry.unlockHint}
                    </p>
                    <p className="text-xs text-[#82A5B9]">
                      Once encountered during a campaign stage or Daily Deep Dive, this entry unlocks permanently with procedural expedition logs.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[#82A5B9]">
                Select a specimen from the catalog to inspect its field dossier.
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

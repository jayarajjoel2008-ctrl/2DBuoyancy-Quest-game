import { useEffect, useState } from 'react';
import { LEVELS } from '../game/levels';
import { formatClearTime, sortLeaderboard } from '../game/storage';
import { LeaderboardEntry, LevelRecord } from '../game/types';

interface LeaderboardModalProps {
  isOpen: boolean;
  initialFilter?: number | 'all';
  pilotName: string;
  records: Record<number, LevelRecord>;
  leaderboard: LeaderboardEntry[];
  onClose: () => void;
  onSetPilotName: (name: string) => void;
  onResetRecords: () => void;
  onLaunchLevel?: (levelIndex: number) => void;
}

export function LeaderboardModal({
  isOpen,
  initialFilter = 'all',
  pilotName,
  records,
  leaderboard,
  onClose,
  onSetPilotName,
  onResetRecords,
  onLaunchLevel,
}: LeaderboardModalProps) {
  const [filter, setFilter] = useState<number | 'all'>(initialFilter);
  const [draftPilot, setDraftPilot] = useState(pilotName);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFilter(initialFilter);
      setDraftPilot(pilotName);
      setConfirmReset(false);
    }
  }, [isOpen, initialFilter, pilotName]);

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

  if (!isOpen) return null;

  const filteredEntries = sortLeaderboard(
    filter === 'all'
      ? leaderboard
      : leaderboard.filter((entry) => entry.levelNumber === filter)
  );

  const clearedCount = LEVELS.filter((lvl) => (records[lvl.levelNumber]?.clears ?? 0) > 0).length;
  const totalBestScore = LEVELS.reduce(
    (sum, lvl) => sum + (records[lvl.levelNumber]?.bestScore ?? 0),
    0
  );

  const handleSavePilot = () => {
    onSetPilotName(draftPilot);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5"
      style={{ background: 'rgba(3, 10, 16, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="High Score Leaderboard and Best Times"
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-lg border border-[#C99B4E]/45 overflow-hidden"
        style={{
          background: 'rgba(7, 20, 31, 0.97)',
          boxShadow: '0 24px 70px rgba(1, 6, 12, 0.85)',
        }}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#1E3647]">
          <div>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#F4F9FC] leading-tight">
              Leaderboard &amp; Best Times
            </h2>
            <p className="text-xs font-mono-num text-[#8EB4C9] mt-0.5">
              {clearedCount}/10 Stages Cleared · Combined Best {totalBestScore} · Stored Locally
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Pilot Callsign Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSavePilot();
              }}
              className="flex items-center gap-1.5"
            >
              <label htmlFor="pilot-callsign" className="text-[11px] font-mono-num text-[#8EB4C9]">
                PILOT
              </label>
              <input
                id="pilot-callsign"
                type="text"
                maxLength={18}
                value={draftPilot}
                onChange={(e) => setDraftPilot(e.target.value)}
                onBlur={handleSavePilot}
                placeholder="Diver"
                className="w-28 sm:w-36 px-2.5 py-1.5 rounded-sm bg-[#0B2030] border border-[#2D4D62] text-xs font-mono-num text-[#F2F8FB] focus:outline-none focus:border-[#FFD166]"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-sm bg-[#123044] border border-[#355A70] text-xs font-semibold text-[#D8EEF7] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer"
              >
                Save
              </button>
            </form>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close leaderboard"
              className="flex items-center justify-center w-9 h-9 rounded-sm bg-[#0B1F2E] border border-[#2C4759] text-[#B8D4E3] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* 10-Stage Personal Best Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono-num tracking-wider text-[#9AC0D4]">
                STAGE RECORDS · LEVELS 1–3 MODERATE · LEVELS 4–10 HARD
              </span>
              {filter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="text-xs font-mono-num text-[#FFD166] hover:underline cursor-pointer"
                >
                  Show All Stages
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {LEVELS.map((lvl) => {
                const rec = records[lvl.levelNumber];
                const active = filter === lvl.levelNumber;
                const isHard = lvl.difficulty === 'hard';
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() =>
                      setFilter((prev) => (prev === lvl.levelNumber ? 'all' : lvl.levelNumber))
                    }
                    className={`flex flex-col text-left px-2.5 py-2 rounded-sm border transition-colors cursor-pointer ${
                      active
                        ? isHard
                          ? 'bg-[#211C2C] border-[#EF476F] text-[#F4F9FC]'
                          : 'bg-[#123044] border-[#2EE6A6] text-[#F4F9FC]'
                        : 'bg-[#0A1C29] border-[#223B4D] text-[#C8E0EC] hover:border-[#6EAAC4]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full gap-1">
                      <span className="font-mono-num font-bold text-xs text-[#F2F8FB]">
                        L{lvl.levelNumber}
                      </span>
                      <span
                        className={`font-mono-num text-[10px] font-bold ${
                          isHard ? 'text-[#FF8AA5]' : 'text-[#2EE6A6]'
                        }`}
                      >
                        {isHard ? 'HARD' : 'MOD'}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#95B9CE] truncate mt-0.5">
                      {lvl.shortName}
                    </span>
                    <div className="flex items-center justify-between w-full mt-1.5 pt-1 border-t border-[#183040] font-mono-num text-[11px]">
                      <span className={rec?.bestScore ? 'text-[#FFD166] font-bold' : 'text-[#5C7C90]'}>
                        {rec?.bestScore ? rec.bestScore : '--'}
                      </span>
                      <span className={rec?.bestTime != null ? 'text-[#2EE6A6]' : 'text-[#5C7C90]'}>
                        {formatClearTime(rec?.bestTime)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* High Score Runs Table */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono-num tracking-wider text-[#9AC0D4]">
                  {filter === 'all'
                    ? `TOP RUNS · ALL LEVELS (${filteredEntries.length})`
                    : `TOP RUNS · LEVEL ${filter} (${filteredEntries.length})`}
                </span>
              </div>
              {filter !== 'all' && onLaunchLevel && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLaunchLevel(filter - 1);
                  }}
                  className="px-3 py-1 rounded-sm bg-[#E5A135] text-[#07131D] font-display font-bold text-xs hover:bg-[#FFD166] transition-colors cursor-pointer"
                >
                  Play Level {filter}
                </button>
              )}
            </div>

            {filteredEntries.length === 0 ? (
              <div className="px-4 py-8 rounded-md bg-[#091823] border border-[#1E3546] text-center">
                <p className="text-sm text-[#B4D3E4] font-medium">
                  No cleared dives recorded yet{filter === 'all' ? '' : ` for Level ${filter}`}.
                </p>
                <p className="text-xs text-[#7B9FB4] mt-1">
                  Complete any stage to save your high score and fastest clear time to this browser.
                </p>
              </div>
            ) : (
              <div className="rounded-md border border-[#1F3748] overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#0B2030] text-[10px] font-mono-num tracking-wider text-[#84AAC0] border-b border-[#1F3748]">
                      <th className="py-2 px-3 w-12">RANK</th>
                      <th className="py-2 px-3">PILOT</th>
                      <th className="py-2 px-3">STAGE</th>
                      <th className="py-2 px-3 hidden sm:table-cell">TIER</th>
                      <th className="py-2 px-3 text-right">SCORE</th>
                      <th className="py-2 px-3 text-right">TIME</th>
                      <th className="py-2 px-3 text-right hidden sm:table-cell">AIR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#162C3C] text-xs font-mono-num">
                    {filteredEntries.slice(0, 20).map((entry, idx) => (
                      <tr
                        key={entry.id}
                        className={idx === 0 ? 'bg-[#10293A]' : 'bg-[#081722]'}
                      >
                        <td className="py-2 px-3 font-bold text-[#FFD166]">#{idx + 1}</td>
                        <td className="py-2 px-3 text-[#F2F8FB] font-medium">
                          {entry.playerName}
                        </td>
                        <td className="py-2 px-3 text-[#B8D5E5]">
                          L{entry.levelNumber} · {entry.levelName}
                        </td>
                        <td
                          className={`py-2 px-3 hidden sm:table-cell font-bold ${
                            entry.difficulty === 'hard' ? 'text-[#FF8AA5]' : 'text-[#2EE6A6]'
                          }`}
                        >
                          {entry.difficulty === 'hard' ? 'HARD' : 'MODERATE'}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-[#FFD166]">
                          {entry.score}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-[#2EE6A6]">
                          {formatClearTime(entry.clearTime)}
                        </td>
                        <td className="py-2 px-3 text-right text-[#93B8CC] hidden sm:table-cell">
                          {entry.airRemaining}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-[#1E3647] bg-[#06141F]">
          <div>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                disabled={leaderboard.length === 0 && clearedCount === 0}
                className="text-xs font-mono-num text-[#8BAEC2] hover:text-[#EF476F] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Reset Local Records
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono-num text-[#FF8AA5]">Clear all saved scores?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetRecords();
                    setConfirmReset(false);
                  }}
                  className="px-2.5 py-1 rounded-sm bg-[#EF476F] text-[#07131D] text-xs font-bold hover:bg-[#FF6B8E] cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 rounded-sm bg-[#102636] text-[#B8D4E3] text-xs hover:text-[#F4F9FC] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-md font-display font-bold text-sm bg-[#123044] border border-[#365D75] text-[#F2F8FB] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

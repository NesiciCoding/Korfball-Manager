import { useRef, useState } from 'react';
import { COACHING_STYLES, type CoachingStyleId } from '../../engine';
import {
  boardCupTargetLabel,
  boardTargetLabel,
  CLUB_TEMPLATES,
  DIFFICULTIES,
  getBoardTarget,
  startingBudgetForTier,
} from '../../engine';
import type { DifficultyId } from '../../engine';
import { useGameStore } from '../../state/gameStore';
import type { ThemeId } from '../../state/persistence';
import { ClubBadge } from '../components/Badges';
import { IconKorf, IconTrash, IconUpload } from '../components/Icons';

const THEMES: Array<{ id: ThemeId; label: string; desc: string }> = [
  { id: 'arena', label: 'Warm Indoor Arena', desc: 'Charcoal + amber + taraflex blue' },
  { id: 'tactical', label: 'Tactical Dark Room', desc: 'Deep slate + cyan + emerald' },
  { id: 'editorial', label: 'Editorial Daylight', desc: 'Off-white + crisp dark ink' },
];

export function NewCareerView() {
  const settings = useGameStore((s) => s.settings);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const setTheme = useGameStore((s) => s.setTheme);
  const startNewCareer = useGameStore((s) => s.startNewCareer);
  const loadSave = useGameStore((s) => s.loadSave);
  const deleteSave = useGameStore((s) => s.deleteSave);
  const importSaveJson = useGameStore((s) => s.importSaveJson);

  // First 10 templates form Division 1, the next 10 form Division 2.
  const allClubs = CLUB_TEMPLATES.slice(0, 20);
  const clubsPerDivision = Math.max(1, Math.floor(allClubs.length / 2));
  const divisionGroups = [
    { division: 1, label: 'First Division', offset: 0 },
    { division: 2, label: 'Second Division', offset: clubsPerDivision },
  ]
    .map((g) => ({ ...g, clubs: allClubs.slice(g.offset, g.offset + clubsPerDivision) }))
    .filter((g) => g.clubs.length > 0);
  const [managerName, setManagerName] = useState('Head Coach');
  const [selectedClubIdx, setSelectedClubIdx] = useState(4); // KV Maasland mid-table default
  const [saveName, setSaveName] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyId>('normal');
  const [coachingStyle, setCoachingStyle] = useState<CoachingStyleId>('balanced');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedClub = allClubs[selectedClubIdx] ?? allClubs[0]!;
  const selectedDivisionLabel = selectedClubIdx < clubsPerDivision ? 'First Division' : 'Second Division';

  const handleStart = async () => {
    await startNewCareer({
      managerName,
      clubId: `club-${selectedClubIdx + 1}`,
      saveName,
      theme: settings.theme,
      difficulty,
      coachingStyle,
    });
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    const text = await file.text();
    const res = await importSaveJson(text);
    if (!res.ok) setImportError(res.error ?? 'Failed to import JSON save.');
  };

  return (
    <div
      className="min-h-screen w-full overflow-y-auto px-4 py-8"
      style={{ backgroundColor: 'var(--km-bg)', color: 'var(--km-text)' }}
    >
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className="flex h-11 w-11 items-center justify-center rounded-xl shadow-md"
              style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
            >
              <IconKorf size={24} />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">Korfball Manager</h1>
              <p className="text-xs" style={{ color: 'var(--km-text-muted)' }}>
                Indoor IKF rules · 2M+2F vaks · 2-goal swaps · full spatial match engine
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Select theme">
            {THEMES.map((t) => {
              const active = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void setTheme(t.id)}
                  aria-pressed={active}
                  title={t.desc}
                  className="rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--km-accent)' : 'var(--km-surface)',
                    color: active ? 'var(--km-accent-ink)' : 'var(--km-text)',
                    borderColor: active ? 'var(--km-accent)' : 'var(--km-border)',
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </header>

        <div className="grid gap-5 lg:grid-cols-3">
          {/* New Career Panel */}
          <section
            className="rounded-xl border p-5 lg:col-span-2"
            style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            aria-labelledby="new-career-heading"
          >
            <h2 id="new-career-heading" className="text-base font-bold">
              Start New Career
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--km-text-muted)' }}>
              Pick one of the 20 clubs across the First Division and the Second Division. Win the title, fight
              against relegation, or earn promotion.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-xs font-semibold">
                <span>Manager Name</span>
                <input
                  type="text"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  maxLength={40}
                  className="w-full rounded-md border px-3 py-2 text-sm font-normal"
                  style={{
                    backgroundColor: 'var(--km-surface)',
                    borderColor: 'var(--km-border)',
                    color: 'var(--km-text)',
                  }}
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold">
                <span>Save Slot Name (optional)</span>
                <input
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder={`${selectedClub.name} Career`}
                  maxLength={50}
                  className="w-full rounded-md border px-3 py-2 text-sm font-normal"
                  style={{
                    backgroundColor: 'var(--km-surface)',
                    borderColor: 'var(--km-border)',
                    color: 'var(--km-text)',
                  }}
                />
              </label>
            </div>

            <div className="mt-4">
              <div className="mb-2 text-xs font-semibold">Choose Starting Club</div>
              <div className="space-y-3">
                {divisionGroups.map((group) => (
                  <div key={group.division}>
                    <div
                      className="mb-1.5 text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--km-text-muted)' }}
                    >
                      {group.label}
                    </div>
                    <div
                      className="grid gap-2 sm:grid-cols-2"
                      role="radiogroup"
                      aria-label={`${group.label} starting club selection`}
                    >
                      {group.clubs.map((club, localIdx) => {
                        const idx = group.offset + localIdx;
                        const selected = idx === selectedClubIdx;
                        return (
                          <button
                            key={club.name}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setSelectedClubIdx(idx)}
                            className="flex items-center gap-2.5 rounded-lg border p-2.5 text-left transition-all"
                            style={{
                              backgroundColor: selected ? 'var(--km-surface-hover)' : 'var(--km-surface)',
                              borderColor: selected ? 'var(--km-accent)' : 'var(--km-border)',
                              boxShadow: selected ? '0 0 0 1px var(--km-accent)' : 'none',
                            }}
                          >
                            <ClubBadge identity={club.identity} size={32} />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-bold">{club.name}</div>
                              <div className="truncate text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                                {club.identity.city} · {club.identity.arena}
                              </div>
                            </div>
                            <span
                              className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                              style={{ backgroundColor: 'var(--km-bg)', color: 'var(--km-accent)' }}
                              aria-label={`Strength tier ${club.tier} of 5`}
                            >
                              Tier {club.tier}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <label className="mb-4 block text-xs">
              <span className="font-semibold">Coaching style</span>
              <select
                value={coachingStyle}
                onChange={(e) => setCoachingStyle(e.target.value as CoachingStyleId)}
                className="mt-1 block w-full rounded border px-2 py-1.5 text-xs"
                style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
              >
                {COACHING_STYLES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                {COACHING_STYLES.find((c) => c.id === coachingStyle)?.bonus}{' '}
                {COACHING_STYLES.find((c) => c.id === coachingStyle)?.tradeOff}
              </span>
            </label>
            <div className="mt-4">
              <div className="mb-2 text-xs font-semibold">Difficulty</div>
              <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Difficulty selection">
                {DIFFICULTIES.map((d) => {
                  const selected = difficulty === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setDifficulty(d.id)}
                      title={d.description}
                      className="rounded-lg border p-2.5 text-left transition-all"
                      style={{
                        backgroundColor: selected ? 'var(--km-surface-hover)' : 'var(--km-surface)',
                        borderColor: selected ? 'var(--km-accent)' : 'var(--km-border)',
                        boxShadow: selected ? '0 0 0 1px var(--km-accent)' : 'none',
                      }}
                    >
                      <div className="text-xs font-bold">{d.label}</div>
                      <div className="mt-0.5 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                        {d.description}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                Starting budget <strong style={{ color: 'var(--km-text)' }}>€{startingBudgetForTier(selectedClub.tier, difficulty)}k</strong>
                {' · '}Board target <strong style={{ color: 'var(--km-text)' }}>{boardTargetLabel(getBoardTarget(selectedClub, difficulty, clubsPerDivision)).toLowerCase()}</strong>
                {' · '}Cup target <strong style={{ color: 'var(--km-text)' }}>{boardCupTargetLabel(selectedClub.tier, allClubs.length).toLowerCase()}</strong>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4" style={{ borderColor: 'var(--km-border)' }}>
              <div className="text-xs" style={{ color: 'var(--km-text-muted)' }}>
                Selected: <strong style={{ color: 'var(--km-text)' }}>{selectedClub.name}</strong> ({selectedDivisionLabel},
                Est. {selectedClub.identity.founded}, Tier {selectedClub.tier}/5)
              </div>
              <button
                type="button"
                onClick={() => void handleStart()}
                className="rounded-lg px-5 py-2.5 text-sm font-bold shadow-sm transition-transform active:scale-[0.98]"
                style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
              >
                Launch Career →
              </button>
            </div>
          </section>

          {/* Continue / Import Panel */}
          <section
            className="flex flex-col rounded-xl border p-5"
            style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            aria-labelledby="continue-heading"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="continue-heading" className="text-base font-bold">
                Continue Save
              </h2>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--km-surface)',
                  borderColor: 'var(--km-border)',
                  color: 'var(--km-text)',
                }}
              >
                <IconUpload size={12} />
                Import JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  void handleImportFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
              Stored locally in IndexedDB.
            </p>

            {importError && (
              <div
                role="alert"
                className="mt-3 rounded border p-2 text-xs"
                style={{ borderColor: 'var(--km-bad)', color: 'var(--km-bad)', backgroundColor: 'rgba(239,68,68,0.1)' }}
              >
                {importError}
              </div>
            )}

            <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
              {saveSlots.length === 0 ? (
                <div
                  className="rounded-lg border border-dashed p-4 text-center text-xs"
                  style={{ borderColor: 'var(--km-border)', color: 'var(--km-text-muted)' }}
                >
                  No saved careers yet. Start a new career or import a JSON backup.
                </div>
              ) : (
                saveSlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="rounded-lg border p-3"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold">{slot.name}</div>
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                          {slot.managedClubName} · S{slot.seasonNumber} R{slot.currentRound}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                          {new Date(slot.updatedAt).toLocaleString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteSave(slot.id)}
                        aria-label={`Delete save ${slot.name}`}
                        className="rounded p-1 hover:opacity-80"
                        style={{ color: 'var(--km-bad)' }}
                      >
                        <IconTrash size={14} />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadSave(slot.id)}
                      className="mt-2.5 w-full rounded py-1.5 text-xs font-bold"
                      style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                    >
                      Load Career
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

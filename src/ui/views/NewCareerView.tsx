import { useMemo, useRef, useState } from 'react';
import { COACHING_STYLES, type CoachingStyleId } from '../../engine';
import {
  boardCupTargetLabel,
  boardTargetLabel,
  CAREER_RANK,
  createPyramid,
  createTeamClub,
  DIFFICULTIES,
  economyLevel,
  getBoardTarget,
  PYRAMID,
  startingBudgetForTier,
  startingClubs,
  teamName,
  TUNING,
} from '../../engine';
import type { ClassId, DifficultyId } from '../../engine';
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

  const [managerName, setManagerName] = useState('Head Coach');
  // One seed for the world, so the teams shown here are the teams of the new career.
  const [seed] = useState(() => (Date.now() % 1_000_000) + 1);
  const pyramid = useMemo(() => createPyramid(startingClubs(), seed), [seed]);
  const [classId, setClassId] = useState<ClassId>('kl');
  const [teamId, setTeamId] = useState<string | null>(null);
  const [saveName, setSaveName] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyId>('normal');
  const [coachingStyle, setCoachingStyle] = useState<CoachingStyleId>('balanced');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const poules = pyramid.poules[classId];
  const classTeams = poules.flat();
  const selectedId = teamId && classTeams.includes(teamId) ? teamId : (classTeams[0] as string);
  const teamClub = (id: string) => createTeamClub(pyramid.teams.get(id)!, classId, seed, 1);
  const selectedClub = teamClub(selectedId);
  const className = PYRAMID.find((c) => c.id === classId)!.name;
  const poule = poules.find((ids) => ids.includes(selectedId))!;
  const level = economyLevel(classId);
  const budgetFactor = level > 2 ? (TUNING.economy.incomeFactorByDivision[level] ?? 1) : 1;
  const budget = Math.round(startingBudgetForTier(selectedClub.tier, difficulty) * budgetFactor * 10) / 10;
  const hasCup = classId === 'kl' || classId === 'kl2';

  const handleStart = async () => {
    await startNewCareer({
      managerName,
      clubId: selectedId,
      seed,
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
              Pick any team in the Dutch indoor pyramid, from the Korfbal League down to U15 1e klasse. Start low
              and work your way up with your team, or move when a better job is offered.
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
              <label className="mb-2 block text-xs font-semibold">
                <span>Level</span>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value as ClassId)}
                  className="mt-1 block w-full rounded border px-2 py-1.5 text-xs"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
                >
                  {[...PYRAMID]
                    .sort((a, b) => CAREER_RANK[b.id] - CAREER_RANK[a.id])
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <div
                className="grid max-h-72 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2"
                role="radiogroup"
                aria-label="Starting team"
              >
                {classTeams.map((id) => {
                  const club = teamClub(id);
                  const selected = id === selectedId;
                  const pouleNumber = poules.findIndex((ids) => ids.includes(id)) + 1;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setTeamId(id)}
                      className="flex items-center gap-2.5 rounded-lg border p-2.5 text-left transition-all"
                      style={{
                        backgroundColor: selected ? 'var(--km-surface-hover)' : 'var(--km-surface)',
                        borderColor: selected ? 'var(--km-accent)' : 'var(--km-border)',
                        boxShadow: selected ? '0 0 0 1px var(--km-accent)' : 'none',
                      }}
                    >
                      <ClubBadge identity={club.identity} size={32} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold">{teamName(pyramid.teams.get(id)!)}</div>
                        <div className="truncate text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                          {club.identity.city}
                          {poules.length > 1 ? ` · Poule ${pouleNumber}` : ''}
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

            <label className="my-4 block text-xs">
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
                Starting budget <strong style={{ color: 'var(--km-text)' }}>€{budget}k</strong>
                {' · '}Board target <strong style={{ color: 'var(--km-text)' }}>{boardTargetLabel(getBoardTarget(selectedClub, difficulty, poule.length)).toLowerCase()}</strong>
                {hasCup && (
                  <>
                    {' · '}Cup target <strong style={{ color: 'var(--km-text)' }}>{boardCupTargetLabel(selectedClub.tier, 20).toLowerCase()}</strong>
                  </>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4" style={{ borderColor: 'var(--km-border)' }}>
              <div className="text-xs" style={{ color: 'var(--km-text-muted)' }}>
                Selected: <strong style={{ color: 'var(--km-text)' }}>{selectedClub.name}</strong> ({className},
                Tier {selectedClub.tier}/5)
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

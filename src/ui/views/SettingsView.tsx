import { useRef, useState } from 'react';
import { useGameStore } from '../../state/gameStore';
import { exportSaveToJson, triggerJsonDownload } from '../../state/persistence';
import type { DensityMode, ThemeId, UserSettings } from '../../state/persistence';
import { IconDownload, IconSave, IconTrash, IconUpload } from '../components/Icons';

const THEMES: Array<{ id: ThemeId; name: string; preview: string[] }> = [
  { id: 'arena', name: 'Warm Indoor Arena', preview: ['#14161b', '#f59e0b', '#2563a8'] },
  { id: 'tactical', name: 'Sleek Tactical Dark Room', preview: ['#090e1a', '#22d3ee', '#10b981'] },
  { id: 'editorial', name: 'Crisp Editorial Daylight', preview: ['#f3f2ed', '#0f766e', '#111827'] },
];

const WIDGET_LABELS: Array<[keyof UserSettings['dashboardWidgets'], string]> = [
  ['nextFixture', 'Next Fixture Card'],
  ['tacticsSnapshot', 'Active Vak Tactics Snapshot'],
  ['standingsMini', 'Mini League Standings Table'],
  ['clubForm', 'Recent Form Badges'],
  ['topScorers', 'League Top Scorers'],
  ['recentResults', 'Your Recent Results'],
];

export function SettingsView() {
  const settings = useGameStore((s) => s.settings);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const activeSave = useGameStore((s) => s.activeSave);
  const setTheme = useGameStore((s) => s.setTheme);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const toggleDashboardWidget = useGameStore((s) => s.toggleDashboardWidget);
  const saveNow = useGameStore((s) => s.saveNow);
  const loadSave = useGameStore((s) => s.loadSave);
  const deleteSave = useGameStore((s) => s.deleteSave);
  const importSaveJson = useGameStore((s) => s.importSaveJson);

  const [slotName, setSlotName] = useState(activeSave?.name ?? '');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    if (!activeSave) return;
    const json = exportSaveToJson(activeSave);
    const safeName = activeSave.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    triggerJsonDownload(`${safeName || 'korfball-save'}.json`, json);
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    const text = await file.text();
    const res = await importSaveJson(text);
    if (!res.ok) setImportError(res.error ?? 'Could not import JSON save.');
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Appearance & Theme */}
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-sm font-extrabold">Visual Theme</h2>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--km-text-muted)' }}>
            Stored automatically in IndexedDB. Changes apply instantly across the cockpit & court.
          </p>
          <div className="mt-3 space-y-2">
            {THEMES.map((t) => {
              const active = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void setTheme(t.id)}
                  aria-pressed={active}
                  className="flex w-full items-center justify-between rounded-lg border p-3 text-left transition-all"
                  style={{
                    backgroundColor: active ? 'var(--km-surface-hover)' : 'var(--km-surface)',
                    borderColor: active ? 'var(--km-accent)' : 'var(--km-border)',
                  }}
                >
                  <span className="text-xs font-bold">{t.name}</span>
                  <div className="flex items-center gap-1.5">
                    {t.preview.map((col) => (
                      <span
                        key={col}
                        className="h-4 w-4 rounded-full border border-white/25"
                        style={{ backgroundColor: col }}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Cockpit Density & Accessibility */}
        <section
          className="km-card space-y-4 rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <div>
            <h2 className="text-sm font-extrabold">Cockpit Density & Accessibility</h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--km-text-muted)' }}>
              Tune row compactness and non-color visual cues.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold">Table & Card Density</div>
            <div className="flex gap-2">
              {(['compact', 'comfortable'] as DensityMode[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => void updateSettings({ density: d })}
                  aria-pressed={settings.density === d}
                  className="flex-1 rounded border py-2 text-xs font-bold capitalize"
                  style={{
                    backgroundColor: settings.density === d ? 'var(--km-accent)' : 'var(--km-surface)',
                    color: settings.density === d ? 'var(--km-accent-ink)' : 'var(--km-text)',
                    borderColor: settings.density === d ? 'var(--km-accent)' : 'var(--km-border)',
                  }}
                >
                  {d === 'compact' ? 'Compact (Dense Pro)' : 'Comfortable'}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded border p-2.5 text-xs" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
            <div>
              <div className="font-bold">Show gender symbols (♀ / ♂)</div>
              <div className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                Adds explicit symbol & token dots on court and tables for WCAG clarity.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showGenderSymbols}
              onChange={(e) => void updateSettings({ showGenderSymbols: e.target.checked })}
              className="h-4 w-4 accent-amber-500"
            />
          </label>
        </section>
      </div>

      {/* Configurable Dashboard Widgets */}
      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <h2 className="text-sm font-extrabold">Dashboard Widgets</h2>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--km-text-muted)' }}>
          Toggle which modules appear in your manager cockpit overview.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {WIDGET_LABELS.map(([key, label]) => (
            <label
              key={key}
              className="flex cursor-pointer items-center justify-between gap-2 rounded border px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
            >
              <span className="font-semibold">{label}</span>
              <input
                type="checkbox"
                checked={settings.dashboardWidgets[key]}
                onChange={() => void toggleDashboardWidget(key)}
                className="h-4 w-4 accent-amber-500"
              />
            </label>
          ))}
        </div>
      </section>

      {/* IndexedDB Save Management & JSON Export/Import */}
      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold">Save Slots (IndexedDB) & JSON Backups</h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--km-text-muted)' }}>
              Careers auto-save after matches, tactics, training, transfers and season changes. Save format v10 migrates older saves automatically. Export or import full JSON backups anytime.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!activeSave}
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-bold disabled:opacity-40"
              style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
            >
              <IconDownload size={13} />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-bold"
              style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
            >
              <IconUpload size={13} />
              Import JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void handleImport(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {importError && (
          <div role="alert" className="mt-3 rounded border p-2 text-xs" style={{ borderColor: 'var(--km-bad)', color: 'var(--km-bad)' }}>
            {importError}
          </div>
        )}

        {activeSave && (
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              value={slotName}
              onChange={(e) => setSlotName(e.target.value)}
              placeholder="Save slot name"
              className="min-w-[220px] flex-1 rounded border px-3 py-1.5 text-xs"
              style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
            />
            <button
              type="button"
              onClick={() => void saveNow(slotName)}
              className="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold"
              style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
            >
              <IconSave size={13} />
              Save Current Slot
            </button>
          </div>
        )}

        <div className="mt-3 space-y-1.5">
          {saveSlots.map((slot) => {
            const isCurrent = activeSave?.id === slot.id;
            return (
              <div
                key={slot.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-xs"
                style={{
                  backgroundColor: 'var(--km-surface)',
                  borderColor: isCurrent ? 'var(--km-accent)' : 'var(--km-border)',
                }}
              >
                <div>
                  <span className="font-bold">{slot.name}</span>
                  {isCurrent && (
                    <span className="ml-2 rounded px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}>
                      ACTIVE
                    </span>
                  )}
                  <div className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                    {slot.managedClubName} · {slot.managerName} · S{slot.seasonNumber} R{slot.currentRound} · {new Date(slot.updatedAt).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => void loadSave(slot.id)}
                      className="rounded px-2.5 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: 'var(--km-secondary)', color: '#fff' }}
                    >
                      Load
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void deleteSave(slot.id)}
                    aria-label={`Delete save ${slot.name}`}
                    className="rounded border p-1"
                    style={{ borderColor: 'var(--km-border)', color: 'var(--km-bad)' }}
                  >
                    <IconTrash size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

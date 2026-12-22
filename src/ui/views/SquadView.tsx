import { useEffect, useMemo, useState } from 'react';
import {
  attentionReasons,
  clubWageBill,
  defaultBudgetForTier,
  getOverallRating,
  inSquadView,
  isContractExpired,
  PLAYER_TRAIT_INFO,
  playerValue,
  playerWage,
  renewalWageDemand,
  SQUAD_VIEWS,
  TRAINING_OPTIONS,
  TUNING,
  vakOf,
} from '../../engine';
import type { Gender, Player, PlayerRole, SquadViewId, TrainingFocus } from '../../engine';
import { useGameStore } from '../../state/gameStore';
import { GenderBadge, RatingPill, RoleTag } from '../components/Badges';
import { BASE_COLUMNS, LINEUP_COLUMN, PRESET_COLUMNS, type Column, type ColumnPreset, type SquadRow } from '../squad/columns';
import { Compare } from '../squad/Compare';
import { Modal } from '../squad/Modal';
import { PlayerDrawer } from '../squad/PlayerDrawer';

const panel = { backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' };
const control = { backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' };
const muted = { color: 'var(--km-text-muted)' };
const toggle = (on: boolean) => ({
  backgroundColor: on ? 'var(--km-accent)' : 'var(--km-surface)',
  color: on ? 'var(--km-accent-ink)' : 'var(--km-text)',
  borderColor: on ? 'var(--km-accent)' : 'var(--km-border)',
});
const CHIP = 'rounded border px-2.5 py-1 text-xs font-semibold disabled:opacity-40';
const SELECT = 'rounded border px-1.5 py-1 text-[11px] font-semibold';

const fullName = (p: Player) => `${p.firstName} ${p.lastName}`;

type Dialog = { kind: 'sell'; id: string } | { kind: 'renew'; ids: string[] } | { kind: 'compare' } | { kind: 'save' };

export function SquadView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const setTrainingFocus = useGameStore((s) => s.setTrainingFocus);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const markOnboardingStep = useGameStore((s) => s.markOnboardingStep);
  const renewPlayerContract = useGameStore((s) => s.renewPlayerContract);
  const setPlayerTrainingFocus = useGameStore((s) => s.setPlayerTrainingFocus);
  const swapPlayers = useGameStore((s) => s.swapPlayers);
  const sellPlayer = useGameStore((s) => s.sellPlayer);

  const [search, setSearch] = useState('');
  const [view, setView] = useState<SquadViewId>('all');
  const [genderFilter, setGenderFilter] = useState<'ALL' | Gender>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [preset, setPreset] = useState<ColumnPreset>('overview');
  const [sortKey, setSortKey] = useState('ovr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [grouped, setGrouped] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [viewName, setViewName] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // The first-week guide marks the squad step as done when this screen opens.
  useEffect(() => {
    void markOnboardingStep('squadViewed');
  }, [markOnboardingStep]);

  const club = getManagedClub();

  const all = useMemo<SquadRow[]>(() => {
    if (!club || !activeSave) return [];
    return club.roster.map((player) => ({
      player,
      ovr: getOverallRating(player),
      season: activeSave.seasonPlayerStats[player.id],
      vak: vakOf(club.defaultTactics, player.id),
    }));
  }, [club, activeSave]);

  if (!club || !activeSave) return null;
  const seasonNumber = activeSave.world.seasonNumber;
  const columns: Column[] = [...BASE_COLUMNS, ...PRESET_COLUMNS[preset]];
  const onLoan = new Set((activeSave.loanDeals ?? []).filter((l) => l.borrowerClubId === club.id).map((l) => l.playerId));

  const query = search.trim().toLowerCase();
  const matches = (p: Player) =>
    !query ||
    [fullName(p), p.preferredRole, ...(p.traits ?? []).map((t) => PLAYER_TRAIT_INFO[t].label)].some((text) =>
      text.toLowerCase().includes(query),
    );
  const rows = all
    .filter(({ player }) => genderFilter === 'ALL' || player.gender === genderFilter)
    .filter(({ player }) => roleFilter === 'ALL' || player.preferredRole === roleFilter)
    .filter(({ player }) => inSquadView(view, player, seasonNumber, club.defaultTactics) && matches(player));
  const column = [LINEUP_COLUMN, ...columns].find((c) => c.key === sortKey);
  rows.sort((a, b) => {
    const va = column ? column.value(a, seasonNumber) : `${a.player.lastName} ${a.player.firstName}`;
    const vb = column ? column.value(b, seasonNumber) : `${b.player.lastName} ${b.player.firstName}`;
    const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
    return sortDir === 'asc' ? cmp : -cmp;
  });
  const groups: Array<{ label: string | null; rows: SquadRow[] }> = grouped
    ? [
        { label: 'Vak 1', rows: rows.filter((r) => r.vak === 'vak1') },
        { label: 'Vak 2', rows: rows.filter((r) => r.vak === 'vak2') },
        { label: 'Bench', rows: rows.filter((r) => r.vak === null) },
      ]
    : [{ label: null, rows }];

  // Only players that are still in the squad and visible can be acted on in bulk.
  const picked = rows.filter((r) => checked.has(r.player.id)).map((r) => r.player);
  const selectedPlayer = selectedId ? club.roster.find((p) => p.id === selectedId) : undefined;
  const byId = (id: string) => club.roster.find((p) => p.id === id);
  const lastReview =
    activeSave.roundReview && activeSave.roundReview.seasonNumber === seasonNumber ? activeSave.roundReview : undefined;
  const gains = (lastReview?.trainingGains ?? []).filter((g) => g.clubId === club.id && g.amount > 0);

  const sortBy = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'vak' || key === 'contract' ? 'asc' : 'desc');
    }
  };
  const header = (key: string, label: string, title: string, align = 'text-right') => (
    <th key={key} className={`px-1.5 py-2 ${align}`} aria-sort={sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => sortBy(key)} className="font-bold uppercase" title={`Sort by ${title.toLowerCase()}`}>
        {label}
        {sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
      </button>
    </th>
  );

  const toggleChecked = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const swap = async (a: string, b: string) => {
    const res = await swapPlayers(a, b);
    setNotice({ ok: res.ok, text: res.message });
  };
  const bulkTraining = async (focus: TrainingFocus | null) => {
    for (const p of picked) await setPlayerTrainingFocus(p.id, focus);
    const label = focus ? (TRAINING_OPTIONS.find((o) => o.id === focus)?.label ?? focus) : 'club focus';
    setNotice({ ok: true, text: `${picked.length} players now train with the ${label} focus.` });
  };
  const renewMany = async (ids: string[]) => {
    for (const id of ids) await renewPlayerContract(id);
    setNotice({ ok: true, text: ids.length === 1 ? `${fullName(byId(ids[0]!)!)} signed a new contract.` : `${ids.length} players signed new contracts.` });
    setDialog(null);
  };
  const sell = async (id: string) => {
    const res = await sellPlayer(id);
    setNotice({ ok: res.ok, text: res.message });
    setDialog(null);
    if (res.ok) setSelectedId(null);
  };

  const savedViews = settings.squadViews ?? [];
  const saveView = async () => {
    const name = viewName.trim();
    if (!name) return;
    const next = [...savedViews.filter((v) => v.name !== name), { name, view, search, gender: genderFilter, role: roleFilter }];
    await updateSettings({ squadViews: next });
    setViewName('');
    setDialog(null);
  };

  /** Lineup picker: who can take this player's place, or whose place they can take. */
  const lineupSelect = (row: SquadRow) => {
    const options = all.filter(
      (o) =>
        o.player.gender === row.player.gender &&
        o.vak !== row.vak &&
        o.player.id !== row.player.id &&
        // Never offer to put an injured player on court.
        !(row.vak && !o.vak && o.player.injuryMatches > 0) &&
        !(o.vak && !row.vak && row.player.injuryMatches > 0),
    );
    return (
      <select
        aria-label={`${row.vak ? 'Swap' : 'Start'} ${fullName(row.player)}`}
        className={`${SELECT} w-[4.75rem]`}
        style={{ ...control, color: row.vak ? 'var(--km-accent)' : 'var(--km-text-muted)' }}
        value=""
        disabled={options.length === 0}
        onChange={(e) => void swap(row.player.id, e.target.value)}
      >
        <option value="">{row.vak === 'vak1' ? 'Vak 1' : row.vak === 'vak2' ? 'Vak 2' : 'Bench'}</option>
        {options
          .sort((a, b) => b.ovr - a.ovr)
          .map((o) => (
            <option key={o.player.id} value={o.player.id}>
              {row.vak ? 'with' : 'for'} {fullName(o.player)} ({o.vak === 'vak1' ? 'Vak 1' : o.vak === 'vak2' ? 'Vak 2' : 'Bench'}, {o.ovr})
            </option>
          ))}
      </select>
    );
  };

  const cell = (row: SquadRow, c: Column) => {
    const p = row.player;
    if (c.key === 'gender') return <GenderBadge gender={p.gender} showSymbol={settings.showGenderSymbols} />;
    if (c.key === 'role') return <RoleTag role={p.preferredRole} />;
    if (c.key === 'ovr') return <RatingPill value={row.ovr} />;
    if (c.key === 'training') {
      return (
        <select
          aria-label={`Training for ${fullName(p)}`}
          className={SELECT}
          style={control}
          value={p.trainingFocus ?? ''}
          onChange={(e) =>
            void setPlayerTrainingFocus(p.id, (e.target.value || null) as TrainingFocus | null).then((r) => setNotice({ ok: r.ok, text: r.message }))
          }
        >
          <option value="">Squad</option>
          {TRAINING_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      );
    }
    const text = c.format ? c.format(row, seasonNumber) : c.value(row, seasonNumber);
    const low =
      (c.key === 'fitness' && p.fitness < TUNING.squad.tiredBelow) ||
      (c.key === 'morale' && p.morale < TUNING.morale.lowThreshold) ||
      (c.key === 'contract' && isContractExpired(p, seasonNumber));
    return (
      <span className="font-mono tabular-nums" style={low ? { color: 'var(--km-bad)', fontWeight: 700 } : undefined}>
        {text}
      </span>
    );
  };

  const attentionCount = all.filter((r) => attentionReasons(r.player, seasonNumber).length > 0).length;
  const sellTarget = dialog?.kind === 'sell' ? byId(dialog.id) : undefined;
  const renewTargets = dialog?.kind === 'renew' ? dialog.ids.map(byId).filter((p): p is Player => !!p) : [];

  return (
    <div className="flex h-full gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {/* Find players */}
        <div className="km-card space-y-2 rounded-lg border" style={panel}>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, role or trait"
              aria-label="Search players"
              className="min-w-0 flex-1 rounded border px-2.5 py-1 text-xs sm:max-w-56"
              style={control}
            />
            <select aria-label="Filter by gender" className={SELECT} style={control} value={genderFilter} onChange={(e) => setGenderFilter(e.target.value as 'ALL' | Gender)}>
              <option value="ALL">♀ and ♂</option>
              <option value="F">Female (♀)</option>
              <option value="M">Male (♂)</option>
            </select>
            <select aria-label="Filter by role" className={SELECT} style={control} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'ALL' | PlayerRole)}>
              <option value="ALL">All roles</option>
              <option value="shooter">Shooter</option>
              <option value="rebounder">Rebounder</option>
              <option value="playmaker">Playmaker</option>
              <option value="allrounder">All-rounder</option>
            </select>
            <select aria-label="Columns" className={SELECT} style={control} value={preset} onChange={(e) => setPreset(e.target.value as ColumnPreset)}>
              <option value="overview">Overview columns</option>
              <option value="attack">Attack columns</option>
              <option value="defense">Defense columns</option>
              <option value="physical">Physical columns</option>
            </select>
            <button type="button" aria-pressed={grouped} onClick={() => setGrouped((g) => !g)} className={CHIP} style={toggle(grouped)}>
              Group by vak
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Views">
            {SQUAD_VIEWS.map((v) => (
              <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)} className={CHIP} style={toggle(view === v.id)}>
                {v.label}
                {v.id === 'all' ? ` ${club.roster.length}` : v.id === 'attention' ? ` ${attentionCount}` : ''}
              </button>
            ))}
            {savedViews.map((v) => (
              <span key={v.name} className="inline-flex">
                <button
                  type="button"
                  className={`${CHIP} rounded-r-none`}
                  style={control}
                  onClick={() => {
                    setView(v.view);
                    setSearch(v.search);
                    setGenderFilter(v.gender);
                    setRoleFilter(v.role);
                  }}
                >
                  ★ {v.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete saved view ${v.name}`}
                  className={`${CHIP} -ml-px rounded-l-none`}
                  style={control}
                  onClick={() => void updateSettings({ squadViews: savedViews.filter((x) => x.name !== v.name) })}
                >
                  ×
                </button>
              </span>
            ))}
            <button type="button" className={CHIP} style={control} onClick={() => setDialog({ kind: 'save' })}>
              + Save view
            </button>
          </div>
        </div>

        {/* Training and venue in one line, the report folded away */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-3 py-1.5 text-[11px]" style={panel}>
          <label className="flex items-center gap-1.5 font-bold">
            Squad training
            <select className={SELECT} style={control} value={club.trainingFocus ?? 'balanced'} onChange={(e) => void setTrainingFocus(e.target.value as TrainingFocus)}>
              {TRAINING_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </label>
          <span style={muted}>
            Budget €{club.budget ?? defaultBudgetForTier(club.tier)}k · wages €{clubWageBill(club)}k per round
          </span>
          <button type="button" className="underline" onClick={() => setActiveTab('venue')}>
            Hall level {club.facilityLevel ?? 1}/{TUNING.economy.facilityMaxLevel}
          </button>
          <details aria-label="Weekly training report">
            <summary className="cursor-pointer font-bold">
              Training report{lastReview ? ` · round ${lastReview.round}: ${gains.length} gains` : ''}
            </summary>
            {gains.length === 0 ? (
              <p style={muted}>No improvements yet. Play a round to see who improved.</p>
            ) : (
              <ul className="mt-1 flex flex-wrap gap-x-3">
                {gains.map((g) => (
                  <li key={`${g.playerId}-${g.attribute}`}>
                    <strong>{byId(g.playerId) ? fullName(byId(g.playerId)!) : 'Player'}</strong> <span className="capitalize">{g.attribute}</span>{' '}
                    <span className="font-bold" style={{ color: 'var(--km-good)' }}>+{g.amount}</span>
                  </li>
                ))}
              </ul>
            )}
          </details>
        </div>

        {notice && (
          <p role="status" className="rounded-lg border px-3 py-1.5 text-xs font-semibold" style={{ borderColor: notice.ok ? 'var(--km-good)' : 'var(--km-bad)' }}>
            {notice.text}
          </p>
        )}

        {picked.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs" style={panel} role="group" aria-label="Actions for selected players">
            <strong>{picked.length} selected</strong>
            <select aria-label="Set training for selected players" className={SELECT} style={control} value="" onChange={(e) => void bulkTraining(e.target.value === 'squad' ? null : (e.target.value as TrainingFocus))}>
              <option value="">Set training…</option>
              <option value="squad">Squad focus</option>
              {TRAINING_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
            <button type="button" className={CHIP} style={control} disabled={picked.every((p) => onLoan.has(p.id))} onClick={() => setDialog({ kind: 'renew', ids: picked.filter((p) => !onLoan.has(p.id)).map((p) => p.id) })}>
              Renew…
            </button>
            <button type="button" className={CHIP} style={control} disabled={picked.length < 2 || picked.length > 3} title="Pick two or three players" onClick={() => setDialog({ kind: 'compare' })}>
              Compare
            </button>
            <button type="button" className="underline" onClick={() => setChecked(new Set())}>Clear</button>
          </div>
        )}

        <div className="min-h-64 flex-1 overflow-auto rounded-lg border" style={panel}>
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 border-b text-[10px] uppercase tracking-wider" style={{ ...control, ...muted }}>
              <tr>
                <th className="w-7 px-2 py-2">
                  <input
                    type="checkbox"
                    aria-label="Select all shown players"
                    checked={rows.length > 0 && picked.length === rows.length}
                    onChange={(e) => setChecked(new Set(e.target.checked ? rows.map((r) => r.player.id) : []))}
                  />
                </th>
                {header('name', 'Player', 'name', 'text-left')}
                {header(LINEUP_COLUMN.key, LINEUP_COLUMN.label, LINEUP_COLUMN.title, 'text-left')}
                {columns.map((c) => header(c.key, c.label, c.title, ['gender', 'role', 'training'].includes(c.key) ? 'text-left' : 'text-right'))}
              </tr>
            </thead>
            {groups.map((group) => (
              <tbody key={group.label ?? 'all'}>
                {group.label && (
                  <tr style={{ backgroundColor: 'var(--km-surface)' }}>
                    <th scope="rowgroup" colSpan={columns.length + 3} className="px-2.5 py-1 text-[11px] uppercase tracking-wider" style={muted}>
                      {group.label} ({group.rows.length}){group.label !== 'Bench' ? '' : ' · drag a player onto another to swap'}
                    </th>
                  </tr>
                )}
                {group.rows.map((row) => {
                  const p = row.player;
                  const reasons = attentionReasons(p, seasonNumber);
                  return (
                    <tr
                      key={p.id}
                      draggable={grouped}
                      onDragStart={() => setDragId(p.id)}
                      onDragOver={(e) => grouped && e.preventDefault()}
                      onDrop={() => {
                        if (dragId && dragId !== p.id) void swap(dragId, p.id);
                        setDragId(null);
                      }}
                      className={`border-b ${grouped ? 'cursor-grab' : ''}`}
                      style={{ borderColor: 'var(--km-border)', backgroundColor: p.id === selectedId || checked.has(p.id) ? 'var(--km-surface-hover)' : 'transparent' }}
                    >
                      <td className="km-row px-2">
                        <input type="checkbox" aria-label={`Select ${fullName(p)}`} checked={checked.has(p.id)} onChange={() => toggleChecked(p.id)} />
                      </td>
                      <td className="km-row px-1.5 font-semibold whitespace-nowrap">
                        <button type="button" onClick={() => setSelectedId(p.id)} className="text-left hover:underline">
                          {fullName(p)}
                        </button>
                        {reasons.map((r) => (
                          <span key={r.id} className="ml-1.5 rounded border px-1 text-[10px] font-bold" style={{ borderColor: 'currentColor', color: r.urgent ? 'var(--km-bad)' : 'var(--km-warn)' }}>
                            {r.label}
                          </span>
                        ))}
                      </td>
                      <td className="km-row px-1.5 whitespace-nowrap">
                        {lineupSelect(row)}
                        {isContractExpired(p, seasonNumber) && !onLoan.has(p.id) && (
                          <button type="button" className={`${SELECT} ml-1`} style={control} onClick={() => setDialog({ kind: 'renew', ids: [p.id] })}>
                            Renew
                          </button>
                        )}
                      </td>
                      {columns.map((c) => (
                        <td key={c.key} className={`km-row px-1.5 ${['gender', 'role', 'training'].includes(c.key) ? '' : 'text-right'}`}>
                          {cell(row, c)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
          {rows.length === 0 && (
            <p className="p-4 text-xs" style={muted}>
              No players match.{' '}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  setSearch('');
                  setView('all');
                  setGenderFilter('ALL');
                  setRoleFilter('ALL');
                }}
              >
                Clear the filters
              </button>
            </p>
          )}
        </div>
      </div>

      {selectedPlayer && (
        <PlayerDrawer
          key={selectedPlayer.id}
          player={selectedPlayer}
          club={club}
          onLoan={onLoan.has(selectedPlayer.id)}
          onClose={() => setSelectedId(null)}
          onSell={() => setDialog({ kind: 'sell', id: selectedPlayer.id })}
        />
      )}

      {sellTarget && (
        <Modal title={`Sell ${fullName(sellTarget)}?`} onClose={() => setDialog(null)}>
          <p className="text-xs">
            The fee is about €{playerValue(sellTarget)}k, less any sell-on share. This cannot be undone, and your line-up is rebuilt from
            scratch afterwards.
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className={CHIP} style={control} onClick={() => setDialog(null)}>Keep player</button>
            <button type="button" className={CHIP} style={{ borderColor: 'var(--km-bad)', color: 'var(--km-bad)' }} onClick={() => void sell(sellTarget.id)}>
              Sell player
            </button>
          </div>
        </Modal>
      )}

      {renewTargets.length > 0 && (
        <Modal title="Renew contracts?" onClose={() => setDialog(null)}>
          <ul className="text-xs">
            {renewTargets.map((p) => (
              <li key={p.id}>
                {fullName(p)}: €{p.wage ?? playerWage(p, club.division)}k → <strong>€{renewalWageDemand(p, club.division, activeSave.seasonPlayerStats[p.id])}k</strong> per round
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className={CHIP} style={control} onClick={() => setDialog(null)}>Cancel</button>
            <button type="button" className={CHIP} style={toggle(true)} onClick={() => void renewMany(renewTargets.map((p) => p.id))}>
              Renew {renewTargets.length === 1 ? 'contract' : `${renewTargets.length} contracts`}
            </button>
          </div>
        </Modal>
      )}

      {dialog?.kind === 'compare' && picked.length >= 2 && (
        <Modal title="Compare players" wide onClose={() => setDialog(null)}>
          <Compare players={picked.slice(0, 3)} division={club.division} season={seasonNumber} />
          <div className="mt-3 flex justify-end">
            <button type="button" className={CHIP} style={control} onClick={() => setDialog(null)}>Close</button>
          </div>
        </Modal>
      )}

      {dialog?.kind === 'save' && (
        <Modal title="Save this view" onClose={() => setDialog(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveView();
            }}
          >
            <label className="text-xs">
              Name
              <input autoFocus value={viewName} onChange={(e) => setViewName(e.target.value)} maxLength={24} className="mt-1 block w-full rounded border px-2 py-1" style={control} />
            </label>
            <p className="mt-1 text-[11px]" style={muted}>Keeps the view, search, gender and role you have now.</p>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" className={CHIP} style={control} onClick={() => setDialog(null)}>Cancel</button>
              <button type="submit" className={CHIP} style={toggle(true)} disabled={!viewName.trim()}>Save view</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

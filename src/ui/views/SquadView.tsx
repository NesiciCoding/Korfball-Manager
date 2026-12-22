import { useEffect, useMemo, useState } from 'react';
import {
  clubWageBill,
  contractEndOf,
  defaultBudgetForTier,
  facilityLevel,
  facilityUpgradeCost,
  getOverallRating,
  isContractExpired,
  PLAYER_TRAIT_INFO,
  playerWage,
  renewalWageDemand,
  TRAINING_OPTIONS,
  TUNING,
} from '../../engine';
import type { Gender, Player, PlayerAttributes, PlayerRole, TrainingFocus } from '../../engine';
import { useGameStore } from '../../state/gameStore';
import { GenderBadge, RatingPill, RoleTag } from '../components/Badges';
import { IconClose } from '../components/Icons';

type ColumnPreset = 'overview' | 'attack' | 'defense' | 'physical';
type SortKey = 'name' | 'ovr' | 'age' | 'height' | 'fitness' | 'goals' | 'shooting' | 'marking' | 'rebounding';

export function SquadView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const settings = useGameStore((s) => s.settings);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const setTrainingFocus = useGameStore((s) => s.setTrainingFocus);
  const upgradeFacility = useGameStore((s) => s.upgradeFacility);
  const markOnboardingStep = useGameStore((s) => s.markOnboardingStep);
  const renewPlayerContract = useGameStore((s) => s.renewPlayerContract);
  const setPlayerTrainingFocus = useGameStore((s) => s.setPlayerTrainingFocus);
  const [facilityNotice, setFacilityNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [contractNotice, setContractNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [trainingNotice, setTrainingNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [genderFilter, setGenderFilter] = useState<'ALL' | Gender>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [preset, setPreset] = useState<ColumnPreset>('overview');
  const [sortKey, setSortKey] = useState<SortKey>('ovr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // The first-week guide marks the squad step as done when this screen opens.
  useEffect(() => {
    void markOnboardingStep('squadViewed');
  }, [markOnboardingStep]);

  const club = getManagedClub();

  const playerVakMap = useMemo(() => {
    const map = new Map<string, 'Vak 1' | 'Vak 2'>();
    if (!club) return map;
    for (const id of club.defaultTactics.vak1.playerIds) map.set(id, 'Vak 1');
    for (const id of club.defaultTactics.vak2.playerIds) map.set(id, 'Vak 2');
    return map;
  }, [club]);

  const rows = useMemo(() => {
    if (!club || !activeSave) return [];
    const list = club.roster
      .filter((p) => (genderFilter === 'ALL' ? true : p.gender === genderFilter))
      .filter((p) => (roleFilter === 'ALL' ? true : p.preferredRole === roleFilter))
      .map((p) => ({
        player: p,
        ovr: getOverallRating(p),
        season: activeSave.seasonPlayerStats[p.id],
        vak: playerVakMap.get(p.id),
      }));

    list.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'name':
          cmp = `${a.player.lastName} ${a.player.firstName}`.localeCompare(`${b.player.lastName} ${b.player.firstName}`);
          break;
        case 'ovr':
          cmp = a.ovr - b.ovr;
          break;
        case 'age':
          cmp = a.player.age - b.player.age;
          break;
        case 'height':
          cmp = a.player.heightCm - b.player.heightCm;
          break;
        case 'fitness':
          cmp = a.player.fitness - b.player.fitness;
          break;
        case 'goals':
          cmp = (a.season?.goals ?? 0) - (b.season?.goals ?? 0);
          break;
        case 'shooting':
          cmp = a.player.attributes.shooting - b.player.attributes.shooting;
          break;
        case 'marking':
          cmp = a.player.attributes.marking - b.player.attributes.marking;
          break;
        case 'rebounding':
          cmp = a.player.attributes.rebounding - b.player.attributes.rebounding;
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [club, activeSave, genderFilter, roleFilter, sortKey, sortDir, playerVakMap]);

  if (!club || !activeSave) return null;

  const selectedPlayer: Player | undefined = selectedId
    ? club.roster.find((p) => p.id === selectedId)
    : undefined;
  const selectedSeason = selectedPlayer ? activeSave.seasonPlayerStats[selectedPlayer.id] : undefined;
  const selectedStartAttrs = selectedPlayer
    ? activeSave.seasonStartAttributes?.[selectedPlayer.id]
    : undefined;
  const seasonNumber = activeSave.world.seasonNumber;
  const selectedContractEnd = selectedPlayer ? contractEndOf(selectedPlayer, seasonNumber) : 0;
  const selectedWageDemand = selectedPlayer
    ? renewalWageDemand(selectedPlayer, club.division, selectedSeason)
    : 0;
  const handleRenew = async (playerId: string) => {
    const res = await renewPlayerContract(playerId);
    setContractNotice({ ok: res.ok, text: res.message });
  };
  const handlePersonalFocus = async (playerId: string, focus: TrainingFocus | null) => {
    const res = await setPlayerTrainingFocus(playerId, focus);
    setTrainingNotice({ ok: res.ok, text: res.message });
  };
  const squadFocusLabel = TRAINING_OPTIONS.find((o) => o.id === (club.trainingFocus ?? 'balanced'))?.label ?? 'Balanced';
  const lastReview =
    activeSave.roundReview && activeSave.roundReview.seasonNumber === activeSave.world.seasonNumber
      ? activeSave.roundReview
      : undefined;
  const improvementByPlayer = new Map<string, Array<{ attribute: string; amount: number }>>();
  for (const gain of lastReview?.trainingGains ?? []) {
    if (gain.clubId !== club.id || gain.amount <= 0) continue;
    const list = improvementByPlayer.get(gain.playerId) ?? [];
    list.push({ attribute: gain.attribute, amount: gain.amount });
    improvementByPlayer.set(gain.playerId, list);
  }

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const sortIndicator = (key: SortKey) =>
    sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '';

  return (
    <div className="flex h-full gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {/* Controls bar */}
        <div
          className="km-card flex flex-wrap items-center justify-between gap-2 rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Gender filter">
            {(['ALL', 'F', 'M'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenderFilter(g)}
                aria-pressed={genderFilter === g}
                className="rounded border px-2.5 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: genderFilter === g ? 'var(--km-accent)' : 'var(--km-surface)',
                  color: genderFilter === g ? 'var(--km-accent-ink)' : 'var(--km-text)',
                  borderColor: genderFilter === g ? 'var(--km-accent)' : 'var(--km-border)',
                }}
              >
                {g === 'ALL' ? `All (${club.roster.length})` : g === 'F' ? 'Female (♀)' : 'Male (♂)'}
              </button>
            ))}

            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | PlayerRole)}
              className="rounded border px-2 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--km-surface)',
                borderColor: 'var(--km-border)',
                color: 'var(--km-text)',
              }}
            >
              <option value="ALL">All Roles</option>
              <option value="shooter">Shooter</option>
              <option value="rebounder">Rebounder</option>
              <option value="playmaker">Playmaker</option>
              <option value="allrounder">All-rounder</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Column presets">
            {(['overview', 'attack', 'defense', 'physical'] as ColumnPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPreset(p)}
                aria-pressed={preset === p}
                className="rounded border px-2 py-1 text-[11px] font-semibold capitalize"
                style={{
                  backgroundColor: preset === p ? 'var(--km-secondary)' : 'var(--km-surface)',
                  color: preset === p ? '#fff' : 'var(--km-text)',
                  borderColor: preset === p ? 'var(--km-secondary)' : 'var(--km-border)',
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Weekly Training Focus */}
        <div
          className="km-card flex flex-wrap items-center gap-2 rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
          role="group"
          aria-label="Weekly training focus"
        >
          <div className="mr-1">
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Weekly Training Focus
            </div>
            <div className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
              Budget: €{(club.budget ?? defaultBudgetForTier(club.tier))}k · Wages: €{clubWageBill(club)}k per round · injured players do not train or play.
            </div>
          </div>
          {(TRAINING_OPTIONS.map((o) => o.id) as TrainingFocus[]).map((id) => {
            const option = TRAINING_OPTIONS.find((o) => o.id === id)!;
            const active = (club.trainingFocus ?? 'balanced') === id;
            return (
              <button
                key={id}
                type="button"
                title={option.description}
                aria-pressed={active}
                onClick={() => void setTrainingFocus(id)}
                className="rounded border px-2.5 py-1 text-[11px] font-bold"
                style={{
                  backgroundColor: active ? 'var(--km-accent)' : 'var(--km-surface)',
                  color: active ? 'var(--km-accent-ink)' : 'var(--km-text)',
                  borderColor: active ? 'var(--km-accent)' : 'var(--km-border)',
                }}
              >
                {option.label}
              </button>
            );
          })}
          <span className="w-full text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
            {TRAINING_OPTIONS.find((o) => o.id === (club.trainingFocus ?? 'balanced'))?.description}
          </span>
        </div>

        {/* Weekly training report */}
        <div
          className="km-card flex flex-wrap items-center gap-2 rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
          aria-label="Weekly training report"
        >
          <div className="mr-1">
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Weekly Training Report{lastReview ? ` · Round ${lastReview.round}` : ''}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
              Players who improved in the last round. Pick a player to set a personal training plan.
            </div>
          </div>
          {improvementByPlayer.size === 0 ? (
            <span className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
              No improvements yet. Play a round to see who improved.
            </span>
          ) : (
            <ul className="flex flex-wrap gap-1.5 text-[11px]">
              {[...improvementByPlayer.entries()].map(([playerId, gains]) => {
                const player = club.roster.find((p) => p.id === playerId);
                return (
                  <li
                    key={playerId}
                    className="rounded border px-1.5 py-0.5"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                  >
                    <strong>{player ? `${player.firstName} ${player.lastName}` : 'Player'}</strong>{' '}
                    {gains.map((g) => (
                      <span key={g.attribute} className="ml-1">
                        <span className="capitalize">{g.attribute}</span>{' '}
                        <span className="font-mono font-bold" style={{ color: 'var(--km-good)' }}>
                          +{g.amount}
                        </span>
                      </span>
                    ))}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Club Facility */}
        <div
          className="km-card flex flex-wrap items-center gap-2 rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
          aria-label="Club facility"
        >
          <div className="mr-1">
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Club Facility · Level {facilityLevel(club)}/{TUNING.economy.facilityMaxLevel}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
              Home match income +{TUNING.economy.facilityIncomeBonus * (facilityLevel(club) - 1) * 100}% · Home attendance +
              {TUNING.economy.attendanceFacilityBonus * (facilityLevel(club) - 1) * 100}% · Better youth intake each season.
            </div>
          </div>
          {(() => {
            const cost = facilityUpgradeCost(club);
            const budget = club.budget ?? defaultBudgetForTier(club.tier);
            return (
              <button
                type="button"
                disabled={cost === null || budget < cost}
                onClick={() =>
                  void upgradeFacility().then((res) => setFacilityNotice({ ok: res.ok, text: res.message }))
                }
                className="rounded border px-2.5 py-1 text-[11px] font-bold disabled:opacity-40"
                style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
                title={cost === null ? 'Maximum facility level' : `Upgrade for €${cost}k`}
              >
                {cost === null ? 'Max level' : `Upgrade for €${cost}k`}
              </button>
            );
          })()}
          {facilityNotice && (
            <span
              role="status"
              className="w-full text-[10px] font-semibold"
              style={{ color: facilityNotice.ok ? 'var(--km-good)' : 'var(--km-bad)' }}
            >
              {facilityNotice.text}
            </span>
          )}
        </div>

        {/* Dense Sortable Roster Table */}
        <div
          className="flex-1 overflow-auto rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <table className="w-full border-collapse text-left">
            <thead
              className="sticky top-0 z-10 border-b text-[10px] uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--km-surface)',
                borderColor: 'var(--km-border)',
                color: 'var(--km-text-muted)',
              }}
            >
              <tr>
                <th className="px-2.5 py-2">
                  <button type="button" onClick={() => toggleSort('name')} className="font-bold uppercase">
                    Player{sortIndicator('name')}
                  </button>
                </th>
                <th className="px-1.5 py-2">G</th>
                <th className="px-1.5 py-2">Role</th>
                <th className="px-1.5 py-2">Vak</th>
                <th className="px-1.5 py-2 text-right">
                  <button type="button" onClick={() => toggleSort('ovr')} className="font-bold uppercase">
                    OVR{sortIndicator('ovr')}
                  </button>
                </th>
                <th className="px-1.5 py-2 text-right">
                  <button type="button" onClick={() => toggleSort('age')} className="font-bold uppercase">
                    Age{sortIndicator('age')}
                  </button>
                </th>
                <th className="px-1.5 py-2 text-right">Contract</th>
                <th className="px-1.5 py-2">Training</th>
                {preset === 'overview' && (
                  <>
                    <th className="px-1.5 py-2 text-right">
                      <button type="button" onClick={() => toggleSort('shooting')} className="font-bold uppercase">
                        SHT{sortIndicator('shooting')}
                      </button>
                    </th>
                    <th className="px-1.5 py-2 text-right">
                      <button type="button" onClick={() => toggleSort('marking')} className="font-bold uppercase">
                        MRK{sortIndicator('marking')}
                      </button>
                    </th>
                    <th className="px-1.5 py-2 text-right">
                      <button type="button" onClick={() => toggleSort('rebounding')} className="font-bold uppercase">
                        REB{sortIndicator('rebounding')}
                      </button>
                    </th>
                    <th className="px-1.5 py-2 text-right">
                      <button type="button" onClick={() => toggleSort('fitness')} className="font-bold uppercase">
                        FIT{sortIndicator('fitness')}
                      </button>
                    </th>
                    <th className="px-2 py-2 text-right">
                      <button type="button" onClick={() => toggleSort('goals')} className="font-bold uppercase">
                        Gls{sortIndicator('goals')}
                      </button>
                    </th>
                  </>
                )}
                {preset === 'attack' && (
                  <>
                    <th className="px-1.5 py-2 text-right">Shoot</th>
                    <th className="px-1.5 py-2 text-right">Comp</th>
                    <th className="px-1.5 py-2 text-right">Cut</th>
                    <th className="px-1.5 py-2 text-right">Pass</th>
                    <th className="px-2 py-2 text-right">Ast</th>
                  </>
                )}
                {preset === 'defense' && (
                  <>
                    <th className="px-1.5 py-2 text-right">Mark</th>
                    <th className="px-1.5 py-2 text-right">Steal</th>
                    <th className="px-1.5 py-2 text-right">Reb</th>
                    <th className="px-1.5 py-2 text-right">Team</th>
                    <th className="px-2 py-2 text-right">Stl</th>
                  </>
                )}
                {preset === 'physical' && (
                  <>
                    <th className="px-1.5 py-2 text-right">
                      <button type="button" onClick={() => toggleSort('height')} className="font-bold uppercase">
                        Ht{sortIndicator('height')}
                      </button>
                    </th>
                    <th className="px-1.5 py-2 text-right">Stam</th>
                    <th className="px-1.5 py-2 text-right">Pace</th>
                    <th className="px-1.5 py-2 text-right">Form</th>
                    <th className="px-2 py-2 text-right">Morale</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ player: p, ovr, season, vak }) => {
                const selected = p.id === selectedId;
                return (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className="cursor-pointer border-b transition-colors last:border-b-0"
                    style={{
                      borderColor: 'var(--km-border)',
                      backgroundColor: selected ? 'var(--km-surface-hover)' : 'transparent',
                    }}
                  >
                    <td className="km-row px-2.5 font-semibold">
                      <button
                        type="button"
                        onClick={() => setSelectedId(p.id)}
                        className="text-left hover:underline"
                      >
                        {p.firstName} {p.lastName}
                      </button>
                    </td>
                    <td className="km-row px-1.5">
                      <GenderBadge gender={p.gender} showSymbol={settings.showGenderSymbols} />
                    </td>
                    <td className="km-row px-1.5">
                      <RoleTag role={p.preferredRole} />
                    </td>
                    <td className="km-row px-1.5 text-[11px] font-semibold" style={{ color: vak ? 'var(--km-accent)' : 'var(--km-text-muted)' }}>
                      {vak ?? 'Bench'}
                    </td>
                    <td className="km-row px-1.5 text-right">
                      <RatingPill value={ovr} />
                    </td>
                    <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.age}</td>
                    <td
                      className="km-row px-1.5 text-right font-mono text-[11px] tabular-nums"
                      style={{
                        color: isContractExpired(p, seasonNumber)
                          ? 'var(--km-bad)'
                          : contractEndOf(p, seasonNumber) - seasonNumber <= 1
                            ? 'var(--km-accent)'
                            : 'var(--km-text-muted)',
                      }}
                      title={`Contract ends after season ${contractEndOf(p, seasonNumber)}`}
                    >
                      S{contractEndOf(p, seasonNumber)}
                    </td>
                    <td className="km-row px-1.5 text-[11px]" title="Training focus">
                      {p.trainingFocus
                        ? TRAINING_OPTIONS.find((o) => o.id === p.trainingFocus)?.label ?? p.trainingFocus
                        : 'Squad'}
                    </td>

                    {preset === 'overview' && (
                      <>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.shooting}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.marking}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.rebounding}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.fitness}%</td>
                        <td className="km-row px-2 text-right font-mono font-bold tabular-nums">{season?.goals ?? 0}</td>
                      </>
                    )}
                    {preset === 'attack' && (
                      <>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.shooting}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.composure}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.cutting}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.passing}</td>
                        <td className="km-row px-2 text-right font-mono font-bold tabular-nums">{season?.assists ?? 0}</td>
                      </>
                    )}
                    {preset === 'defense' && (
                      <>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.marking}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.stealing}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.rebounding}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.teamwork}</td>
                        <td className="km-row px-2 text-right font-mono font-bold tabular-nums">{season?.steals ?? 0}</td>
                      </>
                    )}
                    {preset === 'physical' && (
                      <>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.heightCm}cm</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.stamina}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.attributes.pace}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{p.form}</td>
                        <td className="km-row px-2 text-right font-mono tabular-nums">{p.morale}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Player Profile Drawer */}
      {selectedPlayer && (
        <aside
          aria-label="Player detail panel"
          className="hidden w-72 shrink-0 flex-col overflow-y-auto rounded-lg border p-3.5 md:flex"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <GenderBadge gender={selectedPlayer.gender} showSymbol={settings.showGenderSymbols} />
                <RoleTag role={selectedPlayer.preferredRole} />
              </div>
              <h3 className="mt-1.5 text-base font-extrabold">
                {selectedPlayer.firstName} {selectedPlayer.lastName}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                Age {selectedPlayer.age} · {selectedPlayer.heightCm} cm · Pot {selectedPlayer.potential}
                {selectedPlayer.injuryMatches > 0 ? ` · INJURED (${selectedPlayer.injuryMatches} matches)` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label="Close player detail"
              className="rounded p-1 hover:opacity-80"
              style={{ color: 'var(--km-text-muted)' }}
            >
              <IconClose size={15} />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between rounded border p-2.5" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
            <div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--km-text-muted)' }}>Overall</div>
              <div className="font-mono text-2xl font-black">{getOverallRating(selectedPlayer)}</div>
            </div>
            <div className="text-right text-xs">
              <div>Fitness: <strong>{selectedPlayer.fitness}%</strong></div>
              <div>Form: <strong>{selectedPlayer.form}</strong></div>
              <div>
                Morale: <strong>{selectedPlayer.morale}</strong>
                {selectedPlayer.morale < TUNING.morale.lowThreshold && (
                  <span style={{ color: 'var(--km-bad)' }}> low</span>
                )}
              </div>
            </div>
          </div>

          {selectedPlayer.traits && selectedPlayer.traits.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {selectedPlayer.traits.map((trait) => (
                <span
                  key={trait}
                  title={PLAYER_TRAIT_INFO[trait].description}
                  className="rounded border px-1.5 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: 'var(--km-surface)',
                    borderColor: 'var(--km-accent)',
                    color: 'var(--km-accent)',
                  }}
                >
                  {PLAYER_TRAIT_INFO[trait].label}
                </span>
              ))}
            </div>
          )}

          <div className="mt-2 rounded border p-2.5 text-[11px]" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                This season
              </span>
              <span className="font-mono text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                Wage €{playerWage(selectedPlayer, club.division)}k/round
              </span>
            </div>
            {selectedSeason && selectedSeason.matches > 0 ? (
              <div className="mt-1.5 grid grid-cols-3 gap-1 text-center">
                {([
                  ['Matches', selectedSeason.matches],
                  ['Goals', selectedSeason.goals],
                  ['Assists', selectedSeason.assists],
                  ['Rebounds', selectedSeason.rebounds],
                  ['Steals', selectedSeason.steals],
                  ['Avg rating', (selectedSeason.ratingSum / selectedSeason.matches).toFixed(2)],
                ] as Array<[string, number | string]>).map(([label, value]) => (
                  <div key={label} className="rounded px-1 py-0.5" style={{ backgroundColor: 'var(--km-bg-elevated)' }}>
                    <div className="font-mono text-xs font-bold">{value}</div>
                    <div className="text-[9px]" style={{ color: 'var(--km-text-muted)' }}>{label}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-1 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                No matches played yet this season.
              </div>
            )}
            <div className="mt-1.5 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
              {getOverallRating(selectedPlayer)} OVR · potential {selectedPlayer.potential}
              {selectedPlayer.potential > getOverallRating(selectedPlayer)
                ? ` (${selectedPlayer.potential - getOverallRating(selectedPlayer)} room to grow)`
                : ' (at potential)'}
              {selectedStartAttrs ? ' · +/− shows change since season start' : ''}
            </div>
          </div>

          <div className="mt-2 rounded border p-2.5 text-[11px]" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Training plan
              </span>
              <span className="font-mono text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                {selectedPlayer.trainingFocus ? 'Personal' : `Squad: ${squadFocusLabel}`}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <button
                type="button"
                aria-pressed={!selectedPlayer.trainingFocus}
                onClick={() => void handlePersonalFocus(selectedPlayer.id, null)}
                className="rounded border px-2 py-0.5 text-[10px] font-bold"
                style={{
                  backgroundColor: !selectedPlayer.trainingFocus ? 'var(--km-accent)' : 'var(--km-bg-elevated)',
                  color: !selectedPlayer.trainingFocus ? 'var(--km-accent-ink)' : 'var(--km-text)',
                  borderColor: !selectedPlayer.trainingFocus ? 'var(--km-accent)' : 'var(--km-border)',
                }}
              >
                Squad
              </button>
              {TRAINING_OPTIONS.map((o) => {
                const active = selectedPlayer.trainingFocus === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    title={o.description}
                    aria-pressed={active}
                    onClick={() => void handlePersonalFocus(selectedPlayer.id, o.id)}
                    className="rounded border px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: active ? 'var(--km-accent)' : 'var(--km-bg-elevated)',
                      color: active ? 'var(--km-accent-ink)' : 'var(--km-text)',
                      borderColor: active ? 'var(--km-accent)' : 'var(--km-border)',
                    }}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-1 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
              {selectedPlayer.trainingFocus
                ? TRAINING_OPTIONS.find((o) => o.id === selectedPlayer.trainingFocus)?.description
                : 'Follows the club focus. Pick a focus for a personal plan.'}
            </div>
            {trainingNotice && (
              <div
                role="status"
                className="mt-1.5 text-[10px] font-semibold"
                style={{ color: trainingNotice.ok ? 'var(--km-good)' : 'var(--km-bad)' }}
              >
                {trainingNotice.text}
              </div>
            )}
          </div>

          <div className="mt-2 rounded border p-2.5 text-[11px]" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Contract
              </span>
              <span className="font-mono text-[11px] font-bold">
                Until S{selectedContractEnd}
                {isContractExpired(selectedPlayer, seasonNumber)
                  ? ' (expires after this season)'
                  : selectedContractEnd - seasonNumber <= 1
                    ? ' (expires next off-season)'
                    : ''}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span style={{ color: 'var(--km-text-muted)' }}>
                Renewal ask: <strong>€{selectedWageDemand}k</strong> per round
              </span>
              <button
                type="button"
                onClick={() => void handleRenew(selectedPlayer.id)}
                className="rounded px-2.5 py-1 text-[11px] font-bold"
                style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
              >
                Offer renewal
              </button>
            </div>
            {selectedPlayer.morale < TUNING.morale.lowThreshold && (
              <div className="mt-1.5 text-[10px]" style={{ color: 'var(--km-bad)' }}>
                Low morale: form and training drop, and the player asks for a bigger wage to renew.
              </div>
            )}
            {contractNotice && (
              <div
                role="status"
                className="mt-1.5 text-[10px] font-semibold"
                style={{ color: contractNotice.ok ? 'var(--km-good)' : 'var(--km-bad)' }}
              >
                {contractNotice.text}
              </div>
            )}
          </div>

          <h4 className="mt-4 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Attributes
          </h4>
          <div className="mt-1.5 space-y-1.5">
            {Object.entries(selectedPlayer.attributes).map(([key, val]) => {
              const startVal = selectedStartAttrs?.[key as keyof PlayerAttributes];
              const delta = startVal !== undefined ? val - startVal : 0;
              return (
              <div key={key} className="space-y-0.5 text-[11px]">
                <div className="flex justify-between capitalize">
                  <span style={{ color: 'var(--km-text-muted)' }}>{key}</span>
                  <span className="font-mono font-bold">
                    {val}
                    {delta !== 0 && (
                      <span
                        className="ml-1 text-[10px]"
                        style={{ color: delta > 0 ? 'var(--km-good)' : 'var(--km-bad)' }}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--km-surface)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${val}%`,
                      backgroundColor:
                        val >= 75 ? 'var(--km-good)' : val >= 60 ? 'var(--km-accent)' : 'var(--km-bad)',
                    }}
                  />
                </div>
              </div>
              );
            })}
          </div>
        </aside>
      )}
    </div>
  );
}

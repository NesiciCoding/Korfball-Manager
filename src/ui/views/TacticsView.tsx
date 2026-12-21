import { useEffect, useState } from 'react';
import {
  buildDefaultTactics,
  getOverallRating,
  validateTeamTactics,
} from '../../engine';
import type {
  AttackStyle,
  DefenseStyle,
  FreePassPlay,
  Player,
  PlayerRole,
  TeamTactics,
  VakId,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';
import { GenderBadge, RatingPill } from '../components/Badges';
import { IconSave, IconSwap } from '../components/Icons';

type SlotRef = { zone: VakId | 'bench'; playerId: string };

const ATTACK_STYLES: Array<{ id: AttackStyle; label: string; tip: string }> = [
  { id: 'static', label: 'Static (3-1 / Anchor)', tip: 'Dedicated rebounder, low turnovers, strong offensive rebounds.' },
  { id: 'dynamic', label: 'Dynamic (Running 4-0)', tip: 'Constant rotation & cuts; punishes front-defense, higher stamina cost.' },
  { id: 'one_sided', label: 'One-Sided Overload', tip: 'Creates wing isolation for star shooters with weak-side rebound.' },
];

const DEFENSE_STYLES: Array<{ id: DefenseStyle; label: string; tip: string }> = [
  { id: 'standard', label: 'Standard (Back Defense)', tip: 'Contests shots between attacker & korf; low foul risk.' },
  { id: 'front', label: 'Front (Voorverdedigen)', tip: 'Denies entry passes & jumps lanes; more steals, higher foul/backdoor risk.' },
  { id: 'zone_switch', label: 'Zone-Switch Help', tip: 'Clogs drive-ins and protects the rebound circle; concedes outside shots.' },
];

const FREE_PASS_PLAYS: Array<{ id: FreePassPlay; label: string; tip: string }> = [
  { id: 'fake_and_shoot', label: 'Fake & Shoot', tip: 'Composure-driven quick shot off the 2.5m whistle.' },
  { id: 'backdoor_split', label: 'Backdoor Split', tip: 'Cuts behind aggressive front-defense for close-range looks.' },
  { id: 'screen_pop', label: 'Screen & Pop', tip: 'Rebounder pick for an open shooter; punishes zone-switch.' },
  { id: 'corner_overload', label: 'Corner Overload', tip: 'Targets whichever attacker faces the weakest defender.' },
];

export function TacticsView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const settings = useGameStore((s) => s.settings);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const getNextFixture = useGameStore((s) => s.getNextFixtureForManagedClub);
  const updateManagedTactics = useGameStore((s) => s.updateManagedTactics);

  const club = getManagedClub();
  const [draft, setDraft] = useState<TeamTactics | null>(null);
  const [pickedSlot, setPickedSlot] = useState<SlotRef | null>(null);
  const [draggedSlot, setDraggedSlot] = useState<SlotRef | null>(null);
  const [announce, setAnnounce] = useState<string>(
    'Drag and drop players, or select a player and choose a second player to swap (same gender).',
  );
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (club) {
      setDraft(structuredClone(club.defaultTactics));
      setDirty(false);
    }
  }, [club?.id]);

  if (!activeSave || !club || !draft) return null;

  const playerMap = new Map(club.roster.map((p) => [p.id, p]));
  const onCourtIds = new Set([...draft.vak1.playerIds, ...draft.vak2.playerIds]);
  const benchPlayers = club.roster
    .filter((p) => !onCourtIds.has(p.id))
    .sort((a, b) => a.gender.localeCompare(b.gender) || getOverallRating(b) - getOverallRating(a));

  const nextFixture = getNextFixture();
  const oppClub = nextFixture
    ? activeSave.world.clubs.find(
        (c) => c.id === (nextFixture.homeClubId === club.id ? nextFixture.awayClubId : nextFixture.homeClubId),
      )
    : undefined;

  const validation = validateTeamTactics(club.roster, draft, oppClub?.roster);

  const performSwap = (from: SlotRef, to: SlotRef) => {
    if (from.playerId === to.playerId) {
      setPickedSlot(null);
      return;
    }
    const pFrom = playerMap.get(from.playerId);
    const pTo = playerMap.get(to.playerId);
    if (!pFrom || !pTo) return;

    // Enforce same-gender swap so strict 2M + 2F is always preserved effortlessly.
    if (pFrom.gender !== pTo.gender) {
      setAnnounce(
        `Cannot swap ${pFrom.firstName} (${pFrom.gender}) with ${pTo.firstName} (${pTo.gender}). Korfball vaks require 2F + 2M — pick a same-gender player.`,
      );
      setPickedSlot(null);
      return;
    }

    setDraft((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);

      if (from.zone !== 'bench' && to.zone !== 'bench') {
        const fromArr = next[from.zone].playerIds;
        const toArr = next[to.zone].playerIds;
        const fi = fromArr.indexOf(from.playerId);
        const ti = toArr.indexOf(to.playerId);
        if (fi === -1 || ti === -1) return prev;
        fromArr[fi] = to.playerId;
        toArr[ti] = from.playerId;

        const fromRole = next[from.zone].roles[from.playerId] ?? pFrom.preferredRole;
        const toRole = next[to.zone].roles[to.playerId] ?? pTo.preferredRole;
        delete next[from.zone].roles[from.playerId];
        delete next[to.zone].roles[to.playerId];
        next[from.zone].roles[to.playerId] = fromRole;
        next[to.zone].roles[from.playerId] = toRole;
      } else {
        // Vak <-> Bench swap.
        const vakSlot = from.zone !== 'bench' ? from : to;
        const benchSlot = from.zone === 'bench' ? from : to;
        if (vakSlot.zone === 'bench') return prev;
        const vakArr = next[vakSlot.zone].playerIds;
        const idx = vakArr.indexOf(vakSlot.playerId);
        if (idx === -1) return prev;
        const keptRole = next[vakSlot.zone].roles[vakSlot.playerId] ?? playerMap.get(benchSlot.playerId)!.preferredRole;
        vakArr[idx] = benchSlot.playerId;
        delete next[vakSlot.zone].roles[vakSlot.playerId];
        next[vakSlot.zone].roles[benchSlot.playerId] = keptRole;
      }

      return next;
    });

    setDirty(true);
    setPickedSlot(null);
    setAnnounce(`Swapped ${pFrom.firstName} ${pFrom.lastName} with ${pTo.firstName} ${pTo.lastName}.`);
  };

  const handleCardSelect = (slot: SlotRef) => {
    if (!pickedSlot) {
      setPickedSlot(slot);
      const p = playerMap.get(slot.playerId);
      setAnnounce(
        `Selected ${p?.firstName ?? ''} ${p?.lastName ?? ''} (${p?.gender ?? ''}). Click or press Enter on another ${p?.gender === 'F' ? 'female' : 'male'} player to swap.`,
      );
      return;
    }
    performSwap(pickedSlot, slot);
  };

  const handleSave = async () => {
    const res = await updateManagedTactics(draft);
    if (res.ok) {
      setDirty(false);
      setAnnounce('Tactics validated and saved to IndexedDB.');
    } else {
      setAnnounce(`Save blocked: ${res.errors.join(' ')}`);
    }
  };

  const handleAutoOptimize = () => {
    const auto = buildDefaultTactics(club.roster);
    setDraft(auto);
    setDirty(true);
    setPickedSlot(null);
    setAnnounce('AI Manager selected balanced 2F + 2M vaks and optimal roles.');
  };

  const renderPlayerCard = (p: Player, zone: VakId | 'bench') => {
    const isPicked = pickedSlot?.playerId === p.id;
    const role: PlayerRole =
      zone === 'bench' ? p.preferredRole : draft[zone].roles[p.id] ?? p.preferredRole;
    const isGenderMatchCandidate =
      pickedSlot &&
      pickedSlot.playerId !== p.id &&
      playerMap.get(pickedSlot.playerId)?.gender === p.gender;

    return (
      <div
        key={p.id}
        draggable
        onDragStart={(e) => {
          setDraggedSlot({ zone, playerId: p.id });
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', p.id);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (draggedSlot) {
            performSwap(draggedSlot, { zone, playerId: p.id });
            setDraggedSlot(null);
          }
        }}
        onDragEnd={() => setDraggedSlot(null)}
        className="rounded-md border p-2 transition-all"
        style={{
          backgroundColor: isPicked ? 'var(--km-surface-hover)' : 'var(--km-surface)',
          borderColor: isPicked
            ? 'var(--km-accent)'
            : isGenderMatchCandidate
              ? 'var(--km-good)'
              : 'var(--km-border)',
          boxShadow: isPicked
            ? '0 0 0 2px var(--km-accent)'
            : isGenderMatchCandidate
              ? '0 0 0 1px var(--km-good)'
              : 'none',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleCardSelect({ zone, playerId: p.id })}
            aria-pressed={isPicked}
            aria-label={`${p.firstName} ${p.lastName}, ${p.gender === 'F' ? 'Female' : 'Male'}, overall ${getOverallRating(p)}, in ${zone}. ${
              isPicked ? 'Cancel selection' : pickedSlot ? 'Swap with selected player' : 'Select to swap'
            }`}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          >
            <GenderBadge gender={p.gender} showSymbol={settings.showGenderSymbols} />
            <span className="truncate text-xs font-bold">
              {p.firstName} {p.lastName}
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-1">
            <RatingPill value={getOverallRating(p)} />
            <button
              type="button"
              onClick={() => handleCardSelect({ zone, playerId: p.id })}
              className="rounded p-1 hover:opacity-80"
              style={{ color: isPicked ? 'var(--km-accent)' : 'var(--km-text-muted)' }}
              aria-label={`Swap ${p.firstName} ${p.lastName}`}
              title={isPicked ? 'Cancel swap' : 'Click to swap (WCAG keyboard alternative to drag)'}
            >
              <IconSwap size={13} />
            </button>
          </div>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
          <span className="font-mono" style={{ color: 'var(--km-text-muted)' }}>
            SHT {p.attributes.shooting} · REB {p.attributes.rebounding} · MRK {p.attributes.marking} · FIT {p.fitness}%
          </span>
          {zone !== 'bench' && (
            <select
              aria-label={`Role for ${p.firstName} ${p.lastName}`}
              value={role}
              onChange={(e) => {
                const nextRole = e.target.value as PlayerRole;
                setDraft((prev) => {
                  if (!prev) return prev;
                  const next = structuredClone(prev);
                  next[zone].roles[p.id] = nextRole;
                  return next;
                });
                setDirty(true);
              }}
              className="rounded border px-1.5 py-0.5 text-[10px] font-semibold capitalize"
              style={{
                backgroundColor: 'var(--km-bg-elevated)',
                borderColor: 'var(--km-border)',
                color: 'var(--km-text)',
              }}
            >
              <option value="shooter">Shooter</option>
              <option value="rebounder">Rebounder</option>
              <option value="playmaker">Playmaker</option>
              <option value="allrounder">All-rounder</option>
            </select>
          )}
        </div>
      </div>
    );
  };

  const renderVakPanel = (vak: VakId) => {
    const players = draft[vak].playerIds.map((id) => playerMap.get(id)!).filter(Boolean);
    const males = players.filter((p) => p.gender === 'M').length;
    const females = players.filter((p) => p.gender === 'F').length;
    const vt = draft.vakTactics[vak];

    return (
      <section
        className="km-card flex flex-col gap-3 rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        aria-labelledby={`heading-${vak}`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id={`heading-${vak}`} className="text-sm font-extrabold">
            {vak === 'vak1' ? 'Vak 1 (Starts Attacking)' : 'Vak 2 (Starts Defending)'}
          </h2>
          <span
            className="rounded px-2 py-0.5 font-mono text-[10px] font-bold"
            style={{
              backgroundColor: males === 2 && females === 2 ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)',
              color: males === 2 && females === 2 ? 'var(--km-good)' : 'var(--km-bad)',
            }}
          >
            {females}F + {males}M
          </span>
        </div>

        <div className="space-y-1.5">
          {players.map((p) => renderPlayerCard(p, vak))}
        </div>

        {/* Vak Tactical Controls */}
        <div className="space-y-2 border-t pt-2.5 text-xs" style={{ borderColor: 'var(--km-border)' }}>
          <label className="block space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Attack Style
            </span>
            <select
              value={vt.attackStyle}
              onChange={(e) => {
                const v = e.target.value as AttackStyle;
                setDraft((prev) =>
                  prev ? { ...prev, vakTactics: { ...prev.vakTactics, [vak]: { ...prev.vakTactics[vak], attackStyle: v } } } : prev,
                );
                setDirty(true);
              }}
              className="w-full rounded border px-2 py-1.5 text-xs"
              style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
            >
              {ATTACK_STYLES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} — {s.tip}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Defense Style
            </span>
            <select
              value={vt.defenseStyle}
              onChange={(e) => {
                const v = e.target.value as DefenseStyle;
                setDraft((prev) =>
                  prev ? { ...prev, vakTactics: { ...prev.vakTactics, [vak]: { ...prev.vakTactics[vak], defenseStyle: v } } } : prev,
                );
                setDirty(true);
              }}
              className="w-full rounded border px-2 py-1.5 text-xs"
              style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
            >
              {DEFENSE_STYLES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} — {s.tip}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Free-Pass Play
            </span>
            <select
              value={vt.preferredFreePass}
              onChange={(e) => {
                const v = e.target.value as FreePassPlay;
                setDraft((prev) =>
                  prev ? { ...prev, vakTactics: { ...prev.vakTactics, [vak]: { ...prev.vakTactics[vak], preferredFreePass: v } } } : prev,
                );
                setDirty(true);
              }}
              className="w-full rounded border px-2 py-1.5 text-xs"
              style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
            >
              {FREE_PASS_PLAYS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <p className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
            Penalty (2.5m) takers are not set here. By rule, the player who was fouled takes the penalty.
          </p>
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-3">
      {/* Header action bar + WCAG live status region */}
      <div
        className="km-card flex flex-wrap items-center justify-between gap-2 rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <div>
          <h1 className="text-sm font-extrabold">Vak 1 & Vak 2 Tactics Board</h1>
          <p role="status" aria-live="polite" className="text-[11px]" style={{ color: pickedSlot ? 'var(--km-accent)' : 'var(--km-text-muted)' }}>
            {announce}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pickedSlot && (
            <button
              type="button"
              onClick={() => {
                setPickedSlot(null);
                setAnnounce('Selection cancelled.');
              }}
              className="rounded border px-2.5 py-1.5 text-xs font-semibold"
              style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
            >
              Cancel Swap
            </button>
          )}
          <button
            type="button"
            onClick={handleAutoOptimize}
            className="rounded border px-2.5 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
          >
            Auto-Balance (AI)
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-bold disabled:opacity-40"
            style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
          >
            <IconSave size={13} />
            {dirty ? 'Save Tactics*' : 'Saved'}
          </button>
        </div>
      </div>

      {!validation.valid && (
        <div role="alert" className="rounded-lg border p-2.5 text-xs" style={{ borderColor: 'var(--km-bad)', color: 'var(--km-bad)', backgroundColor: 'rgba(239,68,68,0.1)' }}>
          {validation.errors.join(' ')}
        </div>
      )}

      {/* Main Vak Grid */}
      <div className="grid gap-3 xl:grid-cols-2">
        {renderVakPanel('vak1')}
        {renderVakPanel('vak2')}
      </div>

      {/* Team Sliders + Bench */}
      <div className="grid gap-3 lg:grid-cols-3">
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Team Instructions
          </h2>
          <div className="mt-3 space-y-3">
            {([
              ['tempo', 'Tempo (Patient ↔ Fast)', draft.sliders.tempo],
              ['shootingAggression', 'Shooting Aggression', draft.sliders.shootingAggression],
              ['pressIntensity', 'Defensive Press Intensity', draft.sliders.pressIntensity],
              ['riskTolerance', 'Pass Risk Tolerance', draft.sliders.riskTolerance],
            ] as Array<[keyof TeamTactics['sliders'], string, number]>).map(([key, label, value]) => (
              <label key={key} className="block space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold">{label}</span>
                  <span className="font-mono font-bold" style={{ color: 'var(--km-accent)' }}>
                    {value}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={value}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    setDraft((prev) =>
                      prev ? { ...prev, sliders: { ...prev.sliders, [key]: num } } : prev,
                    );
                    setDirty(true);
                  }}
                  className="w-full accent-amber-500"
                />
              </label>
            ))}
          </div>
        </section>

        <section
          className="km-card rounded-lg border lg:col-span-2"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Substitutes Bench ({benchPlayers.length}) — Swap same-gender with Vak 1 or Vak 2
          </h2>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {benchPlayers.map((p) => renderPlayerCard(p, 'bench'))}
          </div>
        </section>
      </div>

      {/* Optional Same-Gender Opponent Matchups */}
      {oppClub && (
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Optional Same-Gender Defensive Matchups vs. {oppClub.name}
          </h2>
          <p className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            Leave on Auto to let the engine match defenders by marking vs. shooting, or override individual duels.
          </p>
          <div className="mt-2.5 grid gap-2 md:grid-cols-2">
            {[...draft.vak1.playerIds, ...draft.vak2.playerIds].map((defId) => {
              const def = playerMap.get(defId);
              if (!def) return null;
              const oppSameGender = [
                ...oppClub.defaultTactics.vak1.playerIds,
                ...oppClub.defaultTactics.vak2.playerIds,
              ]
                .map((id) => oppClub.roster.find((p) => p.id === id))
                .filter((p): p is Player => Boolean(p) && p!.gender === def.gender);

              return (
                <label
                  key={def.id}
                  className="flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                >
                  <span className="flex items-center gap-1.5 truncate font-semibold">
                    <GenderBadge gender={def.gender} showSymbol={settings.showGenderSymbols} />
                    {def.firstName} {def.lastName}
                  </span>
                  <select
                    aria-label={`Opponent matchup for ${def.firstName} ${def.lastName}`}
                    value={draft.matchups[def.id] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => {
                        if (!prev) return prev;
                        const next = structuredClone(prev);
                        if (!val) delete next.matchups[def.id];
                        else next.matchups[def.id] = val;
                        return next;
                      });
                      setDirty(true);
                    }}
                    className="max-w-[180px] rounded border px-2 py-1 text-[11px]"
                    style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
                  >
                    <option value="">Auto Matchup</option>
                    {oppSameGender.map((opp) => (
                      <option key={opp.id} value={opp.id}>
                        {opp.firstName} {opp.lastName} (SHT {opp.attributes.shooting})
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

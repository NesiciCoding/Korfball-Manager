import { useState } from 'react';
import {
  academyIntakeBonus,
  academyLevel,
  academyQualityBoost,
  academySeasonCost,
  academyUpgradeCost,
  academyFieldBlock,
  defaultBudgetForTier,
  getOverallRating,
  scoutingPotentialError,
  TUNING,
  youthMatchEligiblePlayers,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';
import { ClubTeams } from '../components/ClubTeams';

export function AcademyView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const upgradeAcademy = useGameStore((s) => s.upgradeAcademy);
  const scoutYouthProspects = useGameStore((s) => s.scoutYouthProspects);
  const signYouthProspect = useGameStore((s) => s.signYouthProspect);
  const playYouthMatch = useGameStore((s) => s.playYouthMatch);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const club = getManagedClub();
  if (!club || !activeSave) return null;

  const season = activeSave.world.seasonNumber;
  const level = academyLevel(club);
  const budget = club.budget ?? defaultBudgetForTier(club.tier);
  const upgradeCost = academyUpgradeCost(club);
  const fieldBlock = upgradeCost === null ? undefined : academyFieldBlock(club, level + 1);
  const prospects = activeSave.youthProspects ?? [];
  const scoutedThisSeason = activeSave.youthScoutSeason === season;
  const eligible = youthMatchEligiblePlayers(club);
  const matchKey = `${season}:${activeSave.currentRound}`;
  const youthPlayedThisRound = activeSave.youthLastMatchKey === matchKey;
  const canPlayYouth =
    !youthPlayedThisRound && eligible.length >= TUNING.academy.youthMatchMinPlayers;

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    const res = await fn();
    setNotice({ ok: res.ok, text: res.message });
  };

  return (
    <div className="space-y-3">
      <div
        className="km-card flex flex-wrap items-center justify-between gap-3 rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <div>
          <h1 className="text-sm font-extrabold">Youth Academy</h1>
          <p className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            Grow your own players: upgrade the academy, scout prospects and play youth matches.
          </p>
        </div>
        <div
          className="rounded-md border px-3 py-1.5 text-right"
          style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
        >
          <div className="text-[10px] uppercase" style={{ color: 'var(--km-text-muted)' }}>
            Academy Level
          </div>
          <div className="font-mono text-lg font-black" style={{ color: 'var(--km-accent)' }}>
            {level}/{TUNING.academy.maxLevel}
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border p-2.5 text-xs font-semibold"
          style={{
            borderColor: notice.ok ? 'var(--km-good)' : 'var(--km-bad)',
            color: notice.ok ? 'var(--km-good)' : 'var(--km-bad)',
            backgroundColor: notice.ok ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
          }}
        >
          {notice.text}
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {/* Academy level */}
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Academy Plan
          </h2>
          <div className="mt-2 space-y-1 text-xs">
            <div className="flex justify-between">
              <span>Annual intake bonus</span>
              <strong>+{academyIntakeBonus(level)} player{academyIntakeBonus(level) === 1 ? '' : 's'}</strong>
            </div>
            <div className="flex justify-between">
              <span>Intake quality boost</span>
              <strong>+{academyQualityBoost(level)} tier{academyQualityBoost(level) === 1 ? '' : 's'}</strong>
            </div>
            <div className="flex justify-between">
              <span>Scouting potential error</span>
              <strong>±{scoutingPotentialError(level)}</strong>
            </div>
            <div className="flex justify-between">
              <span>Season cost</span>
              <strong style={{ color: academySeasonCost(level) > 0 ? 'var(--km-bad)' : 'var(--km-text-muted)' }}>
                €{academySeasonCost(level)}k
              </strong>
            </div>
            <div className="flex justify-between border-t pt-1" style={{ borderColor: 'var(--km-border)' }}>
              <span>Club budget</span>
              <strong style={{ color: 'var(--km-accent)' }}>€{budget}k</strong>
            </div>
          </div>
          <p className="mt-2 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            {level === 1
              ? 'At level 1 your club keeps the normal annual youth intake. Upgrade to get more and better young players each season.'
              : 'The season cost is paid from the budget when the season ends.'}
          </p>
          <button
            type="button"
            disabled={upgradeCost === null || budget < upgradeCost || Boolean(fieldBlock)}
            onClick={() => void run(upgradeAcademy)}
            className="mt-2 rounded border px-2.5 py-1 text-[11px] font-bold disabled:opacity-40"
            style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
            title={upgradeCost === null ? 'Maximum academy level' : `Upgrade for €${upgradeCost}k`}
          >
            {upgradeCost === null ? 'Max level' : `Upgrade to level ${level + 1} for €${upgradeCost}k`}
          </button>
          {fieldBlock && (
            <p className="mt-1 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
              {fieldBlock}
            </p>
          )}
        </section>

        {/* Youth match */}
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Youth Match
          </h2>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            Gives your fit U{TUNING.academy.youthMatchMaxAge} players match minutes, form and a chance to improve one
            attribute. This does not use a first-team round.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs">
              Eligible players: <strong>{eligible.length}</strong> (need {TUNING.academy.youthMatchMinPlayers})
            </span>
            <button
              type="button"
              disabled={!canPlayYouth}
              onClick={() => void run(playYouthMatch)}
              className="rounded border px-2.5 py-1 text-[11px] font-bold disabled:opacity-40"
              style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
            >
              {youthPlayedThisRound ? 'Played this round' : 'Play youth match'}
            </button>
          </div>
          {eligible.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
              {eligible.map((p) => (
                <span
                  key={p.id}
                  className="rounded border px-1.5 py-0.5"
                  style={{ borderColor: 'var(--km-border)' }}
                >
                  {p.firstName} {p.lastName} ({p.age})
                </span>
              ))}
            </div>
          )}
        </section>
      </div>

      <ClubTeams />

      {/* Scouting */}
      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Prospect Scouting · Season {season}
            </h2>
            <p className="mt-1 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
              Scout a small group of young candidates once per season. Higher academy levels give a more accurate
              potential range and more candidates.
            </p>
          </div>
          {!scoutedThisSeason ? (
            <button
              type="button"
              onClick={() => void run(scoutYouthProspects)}
              className="rounded border px-2.5 py-1 text-[11px] font-bold"
              style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
            >
              Scout prospects (€{TUNING.academy.scoutCost}k)
            </button>
          ) : (
            <span className="text-[11px] font-semibold" style={{ color: 'var(--km-text-muted)' }}>
              Scouted this season
            </span>
          )}
        </div>
        {prospects.length === 0 ? (
          <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
            {scoutedThisSeason
              ? 'No prospects left from this season’s scouting report.'
              : 'No scouting report yet this season.'}
          </p>
        ) : (
          <div className="mt-2 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {prospects.map((prospect) => {
              const p = prospect.player;
              return (
                <div
                  key={p.id}
                  className="rounded border p-2.5 text-[11px]"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <strong>
                        {p.firstName} {p.lastName}
                      </strong>
                      <div style={{ color: 'var(--km-text-muted)' }}>
                        {p.gender === 'F' ? 'Female' : 'Male'} · Age {p.age} · {p.preferredRole}
                      </div>
                    </div>
                    <span
                      className="rounded border px-1.5 py-0.5 font-mono font-bold"
                      style={{ borderColor: 'var(--km-border)', color: 'var(--km-accent)' }}
                    >
                      OVR {getOverallRating(p)}
                    </span>
                  </div>
                  <div className="mt-1.5">
                    Potential: <strong>{prospect.potentialMin}–{prospect.potentialMax}</strong>
                  </div>
                  <div className="mt-1" style={{ color: 'var(--km-text-muted)' }}>
                    Shoot {p.attributes.shooting} · Mark {p.attributes.marking} · Reb {p.attributes.rebounding} · Pass{' '}
                    {p.attributes.passing}
                  </div>
                  <button
                    type="button"
                    onClick={() => void run(() => signYouthProspect(p.id))}
                    className="mt-2 rounded border px-2 py-0.5 text-[10px] font-bold"
                    style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-bg-elevated)' }}
                  >
                    Sign to senior squad
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

import { useState } from 'react';
import {
  boardTargetLabel,
  buildClubHonours,
  continentalRoundPrize,
  cupRoundPrize,
  cupTargetLabel,
  formatClock,
  getContinentalCupCompetition,
  getCupCompetition,
  getLeagueForClub,
  getLeagueSchedule,
  getLeagueCompetitions,
  getPromotionPlayoffCompetition,
  getSuperCupCompetition,
  isDerbyClubs,
  TUNING,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';
import type { SavedMatchSummary } from '../../state/persistence';
import { ClubBadge, GenderBadge, MatchRatingPill, RatingPill } from '../components/Badges';
import { IconClose } from '../components/Icons';

type LeagueTab = 'standings' | 'fixtures' | 'cup' | 'continental' | 'scorers' | 'playoffs' | 'awards' | 'honours';

function DerbyTag({ home, away }: { home: { id: string; rivalClubId?: string }; away: { id: string; rivalClubId?: string } }) {
  if (!isDerbyClubs(home, away)) return null;
  return (
    <span
      className="ml-1 rounded border px-1 py-0 text-[9px] font-black uppercase"
      style={{ borderColor: 'var(--km-accent)', color: 'var(--km-accent)' }}
      title="Derby match"
    >
      Derby
    </span>
  );
}

export function LeagueView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const settings = useGameStore((s) => s.settings);
  const getStandings = useGameStore((s) => s.getStandings);
  const launchMatchDay = useGameStore((s) => s.launchMatchDay);
  const startNextSeason = useGameStore((s) => s.startNextSeason);
  const getSeasonAwards = useGameStore((s) => s.getSeasonAwards);

  const [tab, setTab] = useState<LeagueTab>('standings');
  const [report, setReport] = useState<SavedMatchSummary | null>(null);
  const [genderSplit, setGenderSplit] = useState<'ALL' | 'F' | 'M'>('ALL');
  const [selectedRound, setSelectedRound] = useState<number>(
    Math.min(activeSave?.currentRound ?? 1, (activeSave ? getLeagueSchedule(activeSave.world).totalRegularRounds : 18)),
  );
  const [division, setDivision] = useState<number>(
    activeSave ? getLeagueForClub(activeSave.world, activeSave.managedClubId).division : 1,
  );

  if (!activeSave) return null;

  const leagueComps = getLeagueCompetitions(activeSave.world);
  const managedLeague = getLeagueForClub(activeSave.world, activeSave.managedClubId);
  const managedDivision = managedLeague.division;
  const selectedLeague = leagueComps.find((c) => c.division === division) ?? leagueComps[0] ?? managedLeague;
  const firstDivision = leagueComps.find((c) => c.division === 1);
  const secondDivision = leagueComps.find((c) => c.division === 2);
  const promotionSpots = TUNING.competition.promotionSpots;
  const schedule = selectedLeague.schedule;
  const standings = getStandings(selectedLeague.division);
  const clubMap = new Map(
    [...activeSave.world.clubs, ...(activeSave.world.internationalClubs ?? [])].map((c) => [c.id, c]),
  );
  const totalRounds = schedule.totalRegularRounds;
  const roundFixtures = schedule.fixtures.filter((f) => f.round === selectedRound);
  const history = activeSave.seasonHistory ?? [];
  const honours = buildClubHonours(history, activeSave.world);
  const promotionPlayoff = getPromotionPlayoffCompetition(activeSave.world);

  const playerLookup = new Map<string, { name: string; gender: 'F' | 'M'; code: string }>();
  for (const c of [...activeSave.world.clubs, ...(activeSave.world.internationalClubs ?? [])]) {
    for (const p of c.roster) {
      playerLookup.set(p.id, {
        name: `${p.firstName} ${p.lastName}`,
        gender: p.gender,
        code: c.identity.code,
      });
    }
  }

  const scorers = Object.values(activeSave.seasonPlayerStats)
    .filter((st) => {
      const p = playerLookup.get(st.playerId);
      if (!p) return false;
      return genderSplit === 'ALL' ? true : p.gender === genderSplit;
    })
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
    .slice(0, 20);

  const playoffs = schedule.playoffs;
  const cupComp = getCupCompetition(activeSave.world);
  const continentalComp = getContinentalCupCompetition(activeSave.world);
  const superCupComp = getSuperCupCompetition(activeSave.world);
  const managedSeasonDecided =
    managedDivision === 1
      ? Boolean(managedLeague.schedule.playoffs?.championClubId)
      : managedLeague.schedule.fixtures.every((f) => f.played);
  const cupTargetRound = activeSave.boardCupTargetRound;
  const cupTargetText =
    cupComp && cupTargetRound !== undefined
      ? cupTargetLabel(cupTargetRound, cupComp.cup.totalRounds, cupComp.cup.playInRound ?? false)
      : undefined;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="League views">
          {([
            ['standings', 'Standings'],
            ['fixtures', 'Fixtures & Results'],
            ['cup', 'National Cup'],
            ['continental', 'Continental Cup'],
            ['scorers', 'Top Scorers (M/F)'],
            ['playoffs', 'Playoffs Bracket'],
            ['awards', 'Awards & History'],
            ['honours', 'Honours & Records'],
          ] as Array<[LeagueTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className="rounded-md border px-3 py-1.5 text-xs font-bold"
              style={{
                backgroundColor: tab === id ? 'var(--km-accent)' : 'var(--km-surface)',
                color: tab === id ? 'var(--km-accent-ink)' : 'var(--km-text)',
                borderColor: tab === id ? 'var(--km-accent)' : 'var(--km-border)',
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-xs font-semibold" style={{ color: 'var(--km-text-muted)' }}>
          {selectedLeague.name} · 2 pts Win / 1 pt Draw / 0 pts Loss
        </span>
      </div>

      {leagueComps.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Choose division">
          {leagueComps.map((comp) => {
            const active = comp.division === selectedLeague.division;
            return (
              <button
                key={comp.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setDivision(comp.division)}
                className="rounded-md border px-3 py-1.5 text-xs font-bold"
                style={{
                  backgroundColor: active ? 'var(--km-secondary)' : 'var(--km-surface)',
                  color: active ? '#fff' : 'var(--km-text)',
                  borderColor: active ? 'var(--km-secondary)' : 'var(--km-border)',
                }}
              >
                {comp.name}
                {comp.division === managedDivision ? ' · Your division' : ''}
              </button>
            );
          })}
        </div>
      )}

      {tab === 'standings' && (
        <div
          className="overflow-x-auto rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <table className="w-full border-collapse text-left">
            <thead
              className="border-b text-[10px] uppercase tracking-wider"
              style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text-muted)' }}
            >
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-2 py-2">Club</th>
                <th className="px-2 py-2 text-right">P</th>
                <th className="px-2 py-2 text-right">W</th>
                <th className="px-2 py-2 text-right">D</th>
                <th className="px-2 py-2 text-right">L</th>
                <th className="px-2 py-2 text-right">GF</th>
                <th className="px-2 py-2 text-right">GA</th>
                <th className="px-2 py-2 text-right">GD</th>
                <th className="px-2 py-2 text-right">Pts</th>
                <th className="px-3 py-2 text-right">Form</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((row, idx) => {
                const c = clubMap.get(row.clubId)!;
                const isMine = c.id === activeSave.managedClubId;
                return (
                  <tr
                    key={row.clubId}
                    className="border-b last:border-b-0"
                    style={{
                      borderColor: 'var(--km-border)',
                      backgroundColor: isMine ? 'rgba(245,158,11,0.1)' : 'transparent',
                      borderLeft:
                        idx < (selectedLeague.division === 1 ? 4 : promotionSpots)
                          ? '3px solid var(--km-good)'
                          : '3px solid transparent',
                    }}
                  >
                    <td className="km-row px-3 font-mono font-bold tabular-nums">{idx + 1}</td>
                    <td className="km-row px-2 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <ClubBadge identity={c.identity} size={22} />
                        <span>{c.name}</span>
                      </span>
                    </td>
                    <td className="km-row px-2 text-right font-mono tabular-nums">{row.played}</td>
                    <td className="km-row px-2 text-right font-mono tabular-nums">{row.won}</td>
                    <td className="km-row px-2 text-right font-mono tabular-nums">{row.drawn}</td>
                    <td className="km-row px-2 text-right font-mono tabular-nums">{row.lost}</td>
                    <td className="km-row px-2 text-right font-mono tabular-nums">{row.goalsFor}</td>
                    <td className="km-row px-2 text-right font-mono tabular-nums">{row.goalsAgainst}</td>
                    <td className="km-row px-2 text-right font-mono font-semibold tabular-nums">
                      {row.goalDifference >= 0 ? `+${row.goalDifference}` : row.goalDifference}
                    </td>
                    <td className="km-row px-2 text-right font-mono text-sm font-black tabular-nums">
                      {row.points}
                    </td>
                    <td className="km-row px-3 text-right">
                      <div className="inline-flex gap-1">
                        {row.form.map((f, i) => (
                          <span
                            key={i}
                            className="inline-flex h-5 w-5 items-center justify-center rounded font-mono text-[10px] font-bold"
                            style={{
                              backgroundColor:
                                f === 'W'
                                  ? 'rgba(34,197,94,0.22)'
                                  : f === 'D'
                                    ? 'rgba(245,158,11,0.22)'
                                    : 'rgba(239,68,68,0.22)',
                              color:
                                f === 'W'
                                  ? 'var(--km-good)'
                                  : f === 'D'
                                    ? 'var(--km-warn)'
                                    : 'var(--km-bad)',
                            }}
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="border-t px-3 py-1.5 text-[11px]" style={{ borderColor: 'var(--km-border)', color: 'var(--km-text-muted)' }}>
            {selectedLeague.division === 1
              ? 'Green bar = Top-4 Playoff qualification spots.'
              : `Green bar = Top ${promotionSpots} promotion spots.`}
            {selectedLeague.division === 2 && secondDivision && (
              <> Top {promotionSpots} are promoted to {firstDivision?.name ?? 'Division 1'}. The table winner is champion. 3rd plays the promotion play-off at the 8th club of {firstDivision?.name ?? 'Division 1'}.</>
            )}
            {selectedLeague.division === 1 && secondDivision && (
              <> Bottom {promotionSpots} are relegated to {secondDivision.name}. 8th plays the promotion play-off against the 3rd club of {secondDivision.name}.</>
            )}
          </div>
        </div>
      )}

      {tab === 'fixtures' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: totalRounds }, (_, i) => i + 1).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedRound(r)}
                className="rounded border px-2 py-1 font-mono text-[11px] font-bold"
                style={{
                  backgroundColor: selectedRound === r ? 'var(--km-accent)' : 'var(--km-surface)',
                  color: selectedRound === r ? 'var(--km-accent-ink)' : 'var(--km-text)',
                  borderColor: selectedRound === r ? 'var(--km-accent)' : 'var(--km-border)',
                }}
              >
                R{r}
              </button>
            ))}
          </div>

          <div className="grid gap-2 md:grid-cols-2">
            {roundFixtures.map((f) => {
              const h = clubMap.get(f.homeClubId)!;
              const a = clubMap.get(f.awayClubId)!;
              const involvesMe = f.homeClubId === activeSave.managedClubId || f.awayClubId === activeSave.managedClubId;
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3"
                  style={{
                    backgroundColor: 'var(--km-bg-elevated)',
                    borderColor: involvesMe ? 'var(--km-accent)' : 'var(--km-border)',
                  }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <ClubBadge identity={h.identity} size={24} />
                    <span className="truncate text-xs font-bold">
                      {h.name}
                      <DerbyTag home={h} away={a} />
                    </span>
                  </div>
                  <div className="shrink-0 text-center">
                    {f.played && f.result ? (
                      <div className="flex flex-col items-center gap-1">
                        <span className="rounded px-2 py-1 font-mono text-sm font-black" style={{ backgroundColor: 'var(--km-surface)' }}>
                          {f.result.homeGoals} – {f.result.awayGoals}
                        </span>
                        {activeSave.matchSummaries[f.id] && (
                          <button
                            type="button"
                            onClick={() => setReport(activeSave.matchSummaries[f.id]!)}
                            className="rounded border px-1.5 py-0.5 text-[10px] font-bold hover:opacity-80"
                            style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
                          >
                            Report
                          </button>
                        )}
                      </div>
                    ) : involvesMe ? (
                      <button
                        type="button"
                        onClick={() => launchMatchDay(f.id)}
                        className="rounded px-2 py-1 text-[11px] font-bold"
                        style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                      >
                        Play
                      </button>
                    ) : (
                      <span className="font-mono text-xs" style={{ color: 'var(--km-text-muted)' }}>
                        vs
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                    <span className="truncate text-right text-xs font-bold">{a.name}</span>
                    <ClubBadge identity={a.identity} size={24} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'cup' && (() => {
        if (!cupComp) {
          return (
            <div
              className="rounded-lg border p-4 text-xs"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)', color: 'var(--km-text-muted)' }}
            >
              This save has no cup competition.
            </div>
          );
        }
        const cup = cupComp.cup;
        const cupWinner = cup.winnerClubId ? clubMap.get(cup.winnerClubId) : undefined;
        return (
          <div className="space-y-3">
            {superCupComp && (() => {
              const sf = superCupComp.fixture;
              const h = clubMap.get(sf.homeClubId)!;
              const a = clubMap.get(sf.awayClubId)!;
              const involvesMe =
                sf.homeClubId === activeSave.managedClubId || sf.awayClubId === activeSave.managedClubId;
              return (
                <section
                  className="km-card rounded-lg border"
                  style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
                  aria-label="Super Cup"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                      {superCupComp.name} · Season {superCupComp.seasonNumber}
                    </h2>
                    <span className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                      League champion vs cup winner · before Round 1
                    </span>
                  </div>
                  <div
                    className="mt-2 flex items-center justify-between gap-3 rounded-lg border p-3"
                    style={{ borderColor: involvesMe ? 'var(--km-accent)' : 'var(--km-border)' }}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <ClubBadge identity={h.identity} size={24} />
                      <span className="truncate text-xs font-bold">
                      {h.name}
                      <DerbyTag home={h} away={a} />
                    </span>
                    </div>
                    <div className="shrink-0 text-center">
                      {sf.played && sf.result ? (
                        <span className="rounded px-2 py-1 font-mono text-sm font-black" style={{ backgroundColor: 'var(--km-surface)' }}>
                          {sf.result.homeGoals} – {sf.result.awayGoals}
                        </span>
                      ) : involvesMe ? (
                        <button
                          type="button"
                          onClick={() => launchMatchDay(sf.id)}
                          className="rounded px-2 py-1 text-[11px] font-bold"
                          style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                        >
                          Play
                        </button>
                      ) : (
                        <span className="font-mono text-xs" style={{ color: 'var(--km-text-muted)' }}>
                          vs
                        </span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                      <span className="truncate text-right text-xs font-bold">{a.name}</span>
                      <ClubBadge identity={a.identity} size={24} />
                    </div>
                  </div>
                </section>
              );
            })()}
            <section
              className="km-card rounded-lg border"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
              aria-label="National Cup"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                  {cupComp.name} · Season {cupComp.seasonNumber}
                </h2>
                {cupWinner ? (
                  <span
                    className="rounded px-2 py-0.5 text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                  >
                    Winner: {cupWinner.name}
                  </span>
                ) : (
                  <span className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                    Single knockout · {cup.totalRounds} rounds · each cup round is played in a league round
                  </span>
                )}
              </div>

              {cup.byes.length > 0 && (
                <p className="mt-2 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                  Byes to round 2:{' '}
                  {cup.byes.map((id) => clubMap.get(id)?.name ?? id).join(', ')}
                </p>
              )}

              <div className="mt-3 space-y-3">
                {[...cup.rounds].reverse().map((round) => (
                  <div key={round.round}>
                    <div
                      className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--km-text-muted)' }}
                    >
                      <span>{round.name}</span>
                      <span>
                        League round {round.leagueRound} ·{' '}
                        {round.round < cup.totalRounds
                          ? `Winner €${cupRoundPrize(round.round, cup.totalRounds)}k`
                          : `Winner €${TUNING.economy.cupWinnerPrize}k / Runner-up €${TUNING.economy.cupRunnerUpPrize}k`}
                      </span>
                    </div>
                    <div className="mt-1.5 grid gap-2 md:grid-cols-2">
                      {round.fixtures.map((f) => {
                        const h = clubMap.get(f.homeClubId)!;
                        const a = clubMap.get(f.awayClubId)!;
                        const involvesMe =
                          f.homeClubId === activeSave.managedClubId || f.awayClubId === activeSave.managedClubId;
                        return (
                          <div
                            key={f.id}
                            className="flex items-center justify-between gap-3 rounded-lg border p-3"
                            style={{
                              backgroundColor: 'var(--km-bg-elevated)',
                              borderColor: involvesMe ? 'var(--km-accent)' : 'var(--km-border)',
                            }}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <ClubBadge identity={h.identity} size={24} />
                              <span className="truncate text-xs font-bold">
                      {h.name}
                      <DerbyTag home={h} away={a} />
                    </span>
                            </div>
                            <div className="shrink-0 text-center">
                              {f.played && f.result ? (
                                <div className="flex flex-col items-center gap-1">
                                  <span
                                    className="rounded px-2 py-1 font-mono text-sm font-black"
                                    style={{ backgroundColor: 'var(--km-surface)' }}
                                  >
                                    {f.result.homeGoals} – {f.result.awayGoals}
                                  </span>
                                  {f.result.wentToOvertime && (
                                    <span className="text-[9px] font-bold" style={{ color: 'var(--km-text-muted)' }}>
                                      AFTER OT
                                    </span>
                                  )}
                                  {activeSave.matchSummaries[f.id] && (
                                    <button
                                      type="button"
                                      onClick={() => setReport(activeSave.matchSummaries[f.id]!)}
                                      className="rounded border px-1.5 py-0.5 text-[10px] font-bold hover:opacity-80"
                                      style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
                                    >
                                      Report
                                    </button>
                                  )}
                                </div>
                              ) : involvesMe ? (
                                <button
                                  type="button"
                                  onClick={() => launchMatchDay(f.id)}
                                  className="rounded px-2 py-1 text-[11px] font-bold"
                                  style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                                >
                                  Play
                                </button>
                              ) : (
                                <span className="font-mono text-xs" style={{ color: 'var(--km-text-muted)' }}>
                                  vs
                                </span>
                              )}
                            </div>
                            <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                              <span className="truncate text-right text-xs font-bold">{a.name}</span>
                              <ClubBadge identity={a.identity} size={24} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {cup.rounds.length < cup.totalRounds && (
                <p className="mt-3 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                  The next cup round is drawn when the current round is complete. Cup matches are played on Match Day
                  in the same week as the league round shown above.
                </p>
              )}
            </section>
          </div>
        );
      })()}

      {tab === 'continental' && (() => {
        if (!continentalComp) {
          return (
            <div
              className="km-card rounded-lg border p-4 text-xs"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)', color: 'var(--km-text-muted)' }}
            >
              No Continental Cup is drawn for this season.
            </div>
          );
        }
        const cup = continentalComp.cup;
        const winner = cup.winnerClubId ? clubMap.get(cup.winnerClubId) : undefined;
        return (
          <section
            className="km-card rounded-lg border"
            style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            aria-label="Continental Cup"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                {continentalComp.name} · Season {continentalComp.seasonNumber}
              </h2>
              {winner ? (
                <span
                  className="rounded px-2 py-0.5 text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                >
                  Winner: {winner.name}
                </span>
              ) : (
                <span className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                  Best domestic clubs vs clubs from other countries · {cup.totalRounds} rounds
                </span>
              )}
            </div>
            {cup.byes.length > 0 && (
              <p className="mt-2 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                Byes to round 2: {cup.byes.map((id) => clubMap.get(id)?.name ?? id).join(', ')}
              </p>
            )}
            <div className="mt-3 space-y-3">
              {[...cup.rounds].reverse().map((round) => (
                <div key={round.round}>
                  <div
                    className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--km-text-muted)' }}
                  >
                    <span>{round.name}</span>
                    <span>
                      League round {round.leagueRound} ·{' '}
                      {round.round < cup.totalRounds
                        ? `Winner €${continentalRoundPrize(round.round, cup.totalRounds)}k`
                        : `Winner €${TUNING.economy.continentalCup.winnerPrize}k / Runner-up €${TUNING.economy.continentalCup.runnerUpPrize}k`}
                    </span>
                  </div>
                  <div className="mt-1.5 grid gap-2 md:grid-cols-2">
                    {round.fixtures.map((f) => {
                      const h = clubMap.get(f.homeClubId)!;
                      const a = clubMap.get(f.awayClubId)!;
                      const involvesMe =
                        f.homeClubId === activeSave.managedClubId || f.awayClubId === activeSave.managedClubId;
                      return (
                        <div
                          key={f.id}
                          className="flex items-center justify-between gap-3 rounded-lg border p-3"
                          style={{
                            backgroundColor: 'var(--km-bg-elevated)',
                            borderColor: involvesMe ? 'var(--km-accent)' : 'var(--km-border)',
                          }}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <ClubBadge identity={h.identity} size={24} />
                            <span className="truncate text-xs font-bold">
                              {h.name}
                              <DerbyTag home={h} away={a} />
                              {h.country && (
                                <span className="ml-1 text-[10px] font-normal" style={{ color: 'var(--km-text-muted)' }}>
                                  ({h.country})
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="shrink-0 text-center">
                            {f.played && f.result ? (
                              <div className="flex flex-col items-center gap-1">
                                <span
                                  className="rounded px-2 py-1 font-mono text-sm font-black"
                                  style={{ backgroundColor: 'var(--km-surface)' }}
                                >
                                  {f.result.homeGoals} – {f.result.awayGoals}
                                </span>
                                {f.result.wentToOvertime && (
                                  <span className="text-[9px] font-bold" style={{ color: 'var(--km-text-muted)' }}>
                                    AFTER OT
                                  </span>
                                )}
                                {activeSave.matchSummaries[f.id] && (
                                  <button
                                    type="button"
                                    onClick={() => setReport(activeSave.matchSummaries[f.id]!)}
                                    className="rounded border px-1.5 py-0.5 text-[10px] font-bold hover:opacity-80"
                                    style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
                                  >
                                    Report
                                  </button>
                                )}
                              </div>
                            ) : involvesMe ? (
                              <button
                                type="button"
                                onClick={() => launchMatchDay(f.id)}
                                className="rounded px-2 py-1 text-[11px] font-bold"
                                style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                              >
                                Play
                              </button>
                            ) : (
                              <span className="font-mono text-xs" style={{ color: 'var(--km-text-muted)' }}>
                                vs
                              </span>
                            )}
                          </div>
                          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                            <span className="truncate text-right text-xs font-bold">
                              {a.name}
                              {a.country && (
                                <span className="ml-1 text-[10px] font-normal" style={{ color: 'var(--km-text-muted)' }}>
                                  ({a.country})
                                </span>
                              )}
                            </span>
                            <ClubBadge identity={a.identity} size={24} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            {cup.rounds.length < cup.totalRounds && (
              <p className="mt-3 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                The next round is drawn when the current round is complete. Continental matches are played on Match Day
                in the same week as the league round shown above.
              </p>
            )}
          </section>
        );
      })()}

      {tab === 'scorers' && (
        <div className="space-y-2">
          <div className="flex gap-1.5">
            {(['ALL', 'F', 'M'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenderSplit(g)}
                className="rounded border px-2.5 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: genderSplit === g ? 'var(--km-secondary)' : 'var(--km-surface)',
                  color: genderSplit === g ? '#fff' : 'var(--km-text)',
                  borderColor: genderSplit === g ? 'var(--km-secondary)' : 'var(--km-border)',
                }}
              >
                {g === 'ALL' ? 'Combined' : g === 'F' ? 'Female Leaderboard' : 'Male Leaderboard'}
              </button>
            ))}
          </div>

          <div
            className="overflow-x-auto rounded-lg border"
            style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
          >
            <table className="w-full border-collapse text-left">
              <thead className="border-b text-[10px] uppercase tracking-wider" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text-muted)' }}>
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-2 py-2">Player</th>
                  <th className="px-2 py-2">Club</th>
                  <th className="px-2 py-2 text-right">MP</th>
                  <th className="px-2 py-2 text-right">Goals</th>
                  <th className="px-2 py-2 text-right">Ast</th>
                  <th className="px-2 py-2 text-right">Reb</th>
                  <th className="px-3 py-2 text-right">Avg Rtg</th>
                </tr>
              </thead>
              <tbody>
                {scorers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-4 text-center text-xs" style={{ color: 'var(--km-text-muted)' }}>
                      No match stats recorded yet.
                    </td>
                  </tr>
                ) : (
                  scorers.map((st, idx) => {
                    const info = playerLookup.get(st.playerId)!;
                    return (
                      <tr key={st.playerId} className="border-b last:border-b-0" style={{ borderColor: 'var(--km-border)' }}>
                        <td className="km-row px-3 font-mono font-bold">{idx + 1}</td>
                        <td className="km-row px-2 font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            <GenderBadge gender={info.gender} showSymbol={settings.showGenderSymbols} />
                            {info.name}
                          </span>
                        </td>
                        <td className="km-row px-2 font-mono text-xs" style={{ color: 'var(--km-text-muted)' }}>
                          {info.code}
                        </td>
                        <td className="km-row px-2 text-right font-mono tabular-nums">{st.matches}</td>
                        <td className="km-row px-2 text-right">
                          <RatingPill value={st.goals} />
                        </td>
                        <td className="km-row px-2 text-right font-mono tabular-nums">{st.assists}</td>
                        <td className="km-row px-2 text-right font-mono tabular-nums">{st.rebounds}</td>
                        <td className="km-row px-3 text-right font-mono tabular-nums">
                          {(st.ratingSum / Math.max(1, st.matches)).toFixed(2)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'awards' && (() => {
        const currentAwards = getSeasonAwards();
        const currentReview = history.find((h) => h.seasonNumber === activeSave.world.seasonNumber);
        const renderAwards = (awards: Array<{ key: string; label: string; playerId: string; clubId: string; detail: string }>) => (
          <div className="grid gap-2 sm:grid-cols-2">
            {awards.map((award) => {
              const info = playerLookup.get(award.playerId);
              return (
                <div
                  key={award.key}
                  className="rounded border p-2.5 text-xs"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-accent)' }}>
                    {award.label}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-bold">
                    {info && <GenderBadge gender={info.gender} showSymbol={settings.showGenderSymbols} />}
                    <span>{info ? info.name : 'Unknown'}</span>
                    <span className="font-mono text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                      {info?.code ?? ''}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                    {award.detail}
                  </div>
                </div>
              );
            })}
          </div>
        );

        return (
          <div className="space-y-3">
            {currentReview && currentReview.boardTargetPosition !== undefined && (
              <section
                className="km-card rounded-lg border"
                style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
                aria-label="Season review"
              >
                <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                  Season {currentReview.seasonNumber} Review
                </h2>
                <div className="mt-2 grid gap-2 text-xs sm:grid-cols-3">
                  <div className="rounded border p-2.5" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
                    <div className="text-[10px] uppercase" style={{ color: 'var(--km-text-muted)' }}>Board target</div>
                    <div className="mt-0.5 font-bold">{boardTargetLabel(currentReview.boardTargetPosition)}</div>
                    <div className="mt-0.5 text-[11px] font-semibold" style={{ color: currentReview.boardTargetMet ? 'var(--km-good)' : 'var(--km-bad)' }}>
                      {currentReview.boardTargetMet ? 'Target met' : 'Target missed'} — you finished #{currentReview.managedPosition ?? '—'}
                    </div>
                    {currentReview.managedPromoted && (
                      <div className="mt-0.5 text-[11px] font-bold" style={{ color: 'var(--km-good)' }}>
                        Promoted to {firstDivision?.name ?? 'Division 1'}!
                      </div>
                    )}
                    {currentReview.managedRelegated && (
                      <div className="mt-0.5 text-[11px] font-bold" style={{ color: 'var(--km-bad)' }}>
                        Relegated to {secondDivision?.name ?? 'Division 2'}.
                      </div>
                    )}
                    {currentReview.boardCupTargetRound !== undefined && (
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                        Cup target: {cupTargetText ?? `round ${currentReview.boardCupTargetRound}`} ·{' '}
                        <strong style={{ color: currentReview.boardCupTargetMet ? 'var(--km-good)' : 'var(--km-bad)' }}>
                          {currentReview.boardCupTargetMet ? 'met' : 'missed'}
                        </strong>
                      </div>
                    )}
                  </div>
                  <div className="rounded border p-2.5" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
                    <div className="text-[10px] uppercase" style={{ color: 'var(--km-text-muted)' }}>Champion</div>
                    <div className="mt-0.5 font-bold">{clubMap.get(currentReview.championClubId)?.name ?? 'Unknown'}</div>
                    <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                      Runner-up: {currentReview.runnerUpClubId ? clubMap.get(currentReview.runnerUpClubId)?.name ?? 'Unknown' : '—'}
                    </div>
                    {currentReview.cupWinnerClubId && (
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                        {cupComp?.name ?? 'National Cup'} winner:{' '}
                        <strong style={{ color: 'var(--km-text)' }}>
                          {clubMap.get(currentReview.cupWinnerClubId)?.name ?? 'Unknown'}
                        </strong>
                        {currentReview.cupRunnerUpClubId && (
                          <> · Runner-up: {clubMap.get(currentReview.cupRunnerUpClubId)?.name ?? 'Unknown'}</>
                        )}
                      </div>
                    )}
                    {currentReview.continentalCupWinnerClubId && (
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                        Continental Cup winner:{' '}
                        <strong style={{ color: 'var(--km-text)' }}>
                          {clubMap.get(currentReview.continentalCupWinnerClubId)?.name ?? 'Unknown'}
                        </strong>
                        {currentReview.continentalCupRunnerUpClubId && (
                          <> · Runner-up: {clubMap.get(currentReview.continentalCupRunnerUpClubId)?.name ?? 'Unknown'}</>
                        )}
                      </div>
                    )}
                    {currentReview.divisionResults?.map((dr) => (
                      <div key={dr.division} className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                        {leagueComps.find((c) => c.division === dr.division)?.name ?? `Division ${dr.division}`}:{' '}
                        <strong style={{ color: 'var(--km-text)' }}>
                          {clubMap.get(dr.championClubId)?.name ?? 'Unknown'}
                        </strong>
                      </div>
                    ))}
                    {currentReview.promotedClubIds && currentReview.promotedClubIds.length > 0 && (
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                        Promoted: {currentReview.promotedClubIds.map((id) => clubMap.get(id)?.name ?? id).join(', ')}
                      </div>
                    )}
                    {currentReview.relegatedClubIds && currentReview.relegatedClubIds.length > 0 && (
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                        Relegated: {currentReview.relegatedClubIds.map((id) => clubMap.get(id)?.name ?? id).join(', ')}
                      </div>
                    )}
                  </div>
                  <div className="rounded border p-2.5" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
                    <div className="text-[10px] uppercase" style={{ color: 'var(--km-text-muted)' }}>Prize money</div>
                    <div className="mt-0.5 font-mono text-lg font-black" style={{ color: 'var(--km-accent)' }}>
                      €{currentReview.managedPrize ?? 0}k
                    </div>
                    <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                      Paid for finishing #{currentReview.managedPosition ?? '—'}. Add it to your budget on the Transfers page.
                    </div>
                    {currentReview.managedBoardBonus !== undefined && (
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                        Board bonus:{' '}
                        <strong style={{ color: currentReview.managedBoardBonus >= 0 ? 'var(--km-good)' : 'var(--km-bad)' }}>
                          {currentReview.managedBoardBonus >= 0 ? '+' : '-'}€{Math.abs(currentReview.managedBoardBonus)}k
                        </strong>
                      </div>
                    )}
                    {currentReview.managedSponsorBonus !== undefined && (
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                        Sponsor bonus: <strong style={{ color: 'var(--km-good)' }}>+€{currentReview.managedSponsorBonus}k</strong>
                      </div>
                    )}
                    {currentReview.boardConfidence !== undefined && (
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                        Board confidence:{' '}
                        <strong
                          style={{
                            color:
                              currentReview.boardConfidence <= TUNING.economy.confidenceWarning
                                ? 'var(--km-bad)'
                                : 'var(--km-good)',
                          }}
                        >
                          {currentReview.boardConfidence}/100
                        </strong>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            <section
              className="km-card rounded-lg border"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                  Season {activeSave.world.seasonNumber} Awards
                </h2>
                {managedSeasonDecided && (
                  <button
                    type="button"
                    onClick={() => void startNextSeason()}
                    className="rounded px-3 py-1.5 text-xs font-bold"
                    style={{ backgroundColor: 'var(--km-secondary)', color: '#fff' }}
                  >
                    Start Season {activeSave.world.seasonNumber + 1} →
                  </button>
                )}
              </div>
              {currentAwards.length === 0 ? (
                <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
                  Play matches to qualify for season awards.
                </p>
              ) : (
                <div className="mt-2">{renderAwards(currentAwards)}</div>
              )}
            </section>

            <section
              className="km-card rounded-lg border"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            >
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Past Seasons ({history.length})
              </h2>
              {history.length === 0 ? (
                <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
                  No completed seasons yet. Finish the season to record it.
                </p>
              ) : (
                <div className="mt-2 space-y-3">
                  {[...history].reverse().map((entry) => (
                    <div
                      key={entry.seasonNumber}
                      className="rounded border p-3"
                      style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                        <span>Season {entry.seasonNumber}</span>
                        <span style={{ color: 'var(--km-accent)' }}>
                          Champion: {clubMap.get(entry.championClubId)?.name ?? 'Unknown'}
                        </span>
                      </div>
                      {entry.runnerUpClubId && (
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                          Runner-up: {clubMap.get(entry.runnerUpClubId)?.name ?? 'Unknown'}
                        </div>
                      )}
                      {entry.cupWinnerClubId && (
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                          {cupComp?.name ?? 'National Cup'} winner:{' '}
                          <strong style={{ color: 'var(--km-text)' }}>
                            {clubMap.get(entry.cupWinnerClubId)?.name ?? 'Unknown'}
                          </strong>
                          {entry.cupRunnerUpClubId && (
                            <> · Runner-up: {clubMap.get(entry.cupRunnerUpClubId)?.name ?? 'Unknown'}</>
                          )}
                        </div>
                      )}
                      {entry.continentalCupWinnerClubId && (
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                          {continentalComp?.name ?? 'Continental Cup'} winner:{' '}
                          <strong style={{ color: 'var(--km-text)' }}>
                            {clubMap.get(entry.continentalCupWinnerClubId)?.name ?? 'Unknown'}
                          </strong>
                          {entry.continentalCupRunnerUpClubId && (
                            <> · Runner-up: {clubMap.get(entry.continentalCupRunnerUpClubId)?.name ?? 'Unknown'}</>
                          )}
                        </div>
                      )}
                      {entry.superCupWinnerClubId && (
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                          Super Cup winner:{' '}
                          <strong style={{ color: 'var(--km-text)' }}>
                            {clubMap.get(entry.superCupWinnerClubId)?.name ?? 'Unknown'}
                          </strong>
                        </div>
                      )}
                      {entry.divisionResults?.map((dr) => (
                        <div key={dr.division} className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                          {leagueComps.find((c) => c.division === dr.division)?.name ?? `Division ${dr.division}`}{' '}
                          champion:{' '}
                          <strong style={{ color: 'var(--km-text)' }}>
                            {clubMap.get(dr.championClubId)?.name ?? 'Unknown'}
                          </strong>
                        </div>
                      ))}
                      {entry.promotedClubIds && entry.promotedClubIds.length > 0 && (
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                          Promoted: {entry.promotedClubIds.map((id) => clubMap.get(id)?.name ?? id).join(', ')}
                        </div>
                      )}
                      {entry.relegatedClubIds && entry.relegatedClubIds.length > 0 && (
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                          Relegated: {entry.relegatedClubIds.map((id) => clubMap.get(id)?.name ?? id).join(', ')}
                        </div>
                      )}
                      {entry.boardTargetPosition !== undefined && (
                        <div className="mt-1 text-[11px]">
                          <span style={{ color: 'var(--km-text-muted)' }}>Your season: </span>
                          <strong>#{entry.managedPosition ?? '—'}</strong>
                          <span style={{ color: 'var(--km-text-muted)' }}>
                            {' '}· Board target: {boardTargetLabel(entry.boardTargetPosition).toLowerCase()} ·{' '}
                          </span>
                          <strong style={{ color: entry.boardTargetMet ? 'var(--km-good)' : 'var(--km-bad)' }}>
                            {entry.boardTargetMet ? 'Target met' : 'Target missed'}
                          </strong>
                          {entry.managedPrize !== undefined && (
                            <span style={{ color: 'var(--km-text-muted)' }}> · Prize €{entry.managedPrize}k</span>
                          )}
                          {entry.managedBoardBonus !== undefined && (
                            <span style={{ color: 'var(--km-text-muted)' }}>
                              {' '}· Board bonus {entry.managedBoardBonus >= 0 ? '+' : '-'}€{Math.abs(entry.managedBoardBonus)}k
                            </span>
                          )}
                          {entry.boardCupTargetRound !== undefined && (
                            <span style={{ color: 'var(--km-text-muted)' }}>
                              {' '}· Cup target {entry.boardCupTargetMet ? 'met' : 'missed'}
                            </span>
                          )}
                          {entry.managedSponsorBonus !== undefined && (
                            <span style={{ color: 'var(--km-text-muted)' }}>
                              {' '}· Sponsor bonus +€{entry.managedSponsorBonus}k
                            </span>
                          )}
                          {entry.boardConfidence !== undefined && (
                            <span style={{ color: 'var(--km-text-muted)' }}>
                              {' '}· Board confidence {entry.boardConfidence}/100
                            </span>
                          )}
                          {entry.managedPromoted && <span style={{ color: 'var(--km-good)' }}> · Promoted</span>}
                          {entry.managedRelegated && <span style={{ color: 'var(--km-bad)' }}> · Relegated</span>}
                        </div>
                      )}
                      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {entry.awards.map((award) => {
                          const info = playerLookup.get(award.playerId);
                            return (
                            <div key={award.key} className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                              <strong style={{ color: 'var(--km-text)' }}>{award.label}:</strong>{' '}
                              {award.playerName ?? (info ? info.name : 'Unknown')} — {award.detail}
                            </div>
                          );
                        })}
                      </div>
                      {(entry.tables?.length ?? 0) > 0 && (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-[11px] font-semibold" style={{ color: 'var(--km-accent)' }}>
                            Show final tables
                          </summary>
                          <div className="mt-2 grid gap-2 md:grid-cols-2">
                            {entry.tables!.map((table) => (
                              <div key={table.division}>
                                <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                                  {leagueComps.find((c) => c.division === table.division)?.name ?? `Division ${table.division}`}
                                </div>
                                <table className="mt-1 w-full text-left text-[11px]">
                                  <thead>
                                    <tr style={{ color: 'var(--km-text-muted)' }}>
                                      <th className="py-0.5 pr-2">#</th>
                                      <th className="py-0.5 pr-2">Club</th>
                                      <th className="py-0.5 text-right">Pts</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {table.standings.map((row) => (
                                      <tr key={row.clubId} className="border-t" style={{ borderColor: 'var(--km-border)' }}>
                                        <td className="py-0.5 pr-2 font-mono">{row.position}</td>
                                        <td className="py-0.5 pr-2">{clubMap.get(row.clubId)?.name ?? 'Unknown'}</td>
                                        <td className="py-0.5 text-right font-mono font-bold">{row.points}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        );
      })()}

      {tab === 'honours' && (() => {
        const divisionLabel = (division: number) =>
          leagueComps.find((c) => c.division === division)?.name ?? `Division ${division}`;
        const clubName = (id: string | undefined) => (id ? clubMap.get(id)?.name ?? id : '—');
        return (
          <div className="space-y-3">
            <section
              className="km-card rounded-lg border"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
              aria-label="Roll of honour"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Roll of Honour
              </h2>
              {honours.seasons.length === 0 ? (
                <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
                  No completed seasons yet.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead style={{ color: 'var(--km-text-muted)' }}>
                      <tr className="border-b" style={{ borderColor: 'var(--km-border)' }}>
                        <th className="py-1 pr-2">Season</th>
                        <th className="py-1 pr-2">Division 1</th>
                        <th className="py-1 pr-2">Division 2</th>
                        <th className="py-1 pr-2">Cup</th>
                        <th className="py-1 pr-2">Super Cup</th>
                        <th className="py-1">Promoted / Relegated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...honours.seasons].reverse().map((season) => (
                        <tr
                          key={season.seasonNumber}
                          className="border-b last:border-b-0"
                          style={{ borderColor: 'var(--km-border)' }}
                        >
                          <td className="py-1 pr-2 font-mono font-bold">{season.seasonNumber}</td>
                          {[1, 2].map((division) => (
                            <td key={division} className="py-1 pr-2">
                              {clubName(season.divisionChampions.find((c) => c.division === division)?.clubId)}
                            </td>
                          ))}
                          <td className="py-1 pr-2">{clubName(season.cupWinnerClubId)}</td>
                          <td className="py-1 pr-2">{clubName(season.superCupWinnerClubId)}</td>
                          <td className="py-1">
                            {season.promotedClubIds.length > 0
                              ? `Up: ${season.promotedClubIds.map((id) => clubMap.get(id)?.name ?? id).join(', ')}`
                              : 'Up: —'}
                            {' · '}
                            {season.relegatedClubIds.length > 0
                              ? `Down: ${season.relegatedClubIds.map((id) => clubMap.get(id)?.name ?? id).join(', ')}`
                              : 'Down: —'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section
              className="km-card rounded-lg border"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
              aria-label="Club honours"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Club Honours
              </h2>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead style={{ color: 'var(--km-text-muted)' }}>
                    <tr className="border-b" style={{ borderColor: 'var(--km-border)' }}>
                      <th className="py-1 pr-2">Club</th>
                      <th className="py-1 pr-2">Division</th>
                      <th className="py-1 pr-2 text-right">D1 titles</th>
                      <th className="py-1 pr-2 text-right">D2 titles</th>
                      <th className="py-1 pr-2 text-right">Cup</th>
                      <th className="py-1 pr-2 text-right">Super Cup</th>
                      <th className="py-1 pr-2 text-right">Promoted</th>
                      <th className="py-1 text-right">Relegated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...honours.clubs]
                      .sort((a, b) => {
                        const ca = clubMap.get(a.clubId);
                        const cb = clubMap.get(b.clubId);
                        const titlesA = (a.divisionTitles[1] ?? 0) * 100 + a.cupWins * 10 + a.superCupWins;
                        const titlesB = (b.divisionTitles[1] ?? 0) * 100 + b.cupWins * 10 + b.superCupWins;
                        return (
                          titlesB - titlesA ||
                          (ca?.division ?? 9) - (cb?.division ?? 9) ||
                          (ca?.name ?? '').localeCompare(cb?.name ?? '')
                        );
                      })
                      .map((h) => {
                        const c = clubMap.get(h.clubId);
                        if (!c) return null;
                        return (
                          <tr key={h.clubId} className="border-b last:border-b-0" style={{ borderColor: 'var(--km-border)' }}>
                            <td className="py-1 pr-2 font-semibold">
                              <span className="inline-flex items-center gap-1.5">
                                <ClubBadge identity={c.identity} size={18} />
                                {c.name}
                              </span>
                            </td>
                            <td className="py-1 pr-2" style={{ color: 'var(--km-text-muted)' }}>
                              {divisionLabel(c.division)}
                            </td>
                            <td className="py-1 pr-2 text-right font-mono font-bold">{h.divisionTitles[1] ?? 0}</td>
                            <td className="py-1 pr-2 text-right font-mono">{h.divisionTitles[2] ?? 0}</td>
                            <td className="py-1 pr-2 text-right font-mono">{h.cupWins}</td>
                            <td className="py-1 pr-2 text-right font-mono">{h.superCupWins}</td>
                            <td className="py-1 pr-2 text-right font-mono">{h.promotions}</td>
                            <td className="py-1 text-right font-mono">{h.relegations}</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </section>

            <section
              className="km-card rounded-lg border"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
              aria-label="All-time top scorers"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                All-Time Top Scorers
              </h2>
              {honours.topScorers.length === 0 ? (
                <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
                  No completed seasons yet. Season top scorers are saved after each season.
                </p>
              ) : (
                <ol className="mt-2 space-y-1">
                  {honours.topScorers.map((scorer, idx) => (
                    <li
                      key={scorer.playerId}
                      className="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs"
                      style={{ backgroundColor: 'var(--km-surface)' }}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        <span className="mr-1.5 font-mono font-bold" style={{ color: 'var(--km-accent)' }}>
                          {idx + 1}.
                        </span>
                        <strong>{scorer.playerName}</strong>
                        <span style={{ color: 'var(--km-text-muted)' }}> · {scorer.clubName}</span>
                      </span>
                      <span className="shrink-0 font-mono font-bold">{scorer.goals} goals</span>
                      <span className="shrink-0 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                        {scorer.seasons} {scorer.seasons === 1 ? 'season' : 'seasons'}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        );
      })()}

      {tab === 'playoffs' && (
        <div className="space-y-3">
        <div
          className="rounded-lg border p-4"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          {selectedLeague.division !== 1 ? (
            <p className="text-xs" style={{ color: 'var(--km-text-muted)' }}>
              {selectedLeague.name} has no playoffs. The table winner is the division champion, and the top{' '}
              {promotionSpots} clubs are promoted.
            </p>
          ) : !playoffs ? (
            <p className="text-xs" style={{ color: 'var(--km-text-muted)' }}>
              Playoffs unlock automatically after Round {totalRounds}. The Top 4 clubs compete in Semi-Finals (#1 vs #4, #2 vs #3) followed by the Grand Final (with golden-goal overtime if tied).
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                  Semi-Finals
                </h3>
                {[playoffs.semi1, playoffs.semi2].map((sf) => {
                  const h = clubMap.get(sf.homeClubId)!;
                  const a = clubMap.get(sf.awayClubId)!;
                  const mine = sf.homeClubId === activeSave.managedClubId || sf.awayClubId === activeSave.managedClubId;
                  return (
                    <div key={sf.id} className="rounded-lg border p-3" style={{ backgroundColor: 'var(--km-surface)', borderColor: mine ? 'var(--km-accent)' : 'var(--km-border)' }}>
                      <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--km-text-muted)' }}>{sf.label}</div>
                      <div className="mt-2 flex items-center justify-between text-xs font-bold">
                        <span>{h.name}</span>
                        <span className="font-mono">{sf.played && sf.result ? `${sf.result.homeGoals}–${sf.result.awayGoals}` : 'vs'}</span>
                        <span>{a.name}</span>
                      </div>
                      {!sf.played && mine && (
                        <button
                          type="button"
                          onClick={() => launchMatchDay(sf.id)}
                          className="mt-2 w-full rounded py-1 text-xs font-bold"
                          style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                        >
                          Play Semi-Final
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                  Grand Final
                </h3>
                {playoffs.final ? (
                  <div className="rounded-lg border p-4" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-accent)' }}>
                    <div className="flex items-center justify-between text-sm font-extrabold">
                      <span>{clubMap.get(playoffs.final.homeClubId)?.name}</span>
                      <span className="font-mono">
                        {playoffs.final.played && playoffs.final.result
                          ? `${playoffs.final.result.homeGoals}–${playoffs.final.result.awayGoals}`
                          : 'vs'}
                      </span>
                      <span>{clubMap.get(playoffs.final.awayClubId)?.name}</span>
                    </div>
                    {!playoffs.final.played &&
                      (playoffs.final.homeClubId === activeSave.managedClubId ||
                        playoffs.final.awayClubId === activeSave.managedClubId) && (
                        <button
                          type="button"
                          onClick={() => launchMatchDay(playoffs.final!.id)}
                          className="mt-3 w-full rounded py-1.5 text-xs font-bold"
                          style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                        >
                          Play Grand Final
                        </button>
                      )}
                    {playoffs.championClubId && (
                      <div className="mt-3 space-y-2">
                        <div className="rounded p-2 text-center text-xs font-extrabold" style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}>
                          Champion: {clubMap.get(playoffs.championClubId)?.name}!
                        </div>
                        {selectedLeague.id === managedLeague.id && managedSeasonDecided && (
                          <button
                            type="button"
                            onClick={() => void startNextSeason()}
                            className="w-full rounded py-1.5 text-xs font-bold"
                            style={{ backgroundColor: 'var(--km-secondary)', color: '#fff' }}
                          >
                            Start Season {activeSave.world.seasonNumber + 1} →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs" style={{ color: 'var(--km-text-muted)' }}>
                    Waiting for Semi-Final winners.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
        {promotionPlayoff && (() => {
          const pf = promotionPlayoff.fixture;
          const h = clubMap.get(pf.homeClubId);
          const a = clubMap.get(pf.awayClubId);
          if (!h || !a) return null;
          const mine = pf.homeClubId === activeSave.managedClubId || pf.awayClubId === activeSave.managedClubId;
          return (
            <section
              className="km-card rounded-lg border p-3"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: mine ? 'var(--km-accent)' : 'var(--km-border)' }}
              aria-label="Promotion play-off"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Promotion Play-off · {h.name} vs {a.name}
              </div>
              <p className="mt-1 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                {a.name} go up with a win. {h.name} stay up with a win.
              </p>
              <div className="mt-2 flex items-center justify-between gap-3 text-xs font-bold">
                <span>{h.name}</span>
                {pf.played && pf.result ? (
                  <span className="rounded px-2 py-1 font-mono" style={{ backgroundColor: 'var(--km-surface)' }}>
                    {pf.result.homeGoals} – {pf.result.awayGoals}
                  </span>
                ) : mine ? (
                  <button
                    type="button"
                    onClick={() => launchMatchDay(pf.id)}
                    className="rounded px-2 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                  >
                    Play
                  </button>
                ) : (
                  <span className="font-mono" style={{ color: 'var(--km-text-muted)' }}>
                    vs
                  </span>
                )}
                <span>{a.name}</span>
              </div>
            </section>
          );
        })()}
        </div>
      )}

      {/* Post-match report modal */}
      {report && (() => {
        const h = clubMap.get(report.homeClubId);
        const a = clubMap.get(report.awayClubId);
        const topPlayers = Object.values(report.playerStats)
          .filter((ps) => ps.secondsPlayed > 0)
          .sort((x, y) => y.matchRating - x.matchRating)
          .slice(0, 8);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Match report">
            <div
              className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-lg border p-4"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                    Match Report · Round {report.round}{report.stage && report.stage !== 'regular' ? ` · ${report.stage.replace('_', ' ')}` : ''}
                  </div>
                  <div className="mt-1 text-base font-extrabold">
                    {h?.name} {report.homeGoals} – {report.awayGoals} {a?.name}
                    {report.wentToOvertime ? ' (OT)' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReport(null)}
                  aria-label="Close match report"
                  className="rounded p-1 hover:opacity-80"
                  style={{ color: 'var(--km-text-muted)' }}
                >
                  <IconClose size={16} />
                </button>
              </div>

              {report.teamStats && (
                <div className="mt-3 grid grid-cols-3 gap-1 text-[11px]">
                  {([
                    ['Shots', String(report.teamStats.home.shotsAttempted), String(report.teamStats.away.shotsAttempted)],
                    ['Free passes', `${report.teamStats.home.freePassesAwarded} (${report.teamStats.home.freePassGoals})`, `${report.teamStats.away.freePassesAwarded} (${report.teamStats.away.freePassGoals})`],
                    ['Penalties', `${report.teamStats.home.penaltiesScored}/${report.teamStats.home.penaltiesAwarded}`, `${report.teamStats.away.penaltiesScored}/${report.teamStats.away.penaltiesAwarded}`],
                    ['Rebounds', String(report.teamStats.home.offensiveRebounds + report.teamStats.home.defensiveRebounds), String(report.teamStats.away.offensiveRebounds + report.teamStats.away.defensiveRebounds)],
                    ['Steals', String(report.teamStats.home.steals), String(report.teamStats.away.steals)],
                    ['Turnovers', String(report.teamStats.home.turnovers), String(report.teamStats.away.turnovers)],
                  ] as Array<[string, string, string]>).map(([label, hv, av]) => (
                    <div key={label} className="col-span-3 grid grid-cols-3 rounded px-2 py-1" style={{ backgroundColor: 'var(--km-surface)' }}>
                      <span className="font-mono font-bold">{hv}</span>
                      <span className="text-center" style={{ color: 'var(--km-text-muted)' }}>{label}</span>
                      <span className="text-right font-mono font-bold">{av}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <h3 className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                    Key Events
                  </h3>
                  <ul className="mt-1.5 max-h-64 space-y-1 overflow-y-auto pr-1 text-[11px]">
                    {(report.events ?? []).map((ev, idx) => (
                      <li key={`${ev.second}-${ev.type}-${idx}`} className="rounded px-2 py-1" style={{ backgroundColor: 'var(--km-surface)' }}>
                        <span className="mr-1.5 font-mono font-bold" style={{ color: 'var(--km-accent)' }}>
                          {formatClock(ev.second)}
                        </span>
                        {ev.text}
                      </li>
                    ))}
                    {(report.events ?? []).length === 0 && (
                      <li className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                        No timeline saved for this match.
                      </li>
                    )}
                  </ul>
                </div>
                <div>
                  <h3 className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                    Top Ratings
                  </h3>
                  <table className="mt-1.5 w-full text-left text-[11px]">
                    <tbody>
                      {topPlayers.map((ps) => {
                        const info = playerLookup.get(ps.playerId);
                        return (
                          <tr key={ps.playerId} className="border-b last:border-b-0" style={{ borderColor: 'var(--km-border)' }}>
                            <td className="py-1 pr-2 font-mono text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                              {info?.code}
                            </td>
                            <td className="py-1 pr-2">{info?.name ?? 'Unknown'}</td>
                            <td className="py-1 pr-2 text-right font-mono">{ps.goals}G {ps.assists}A</td>
                            <td className="py-1 text-right">
                              <MatchRatingPill value={ps.matchRating} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

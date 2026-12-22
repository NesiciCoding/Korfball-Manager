import { TUNING } from '../../engine';
import {
  boardTargetLabel,
  buildClubSeasonRecords,
  buildManagerTrophyCase,
  createManagerCareer,
  cupTargetLabel,
  getCupCompetition,
  getLeagueCompetitions,
  managerWinRate,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';
import { IconTrophy } from '../components/Icons';

export function HistoryView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const club = getManagedClub();
  if (!activeSave || !club) return null;

  const history = activeSave.seasonHistory ?? [];
  const records = buildClubSeasonRecords(history, club.id, activeSave.managedClubId);
  const trophies = buildManagerTrophyCase(history, activeSave.managedClubId);
  const career = activeSave.managerCareer ?? createManagerCareer(club.tier);
  const clubMap = new Map(
    [...activeSave.world.clubs, ...(activeSave.world.internationalClubs ?? [])].map((c) => [c.id, c]),
  );
  const leagueComps = getLeagueCompetitions(activeSave.world);
  const cupComp = getCupCompetition(activeSave.world);
  const divisionName = (division?: number) =>
    division === undefined
      ? '—'
      : (leagueComps.find((c) => c.division === division)?.name ?? `Division ${division}`);
  const cupTargetLabelFor = (round?: number) =>
    round === undefined || !cupComp
      ? '—'
      : cupTargetLabel(round, cupComp.cup.totalRounds, cupComp.cup.playInRound ?? false);

  const legends = (activeSave?.clubLegends ?? []).filter((l) => l.clubId === activeSave?.managedClubId);

  return (
    <div className="space-y-3">
      {/* Manager career trophy case */}
      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        aria-label="Manager trophy case"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Manager Trophy Case
            </h2>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
              Career record of {activeSave.managerName}. Trophies won with any club.
            </p>
          </div>
          <div
            className="rounded-md border px-3 py-1.5 text-right"
            style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
          >
            <div className="text-[10px] uppercase" style={{ color: 'var(--km-text-muted)' }}>
              Reputation
            </div>
            <div className="font-mono text-lg font-black" style={{ color: 'var(--km-accent)' }}>
              {career.reputation}
            </div>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([
            ['Seasons', career.seasons],
            ['Win rate', `${Math.round(managerWinRate(career) * 100)}%`],
            ['League titles', career.leagueTitles],
            ['Cup wins', career.cupWins],
            ['Continental Cups', career.continentalWins ?? 0],
            ['Super Cups', career.superCupWins],
            ['Promotions', career.promotions],
          ] as Array<[string, string | number]>).map(([label, value]) => (
            <div
              key={label}
              className="rounded border px-2 py-1.5 text-center"
              style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
            >
              <div className="font-mono text-sm font-extrabold tabular-nums">{value}</div>
              <div className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                {label}
              </div>
            </div>
          ))}
        </div>
        {trophies.length === 0 ? (
          <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
            No trophies yet. Win the league, the National Cup or the Super Cup to fill the case.
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {trophies.map((tier, index) => {
              const trophyClub = tier.clubId ? clubMap.get(tier.clubId) : undefined;
              const label =
                tier.type === 'league'
                  ? `League title · ${divisionName(tier.division)}`
                  : tier.type === 'cup'
                    ? 'National Cup'
                    : tier.type === 'continental'
                      ? 'Continental Cup'
                      : 'Super Cup';
              return (
                <span
                  key={`${tier.seasonNumber}-${tier.type}-${index}`}
                  className="flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--km-surface)',
                    borderColor: 'var(--km-accent)',
                    color: 'var(--km-accent)',
                  }}
                >
                  <IconTrophy size={12} />
                  Season {tier.seasonNumber} · {label}
                  {trophyClub ? (
                    <span style={{ color: 'var(--km-text-muted)' }}>· {trophyClub.name}</span>
                  ) : null}
                </span>
              );
            })}
          </div>
        )}
      </section>

      {/* Club season-by-season record */}
      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        aria-label="Club season record"
      >
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
          {club.name} · Season Record
        </h2>
        <p className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
          Every season at this club: final position, points, top scorer and board target result.
        </p>
        {records.length === 0 ? (
          <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
            No completed seasons yet. Finish a season to add the first record.
          </p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="km-table w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr style={{ color: 'var(--km-text-muted)' }}>
                  <th className="px-2 py-1.5 font-semibold">Season</th>
                  <th className="px-2 py-1.5 font-semibold">Division</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Pos</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Pts</th>
                  <th className="px-2 py-1.5 font-semibold">Top scorer</th>
                  <th className="px-2 py-1.5 font-semibold">League target</th>
                  <th className="px-2 py-1.5 font-semibold">Cup target</th>
                  <th className="px-2 py-1.5 font-semibold">Result</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => {
                  const badges: string[] = [];
                  if (record.leagueTitle) badges.push('Champions');
                  if (record.cupWinner) badges.push('Cup winners');
                  if (record.continentalCupWinner) badges.push('Continental Cup');
                  if (record.superCupWinner) badges.push('Super Cup');
                  if (record.promoted) badges.push('Promoted');
                  if (record.relegated) badges.push('Relegated');
                  return (
                    <tr
                      key={record.seasonNumber}
                      className="border-t"
                      style={{ borderColor: 'var(--km-border)' }}
                    >
                      <td className="px-2 py-1.5 font-mono font-bold">{record.seasonNumber}</td>
                      <td className="px-2 py-1.5">{divisionName(record.division)}</td>
                      <td className="px-2 py-1.5 text-right font-mono font-bold">
                        {record.position !== undefined ? `#${record.position}` : '—'}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono">{record.points ?? '—'}</td>
                      <td className="px-2 py-1.5">
                        {record.topScorer
                          ? `${record.topScorer.playerName} (${record.topScorer.goals})`
                          : '—'}
                      </td>
                      <td className="px-2 py-1.5">
                        {record.boardTargetPosition !== undefined ? (
                          <>
                            {record.boardTargetPosition === 1
                              ? 'Win the league'
                              : boardTargetLabel(record.boardTargetPosition)}{' '}
                            <span
                              className="font-bold"
                              style={{
                                color:
                                  record.boardTargetMet === undefined
                                    ? 'var(--km-text-muted)'
                                    : record.boardTargetMet
                                      ? 'var(--km-good)'
                                      : 'var(--km-bad)',
                              }}
                            >
                              · {record.boardTargetMet ? 'Met' : 'Missed'}
                            </span>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        {record.cupTargetRound !== undefined && cupComp ? (
                          <>
                            {cupTargetLabelFor(record.cupTargetRound)}{' '}
                            <span
                              className="font-bold"
                              style={{
                                color:
                                  record.cupTargetMet === undefined
                                    ? 'var(--km-text-muted)'
                                    : record.cupTargetMet
                                      ? 'var(--km-good)'
                                      : 'var(--km-bad)',
                              }}
                            >
                              · {record.cupTargetMet ? 'Met' : 'Missed'}
                            </span>
                          </>
                        ) : record.cupTargetMet !== undefined ? (
                          <span
                            className="font-bold"
                            style={{ color: record.cupTargetMet ? 'var(--km-good)' : 'var(--km-bad)' }}
                          >
                            {record.cupTargetMet ? 'Met' : 'Missed'}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        {badges.length > 0 ? (
                          <span className="flex flex-wrap gap-1">
                            {badges.map((badge) => (
                              <span
                                key={badge}
                                className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                                style={{
                                  backgroundColor: 'var(--km-surface)',
                                  color:
                                    badge === 'Relegated' ? 'var(--km-bad)' : 'var(--km-good)',
                                }}
                              >
                                {badge}
                              </span>
                            ))}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
          Club legends
        </h2>
        {legends.length === 0 ? (
          <p className="mt-2 text-xs">
            No legends yet. A player who retires after {TUNING.coaching.legendMatches} matches or{' '}
            {TUNING.coaching.legendGoals} goals for you joins the hall of fame.
          </p>
        ) : (
          <ul className="mt-2 space-y-1 text-xs">
            {legends.map((l) => (
              <li key={l.playerId}>
                <strong>{l.name}</strong> · {l.seasons} seasons, {l.matches} matches, {l.goals} goals · retired after season{' '}
                {l.retiredAfterSeason}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

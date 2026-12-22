/** The play-off matches of the managed team's class, played out one fixture at a time. */
import type { LeagueCompetition, LeagueWorld, PlayoffsCompetition, PlayoffTie } from '../types';
import { getLeagueCompetitions, getPlayoffsCompetition } from './competitions';
import { tiesFor, TITLE_TIES, type TieSide } from './pyramid/playoffs';
import { computeStandings } from './standings';

export const PLAYOFFS_COMPETITION_ID = 'playoffs';

const STAGE = { semi: 'playoff_semi', final: 'playoff_final', promotion: 'promotion_playoff' } as const;

/** Ranked team ids of one league competition. */
export function leagueTable(comp: LeagueCompetition) {
  const ids = new Set(comp.schedule.fixtures.flatMap((f) => [f.homeClubId, f.awayClubId]));
  return computeStandings([...ids], comp.schedule.fixtures);
}

export const leagueFinished = (comp: LeagueCompetition) => comp.schedule.fixtures.every((f) => f.played);

/** Wins of one side in the played matches of a tie. */
export function tieWins(tie: PlayoffTie, teamId: string): number {
  return tie.fixtures.filter(
    (f) => f.result && (f.result.homeGoals > f.result.awayGoals ? f.homeClubId : f.awayClubId) === teamId,
  ).length;
}

/**
 * Creates the play-offs when the regular season is over, decides finished ties and
 * adds the next match of every running series. Safe to call after every match.
 */
export function advancePlayoffs(world: LeagueWorld): PlayoffsCompetition | undefined {
  const leagues = getLeagueCompetitions(world);
  let playoffs = getPlayoffsCompetition(world);
  if (!playoffs) {
    const specs = leagues[0] ? tiesFor(leagues[0].classId) : [];
    if (specs.length === 0 || !leagues.every(leagueFinished)) return undefined;
    playoffs = {
      id: PLAYOFFS_COMPETITION_ID,
      name: 'Play-offs',
      kind: 'playoffs',
      seasonNumber: world.seasonNumber,
      ties: specs.map((spec) => ({ spec, fixtures: [] })),
    };
    world.competitions.push(playoffs);
  }
  const rounds = leagues[0]!.schedule.totalRegularRounds;
  const winners = new Map<string, string | undefined>();
  const side = (s: TieSide) => {
    if ('winnerOf' in s) return winners.get(s.winnerOf);
    const comp = leagues.find((c) => c.classId === s.classId && c.poule === s.poule);
    return comp ? leagueTable(comp)[s.position - 1]?.clubId : undefined;
  };
  for (const tie of playoffs.ties) {
    tie.highId ??= side(tie.spec.high);
    tie.lowId ??= side(tie.spec.low);
    const { highId, lowId } = tie;
    if (highId && lowId && !tie.winnerId) {
      const needed = tie.spec.bestOf === 3 ? 2 : 1;
      if (tieWins(tie, highId) >= needed) tie.winnerId = highId;
      else if (tieWins(tie, lowId) >= needed) tie.winnerId = lowId;
      else if (tie.fixtures.every((f) => f.played)) {
        const game = tie.fixtures.length;
        const lowAtHome = game === 1;
        // Ties that wait for an earlier series come after its three possible matches.
        const after = 'winnerOf' in tie.spec.high ? 3 : 0;
        tie.fixtures.push({
          id: `s${world.seasonNumber}-${tie.spec.id}-g${game + 1}`,
          round: rounds + after + game + 1,
          stage: STAGE[tie.spec.kind],
          homeClubId: lowAtHome ? lowId : highId,
          awayClubId: lowAtHome ? highId : lowId,
          label: tie.spec.bestOf === 3 ? `${tie.spec.label}, match ${game + 1}` : tie.spec.label,
          played: false,
        });
      }
    }
    winners.set(tie.spec.id, tie.winnerId);
  }
  return playoffs;
}

/** True when the regular season and every play-off tie of the group are decided. */
export function seasonDecided(world: LeagueWorld): boolean {
  const leagues = getLeagueCompetitions(world);
  if (!leagues.every(leagueFinished)) return false;
  if (tiesFor(leagues[0]!.classId).length === 0) return true;
  return getPlayoffsCompetition(world)?.ties.every((t) => t.winnerId) ?? false;
}

/** Winner of the title final, or the table leader in a class without play-offs. */
export function leagueChampion(world: LeagueWorld, comp: LeagueCompetition): string | undefined {
  const final = TITLE_TIES[comp.classId];
  if (final) return getPlayoffsCompetition(world)?.ties.find((t) => t.spec.id === final)?.winnerId;
  return leagueFinished(comp) ? leagueTable(comp)[0]?.clubId : undefined;
}

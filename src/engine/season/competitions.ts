import type {
  Club,
  Competition,
  ContinentalCupCompetition,
  CupCompetition,
  Fixture,
  LeagueCompetition,
  LeagueWorld,
  PlayoffsCompetition,
  SeasonSchedule,
  SuperCupCompetition,
} from '../types';

export const LEAGUE_COMPETITION_ID = 'league';
export const CUP_COMPETITION_ID = 'national-cup';
/** Id prefix of lower divisions: Division 2 is 'division-2', Division 3 is 'division-3'. */
export const DIVISION_COMPETITION_PREFIX = 'division-';

/** Competition id for a division (Division 1 keeps the id 'league'). */
export function divisionCompetitionId(division: number): string {
  return division <= 1 ? LEAGUE_COMPETITION_ID : `${DIVISION_COMPETITION_PREFIX}${division}`;
}

/** All league competitions (divisions) of a world, top division first. */
export function getLeagueCompetitions(world: LeagueWorld): LeagueCompetition[] {
  return world.competitions
    .filter((c): c is LeagueCompetition => c.kind === 'league')
    .sort((a, b) => a.division - b.division);
}

/** Returns the top division of a world. */
export function getLeagueCompetition(world: LeagueWorld): LeagueCompetition {
  const top = getLeagueCompetitions(world)[0];
  if (!top) throw new Error('World has no league competition.');
  return top;
}

/** Returns the league competition of one division, or undefined when it does not exist. */
export function getDivisionCompetition(world: LeagueWorld, division: number): LeagueCompetition | undefined {
  return getLeagueCompetitions(world).find((c) => c.division === division);
}

/** Returns the league competition that a club plays in. */
export function getLeagueForClub(world: LeagueWorld, clubId: string): LeagueCompetition {
  const found = getLeagueCompetitions(world).find((c) =>
    c.schedule.fixtures.some((f) => f.homeClubId === clubId || f.awayClubId === clubId),
  );
  return found ?? getLeagueCompetition(world);
}

/** Returns the league fixtures of the top league. */
export function getLeagueSchedule(world: LeagueWorld): SeasonSchedule {
  return getLeagueCompetition(world).schedule;
}

/** Returns the national cup competition of a world, or undefined when there is none. */
export function getCupCompetition(world: LeagueWorld): CupCompetition | undefined {
  return world.competitions.find((c): c is CupCompetition => c.kind === 'cup');
}

/** Returns the continental cup competition of a world, or undefined when there is none. */
export function getContinentalCupCompetition(world: LeagueWorld): ContinentalCupCompetition | undefined {
  return world.competitions.find((c): c is ContinentalCupCompetition => c.kind === 'continental_cup');
}

/** Finds a club by id in the domestic leagues or the international guest clubs. */
export function findClubById(world: LeagueWorld, clubId: string): Club | undefined {
  return world.clubs.find((c) => c.id === clubId) ?? world.internationalClubs?.find((c) => c.id === clubId);
}

/** Returns the super cup competition of a world, or undefined when there is none. */
export function getSuperCupCompetition(world: LeagueWorld): SuperCupCompetition | undefined {
  return world.competitions.find((c): c is SuperCupCompetition => c.kind === 'supercup');
}

/** Returns the play-offs of a world, or undefined before they start. */
export function getPlayoffsCompetition(world: LeagueWorld): PlayoffsCompetition | undefined {
  return world.competitions.find((c): c is PlayoffsCompetition => c.kind === 'playoffs');
}

/** Lists every fixture of one competition (league, playoffs or cup). */
export function listCompetitionFixtures(competition: Competition): Fixture[] {
  if (competition.kind === 'league') return [...competition.schedule.fixtures];
  if (competition.kind === 'playoffs') return competition.ties.flatMap((t) => t.fixtures);
  if (competition.kind === 'supercup') return [competition.fixture];
  return competition.cup.rounds.flatMap((round) => round.fixtures);
}

/** Lists every fixture of every competition in the world. */
export function listAllFixtures(world: LeagueWorld): Fixture[] {
  return world.competitions.flatMap(listCompetitionFixtures);
}

/** Finds one fixture by id in any competition. */
export function findFixture(world: LeagueWorld, fixtureId: string): Fixture | undefined {
  for (const competition of world.competitions) {
    const found = listCompetitionFixtures(competition).find((f) => f.id === fixtureId);
    if (found) return found;
  }
  return undefined;
}

/** Finds the competition that owns a fixture. */
export function findCompetitionForFixture(world: LeagueWorld, fixtureId: string): Competition | undefined {
  return world.competitions.find((competition) =>
    listCompetitionFixtures(competition).some((f) => f.id === fixtureId),
  );
}

/**
 * Career worlds on the indoor pyramid. Only the teams the managed team can meet
 * have a squad (`world.clubs`); the rest are a name and a strength rating.
 */
import { clamp, SeededRng } from '../rng';
import { TUNING } from '../tuning';
import { getOverallRating } from '../match/tactics';
import { buildDefaultTactics } from '../season/aiManager';
import { buildAffiliates } from '../season/clubFamily';
import { generateCup } from '../season/cup';
import { generateContinentalCup, selectContinentalParticipants } from '../season/continentalCup';
import { assignRivalries } from '../season/rivalries';
import { generateDoubleRoundRobin } from '../season/scheduler';
import { divisionCompetitionId } from '../season/competitions';
import { clubTemplate, TEMPLATE_CLUBS } from '../season/pyramid/identity';
import { economyLevel, youthAges, youthHandicap } from '../season/pyramid/levels';
import { playedTogether, tiesFor } from '../season/pyramid/playoffs';
import { createPyramid, type PyramidState } from '../season/pyramid/season';
import { classDef, classSize, PYRAMID, type ClassId } from '../season/pyramid/structure';
import type { PyramidTeam } from '../season/pyramid/transitions';
import type { Club, LeagueCompetition, LeagueWorld, PyramidWorld } from '../types';
import { createClubRoster, generateInternationalClubs } from './worldGen';

export const CLUB_COUNT = PYRAMID.filter((c) => c.ladder === 'standard').reduce((n, c) => n + classSize(c.id), 0);

export function toPyramidWorld(state: PyramidState): PyramidWorld {
  return { season: state.season, teams: [...state.teams.values()], poules: state.poules };
}

export function toPyramidState(world: PyramidWorld): PyramidState {
  return {
    season: world.season,
    teams: new Map(world.teams.map((t) => [t.id, { ...t }])),
    poules: world.poules,
  };
}

const clubIndex = (clubId: string) => Number(clubId.replace('club-', '')) - 1;

/** Every team of a club carries the club name; only the number and age group differ. */
export function teamName(team: PyramidTeam): string {
  const name = clubTemplate(clubIndex(team.clubId)).name;
  if (team.category === 'first' || team.category === 'reserve') return `${name} ${team.number}`;
  return `${name} ${team.category.toUpperCase()}-${team.number}`;
}

/** Squad strength on the same scale as the pyramid ratings: the best eight players. */
export function squadStrength(club: Club): number {
  const best = club.roster.map(getOverallRating).sort((a, b) => b - a).slice(0, 8);
  return best.reduce((sum, r) => sum + r, 0) / Math.max(1, best.length);
}

/** Class a team plays in, or undefined when it has no place this season. */
export function classOfTeam(pyramid: Pick<PyramidWorld, 'poules'>, teamId: string): ClassId | undefined {
  return PYRAMID.find((c) => pyramid.poules[c.id].some((poule) => poule.includes(teamId)))?.id;
}

/**
 * The poules that need squads: the managed team's poule, or every poule of its
 * class (and the coupled class) when play-offs cross poules.
 */
export function managedGroup(
  pyramid: Pick<PyramidWorld, 'poules'>,
  teamId: string,
): Array<{ classId: ClassId; poule: number; teamIds: string[] }> {
  const own = classOfTeam(pyramid, teamId);
  if (!own) throw new Error(`Team ${teamId} has no class.`);
  const all = tiesFor(own).length > 0;
  return playedTogether(own).flatMap((classId) =>
    pyramid.poules[classId]
      .map((teamIds, poule) => ({ classId, poule, teamIds }))
      .filter((p) => all || p.teamIds.includes(teamId)),
  );
}

/** A new squad for a team, sized to its pyramid strength. */
export function createTeamClub(team: PyramidTeam, classId: ClassId, seed: number, season: number): Club {
  const rng = new SeededRng((seed ^ (season * 2246822519)) >>> 0);
  for (const ch of team.id) rng.int(0, ch.charCodeAt(0));
  const template = clubTemplate(clubIndex(team.clubId));
  const ages = youthAges(classId);
  // createClubRoster takes a strength tier; 49 + 4.5 per tier is the squad mean.
  // The first teams of the template clubs start exactly at their tier.
  const isTemplate = season === 1 && team.category === 'first' && clubIndex(team.clubId) < TEMPLATE_CLUBS;
  const level = isTemplate ? template.tier : (team.strength - 54) / 4.5;
  // Squads made later get their own player ids, so a returning opponent never reuses one.
  const prefix = season > 1 ? `${team.id}-s${season}` : team.id;
  const roster = createClubRoster(rng, prefix, level, template.culture, ages ?? undefined);
  const span = TUNING.contracts.initialMaxYears - TUNING.contracts.initialMinYears + 1;
  roster.forEach((player, idx) => {
    // Youth players stay until they are too old for the class.
    player.contractEnd = ages ? season + 10 : season - 1 + TUNING.contracts.initialMinYears + (idx % span);
  });
  // The tier says how strong the team is for its age group.
  const tier = clamp(Math.round(level + youthHandicap(classId) / 4.5), 1, 5);
  return {
    id: team.id,
    name: teamName(team),
    identity: { ...template.identity },
    tier,
    division: economyLevel(classId),
    classId,
    roster,
    defaultTactics: buildDefaultTactics(roster),
    budget: TUNING.economy.budgetBase + tier * TUNING.economy.budgetPerTier,
    trainingFocus: 'balanced',
    facilityLevel: 1,
    culture: template.culture,
  };
}

/** League competitions of a group. The managed poule is 'league' (the League 2 poule 'division-2'). */
export function groupLeagues(
  group: ReadonlyArray<{ classId: ClassId; poule: number; teamIds: readonly string[] }>,
  managedTeamId: string,
  season: number,
): LeagueCompetition[] {
  const coupled = group.some((p) => p.classId === 'kl');
  let extra = 0;
  return group.map((p) => {
    const def = classDef(p.classId);
    const managed = p.teamIds.includes(managedTeamId);
    const id = coupled
      ? divisionCompetitionId(p.classId === 'kl' ? 1 : 2)
      : managed
        ? divisionCompetitionId(1)
        : `poule-${++extra}`;
    const prefix = id === divisionCompetitionId(1) ? '' : `${id}-`;
    const pouleName = def.poules > 1 ? ` ${String.fromCharCode(65 + p.poule)}` : '';
    return {
      id,
      name: `${def.name}${pouleName}`,
      kind: 'league',
      division: economyLevel(p.classId),
      classId: p.classId,
      poule: p.poule,
      seasonNumber: season,
      schedule: generateDoubleRoundRobin(p.teamIds, season, prefix),
    };
  });
}

/** True when the group is the Korfbal League pair, which also plays the cups. */
export function playsCups(group: ReadonlyArray<{ classId: ClassId }>): boolean {
  return group.some((p) => p.classId === 'kl');
}

/**
 * Creates a new career world. `managedTeamId` decides which squads are built;
 * the first 20 clubs (`club-1` .. `club-20`) start in the two Korfbal Leagues.
 */
/** Stable squad order: by club number, then team. */
export const byTeamId = (a: { id: string }, b: { id: string }) =>
  a.id.localeCompare(b.id, 'en', { numeric: true });

export function generateLeagueWorld(seed = 20261220, managedTeamId = 'club-1'): LeagueWorld {
  const state = createPyramid(startingClubs(), seed);
  const pyramid = toPyramidWorld(state);
  const group = managedGroup(pyramid, managedTeamId);
  const clubs = group.flatMap((p) =>
    p.teamIds.map((id) => createTeamClub(state.teams.get(id)!, p.classId, seed, 1)),
  );
  clubs.sort(byTeamId);
  assignRivalries(clubs);
  const competitions: LeagueWorld['competitions'] = groupLeagues(group, managedTeamId, 1);
  const world: LeagueWorld = {
    name: 'Dutch indoor korfball',
    seasonNumber: 1,
    seed,
    clubs,
    affiliates: buildAffiliates(pyramid, managedTeamId, clubs, [], seed, 1),
    internationalClubs: generateInternationalClubs(seed),
    competitions,
    pyramid,
  };
  if (playsCups(group)) {
    const rounds = (competitions[0] as LeagueCompetition).schedule.totalRegularRounds;
    competitions.push(generateCup(clubs, 1, rounds, new SeededRng((seed ^ 0x51f15e) >>> 0)));
    competitions.push(
      generateContinentalCup(
        selectContinentalParticipants(world),
        world.internationalClubs!.map((c) => c.id),
        1,
        rounds,
        new SeededRng((seed ^ 0xc0a7) >>> 0),
      ),
    );
  }
  return world;
}

/** The clubs in starting order (strongest first), with their pyramid strength. */
export function startingClubs(): Array<{ id: string; strength: number }> {
  return Array.from({ length: CLUB_COUNT }, (_, i) => ({
    id: `club-${i + 1}`,
    // The template clubs keep their tier; below them strength falls steadily.
    strength: i < TEMPLATE_CLUBS ? 54 + clubTemplate(i).tier * 4.5 : 60 - ((i - 20) * 17) / (CLUB_COUNT - 21),
  }));
}

/** End of the season on the pyramid: results for every class and the group of next season. */
import { SeededRng } from '../rng';
import { LEAGUE_DEFAULTS } from '../constants';
import {
  byTeamId,
  classOfTeam,
  createTeamClub,
  managedGroup,
  squadStrength,
  teamName,
  toPyramidState,
} from '../generator/pyramidWorld';
import { generatePlayer } from '../generator/worldGen';
import type { Club, Gender, LeagueWorld, Player } from '../types';
import { getLeagueCompetitions, getPlayoffsCompetition } from './competitions';
import { economyLevel, youthAges } from './pyramid/levels';
import { rankPoule, type PouleRow } from './pyramid/ranking';
import { simulatePyramidSeason, type PyramidSeasonResult, type PyramidState } from './pyramid/season';
import { classDef, ladderClasses, type ClassId } from './pyramid/structure';

/** Seed of the background results of a season, shared by the tables shown during it. */
export function pyramidSeed(world: Pick<LeagueWorld, 'seed' | 'seasonNumber'>): number {
  return (world.seed ^ Math.imul(world.seasonNumber, 0x9e3779b1)) >>> 0;
}

/**
 * Settles the whole pyramid: the matches played in the game count, every other
 * class is simulated, and all teams move by the KNKV rules.
 */
export function concludeSeason(world: LeagueWorld): PyramidSeasonResult {
  const state = toPyramidState(world.pyramid);
  for (const club of world.clubs) {
    const team = state.teams.get(club.id);
    if (team) team.strength = squadStrength(club);
  }
  const tables: Partial<Record<ClassId, Array<PouleRow[] | undefined>>> = {};
  for (const comp of getLeagueCompetitions(world)) {
    const played = comp.schedule.fixtures.filter((f) => f.played && f.result);
    // A league that never started (a skipped season) is simulated like the others.
    if (played.length === 0) continue;
    const poule = (tables[comp.classId] ??= []);
    poule[comp.poule] = rankPoule(
      state.poules[comp.classId][comp.poule]!,
      played.map((f) => ({
        homeId: f.homeClubId,
        awayId: f.awayClubId,
        homeGoals: f.result!.homeGoals,
        awayGoals: f.result!.awayGoals,
      })),
    );
  }
  const tieWinners: Record<string, string> = {};
  for (const tie of getPlayoffsCompetition(world)?.ties ?? []) {
    if (tie.winnerId) tieWinners[tie.spec.id] = tie.winnerId;
  }
  return simulatePyramidSeason(state, pyramidSeed(world), undefined, { tables, tieWinners });
}

/**
 * The managed team always keeps a place. When it drops out of the A category, it
 * takes a wildcard for the lowest class of its ladder.
 */
export function ensurePlace(state: PyramidState, teamId: string): void {
  if (classOfTeam(state, teamId)) return;
  const team = state.teams.get(teamId)!;
  const ladder = team.category === 'first' ? 'standard' : team.category;
  const lowest = ladderClasses(ladder).at(-1)!;
  const poules = state.poules[lowest.id];
  // Take the place of the weakest team in a poule without a team of the same club.
  const spots = poules
    .flatMap((ids, poule) => ids.map((id, at) => ({ id, at, poule })))
    .filter((s) => !poules[s.poule]!.some((id) => state.teams.get(id)!.clubId === team.clubId))
    .sort((a, b) => state.teams.get(a.id)!.strength - state.teams.get(b.id)!.strength);
  const spot = spots[0];
  if (spot) poules[spot.poule]![spot.at] = teamId;
}

/** Players over the age limit leave a youth team, and new young players fill the squad. */
function renewYouthSquad(club: Club, ages: [number, number], season: number, seed: number): Player[] {
  const rng = new SeededRng((seed ^ Math.imul(season, 0x2c1b3c6d)) >>> 0);
  for (const ch of club.id) rng.int(0, ch.charCodeAt(0));
  const roster = club.roster.filter((p) => p.age <= ages[1]);
  const roles = ['shooter', 'rebounder', 'playmaker', 'allrounder'] as const;
  for (const gender of ['F', 'M'] as Gender[]) {
    const have = roster.filter((p) => p.gender === gender).length;
    for (let i = have; i < LEAGUE_DEFAULTS.SQUAD_MIN_PER_GENDER; i++) {
      const player = generatePlayer(
        rng,
        `${club.id}-intake-s${season}-${gender.toLowerCase()}${i + 1}`,
        gender,
        roles[i % roles.length]!,
        club.tier,
        false,
        [ages[0], ages[0]],
        club.culture,
      );
      player.contractEnd = season + 10;
      roster.push(player);
    }
  }
  return roster;
}

/**
 * The squads of next season around the managed team. Teams the game already
 * knows keep their (developed) squad; new opponents get a fresh one.
 */
export function regroupClubs(
  developed: readonly Club[],
  state: PyramidState,
  managedTeamId: string,
  seed: number,
) {
  const season = state.season;
  const known = new Map(developed.map((c) => [c.id, c]));
  const group = managedGroup(state, managedTeamId);
  const clubs = group.flatMap((poule) =>
    poule.teamIds.map((id): Club => {
      const team = state.teams.get(id)!;
      const club = known.get(id);
      if (!club) return createTeamClub(team, poule.classId, seed, season);
      const ages = youthAges(poule.classId);
      return {
        ...club,
        name: teamName(team),
        classId: poule.classId,
        division: economyLevel(poule.classId),
        roster: ages ? renewYouthSquad(club, ages, season, seed) : club.roster,
      };
    }),
  );
  clubs.sort(byTeamId);
  return { group, clubs };
}

/** "Korfbal League", "U17 1e klasse" and so on. */
export const className = (classId: ClassId) => classDef(classId).name;

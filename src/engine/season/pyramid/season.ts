/** Builds the pyramid and plays one indoor season: poules, play-offs and movement. */
import { youthHandicap } from './levels';
import { SeededRng } from '../../rng';
import { rankPoule, type PouleMatch, type PouleRow } from './ranking';
import { classSize, PYRAMID, type ClassId } from './structure';
import { ALL_TIES, KL_PROMOTION_TIE, resolveTies, TITLE_TIES } from './playoffs';
import {
  emptyMembers,
  nextSeasonMembers,
  renumberTeams,
  type ClassMembers,
  type ClassTables,
  type PyramidTeam,
  type TeamCategory,
} from './transitions';
import { generateDoubleRoundRobin } from '../scheduler';

export interface PyramidState {
  season: number;
  teams: Map<string, PyramidTeam>;
  /** Poules of this season: team ids per class and poule. */
  poules: Record<ClassId, string[][]>;
}

/** Plays one match. Without draws the function must return a winner. */
export type PlayMatch = (home: PyramidTeam, away: PyramidTeam, allowDraw: boolean) => {
  homeGoals: number;
  awayGoals: number;
};

export interface PyramidSeasonResult {
  tables: ClassTables;
  /** National champion per class that has play-offs for the title. */
  champions: Partial<Record<ClassId, string>>;
  klPromotionWinner: string;
  next: PyramidState;
}

const HOME_ADVANTAGE = 0.8;

/** Fast rating based result for matches that are not played on the court. */
export function quickResult(rng: SeededRng): PlayMatch {
  return (home, away, allowDraw) => {
    const edge = (home.strength - away.strength) * 0.2 + HOME_ADVANTAGE;
    const goals = (mean: number) => Math.max(5, Math.round(rng.gaussian(mean, 3.5)));
    let homeGoals = goals(20 + edge / 2);
    let awayGoals = goals(20 - edge / 2);
    if (!allowDraw && homeGoals === awayGoals) {
      if (rng.chance(0.5 + edge / 20)) homeGoals += 1;
      else awayGoals += 1;
    }
    return { homeGoals, awayGoals };
  };
}

/** Spreads teams over poules so that no poule holds two teams of one club (rule 5). */
function drawPoules(
  ids: readonly string[],
  count: number,
  teams: ReadonlyMap<string, PyramidTeam>,
  rng: SeededRng,
): string[][] {
  const byClub = new Map<string, string[]>();
  for (const id of ids) {
    const club = teams.get(id)!.clubId;
    byClub.set(club, [...(byClub.get(club) ?? []), id]);
  }
  const groups = [...byClub.values()]
    .map((group) => ({ group, key: rng.next() }))
    .sort((a, b) => b.group.length - a.group.length || a.key - b.key);
  const poules: string[][] = Array.from({ length: count }, () => []);
  groups.flatMap((g) => g.group).forEach((id, i) => poules[i % count]!.push(id));
  return poules;
}

function drawAll(members: ClassMembers, teams: ReadonlyMap<string, PyramidTeam>, rng: SeededRng) {
  return Object.fromEntries(
    PYRAMID.map((c) => [c.id, drawPoules(members[c.id], c.poules, teams, rng)]),
  ) as PyramidState['poules'];
}

/** Number of teams per category needed to fill every class, plus a wildcard pool. */
const POOL: Record<'u19' | 'u17' | 'u15', number> = { u19: 150, u17: 130, u15: 130 };

/**
 * Creates the first season. `clubs` must be ordered from strongest to weakest and
 * hold one club per standard class place; club i gets the i-th standard place.
 */
export function createPyramid(
  clubs: ReadonlyArray<{ id: string; strength: number }>,
  seed: number,
): PyramidState {
  const standard = PYRAMID.filter((c) => c.ladder === 'standard');
  const needed = standard.reduce((n, c) => n + classSize(c.id), 0);
  if (clubs.length !== needed) throw new Error(`The pyramid needs ${needed} clubs (got ${clubs.length}).`);
  const rng = new SeededRng(seed);
  const teams = new Map<string, PyramidTeam>();
  const members = emptyMembers();

  const add = (club: { id: string; strength: number }, category: TeamCategory, number: number, gap: number) => {
    const id = category === 'first' ? club.id : `${club.id}-${category}-${number}`;
    teams.set(id, { id, clubId: club.id, category, number, strength: club.strength - gap + rng.gaussian(0, 2) });
    return id;
  };
  const fillLadder = (ladder: string, ids: string[]) => {
    let at = 0;
    for (const c of PYRAMID.filter((x) => x.ladder === ladder)) {
      members[c.id] = ids.slice(at, at + classSize(c.id));
      at += classSize(c.id);
    }
  };
  /** Strongest teams first. */
  const ordered = (ids: string[]) => ids.sort((a, b) => teams.get(b)!.strength - teams.get(a)!.strength);

  fillLadder('standard', clubs.map((c) => add(c, 'first', 1, 0)));

  // Every club has a second team; the strongest clubs also field a third team, so
  // that the reserve classes have their real size.
  const reservePlaces = PYRAMID.filter((c) => c.ladder === 'reserve').reduce((n, c) => n + classSize(c.id), 0);
  const reserves = clubs.map((c) => add(c, 'reserve', 2, 8));
  reserves.push(...clubs.slice(0, reservePlaces - clubs.length).map((c) => add(c, 'reserve', 3, 16)));
  // Rule 4: the reserve Korfbal League starts with the second teams of the League clubs.
  const leagueReserves = new Set(members.kl.map((id) => `${id}-reserve-2`));
  fillLadder('reserve', [
    ...reserves.filter((id) => leagueReserves.has(id)),
    ...ordered(reserves.filter((id) => !leagueReserves.has(id))),
  ]);

  for (const [category, total] of Object.entries(POOL) as Array<['u19' | 'u17' | 'u15', number]>) {
    // Youth teams are weaker than the senior teams of their club.
    const gap = youthHandicap(`${category}-hk` as ClassId);
    const first = clubs.slice(0, Math.min(total, clubs.length)).map((c) => add(c, category, 1, gap));
    const second = clubs.slice(0, total - first.length).map((c) => add(c, category, 2, gap + 8));
    fillLadder(category, ordered([...first, ...second]));
  }

  // Keep the club rules when the strength order put two teams of one club together.
  const youthTop: ClassId[] = ['u19-hk', 'u17-hk', 'u15-hk'];
  for (const classId of youthTop) {
    const lower = PYRAMID[PYRAMID.findIndex((c) => c.id === classId) + 1];
    members[classId].forEach((id, i) => {
      if (teams.get(id)!.number === 1 || !lower || lower.ladder !== teams.get(id)!.category) return;
      const j = members[lower.id].findIndex((other) => teams.get(other)!.number === 1);
      [members[classId][i], members[lower.id][j]] = [members[lower.id][j]!, id];
    });
  }

  renumberTeams(members, teams);
  return { season: 1, teams, poules: drawAll(members, teams, rng) };
}

/** Fixtures of one poule: everyone plays everyone home and away, up to a round. */
function playPoule(
  state: PyramidState,
  ids: readonly string[],
  play: PlayMatch,
  untilRound = Number.POSITIVE_INFINITY,
): PouleRow[] {
  const matches: PouleMatch[] = generateDoubleRoundRobin(ids, state.season)
    .fixtures.filter((f) => f.round <= untilRound)
    .map((f) => ({
      homeId: f.homeClubId,
      awayId: f.awayClubId,
      ...play(state.teams.get(f.homeClubId)!, state.teams.get(f.awayClubId)!, true),
    }));
  return rankPoule(ids, matches);
}

/** Each poule has its own random stream, so a table looks the same every time it is shown. */
function pouleRng(seed: number, classId: ClassId, poule: number): SeededRng {
  let hash = seed ^ 0x2545f491;
  for (const ch of `${classId}:${poule}`) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x85ebca6b);
  return new SeededRng(hash >>> 0);
}

/** Table of a background poule after a number of rounds, as the season end will see it. */
export function pouleTable(
  state: PyramidState,
  seed: number,
  classId: ClassId,
  poule: number,
  untilRound?: number,
): PouleRow[] {
  return playPoule(state, state.poules[classId][poule]!, quickResult(pouleRng(seed, classId, poule)), untilRound);
}

/** Results that were already decided on the court. */
export interface FixedResults {
  /** Final ranked tables per class and poule. */
  tables?: Partial<Record<ClassId, Array<PouleRow[] | undefined>>>;
  /** Winners per tie id. */
  tieWinners?: Record<string, string>;
}

/** Plays a whole season and returns the tables, champions and next season. */
export function simulatePyramidSeason(
  state: PyramidState,
  seed: number,
  play?: PlayMatch,
  fixed: FixedResults = {},
): PyramidSeasonResult {
  const rng = new SeededRng((seed ^ 0x5eed) >>> 0);
  const fallback = play ?? quickResult(rng);
  const teams = state.teams;
  const team = (id: string) => teams.get(id)!;

  const tables = {} as ClassTables;
  for (const c of PYRAMID) {
    tables[c.id] = state.poules[c.id].map(
      (ids, poule) =>
        fixed.tables?.[c.id]?.[poule] ??
        (play ? playPoule(state, ids, play) : pouleTable(state, seed, c.id, poule)),
    );
  }

  const single = (home: string, away: string): string => {
    const r = fallback(team(home), team(away), false);
    return r.homeGoals > r.awayGoals ? home : away;
  };
  const at = (classId: ClassId, poule: number, position: number) => tables[classId][poule]![position - 1]!.teamId;
  const winners = resolveTies(ALL_TIES, at, single);
  // Ties the manager played on the court overrule the simulated ones.
  for (const [id, winner] of Object.entries(fixed.tieWinners ?? {})) winners.set(id, winner);

  const champions: Partial<Record<ClassId, string>> = {};
  for (const [classId, tieId] of Object.entries(TITLE_TIES) as Array<[ClassId, string]>) {
    champions[classId] = winners.get(tieId)!;
  }
  const klPromotionWinner = winners.get(KL_PROMOTION_TIE)!;

  const nextTeams = new Map([...teams].map(([id, x]) => [id, { ...x }]));
  const members = nextSeasonMembers({ tables, klPromotionWinner }, nextTeams);
  renumberTeams(members, nextTeams);
  return {
    tables,
    champions,
    klPromotionWinner,
    next: { season: state.season + 1, teams: nextTeams, poules: drawAll(members, nextTeams, rng) },
  };
}

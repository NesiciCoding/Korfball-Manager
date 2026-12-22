/**
 * The other teams of the managed team's club. Their squads live in
 * `world.affiliates`, so players can move up from youth to senior korfball.
 */
import { SeededRng } from '../rng';
import { getOverallRating } from '../match/tactics';
import { generatePlayer } from '../generator/worldGen';
import { classOfTeam, createTeamClub, teamName } from '../generator/pyramidWorld';
import { LEAGUE_DEFAULTS } from '../constants';
import { TUNING } from '../tuning';
import type { Club, Gender, LeagueWorld, Player, PyramidWorld } from '../types';
import { buildDefaultTactics } from './aiManager';
import { academyLevel, academyQualityBoost } from './academy';
import { economyLevel, youthAges } from './pyramid/levels';
import { classDef, ladderClasses, type ClassId } from './pyramid/structure';
import type { PyramidTeam, TeamCategory } from './pyramid/transitions';

/** Club teams from the youngest to the oldest step of the pathway. */
export const PATHWAY: readonly TeamCategory[] = ['u15', 'u17', 'u19', 'reserve', 'first'];

/** Age limits of the youth categories. */
const MAX_AGE: Partial<Record<TeamCategory, number>> = { u15: 14, u17: 16, u19: 18 };

/** Position on the pathway: the age group or senior level first, then the team number. */
const rank = (t: PyramidTeam) => PATHWAY.indexOf(t.category) * 100 - t.number;

/** Every team of the club of this team, from the youngest and lowest to the first team. */
export function familyTeams(pyramid: Pick<PyramidWorld, 'teams'>, teamId: string): PyramidTeam[] {
  const own = pyramid.teams.find((t) => t.id === teamId);
  if (!own) return [];
  return pyramid.teams.filter((t) => t.clubId === own.clubId).sort((a, b) => rank(a) - rank(b));
}

/** Class of a team, or the lowest class of its ladder when it has no A-category place. */
function squadClass(pyramid: Pick<PyramidWorld, 'poules'>, team: PyramidTeam): ClassId {
  return (
    classOfTeam(pyramid, team.id) ??
    ladderClasses(team.category === 'first' ? 'standard' : team.category).at(-1)!.id
  );
}

/**
 * Squads for every family team that is not already in `clubs`. Known squads are
 * kept; missing ones are created.
 */
export function buildAffiliates(
  pyramid: PyramidWorld,
  managedTeamId: string,
  clubs: readonly Club[],
  known: readonly Club[],
  seed: number,
  season: number,
): Club[] {
  const byId = new Map(known.map((c) => [c.id, c]));
  return familyTeams(pyramid, managedTeamId)
    .filter((team) => !clubs.some((c) => c.id === team.id))
    .map((team) => {
      const classId = squadClass(pyramid, team);
      const old = byId.get(team.id);
      if (!old) return createTeamClub(team, classId, seed, season);
      return { ...old, name: teamName(team), classId, division: economyLevel(classId) };
    });
}

const count = (club: Club, gender: Gender) => club.roster.filter((p) => p.gender === gender).length;

/**
 * Adds a player to a squad. A full squad keeps the better player, unless the
 * squad belongs to the manager: then nobody is pushed out.
 */
function join(target: Club, player: Player, keepOwnPlayers: boolean): boolean {
  if (count(target, player.gender) < LEAGUE_DEFAULTS.SQUAD_MAX_PER_GENDER) {
    target.roster.push(player);
    return true;
  }
  if (keepOwnPlayers) return false;
  const weakest = target.roster
    .filter((p) => p.gender === player.gender)
    .sort((a, b) => getOverallRating(a) - getOverallRating(b))[0]!;
  if (getOverallRating(weakest) >= getOverallRating(player)) return false;
  target.roster[target.roster.indexOf(weakest)] = player;
  return true;
}

/** Age groups in order; the first team and the reserves are both senior korfball. */
const step = (t: PyramidTeam) => ['u15', 'u17', 'u19'].indexOf(t.category) + 1 || 4;

/**
 * Moves players who are too old for their youth team to the next team of the
 * club. Changes the rosters of the given squads. Returns the players who joined
 * the managed team.
 */
export function promoteGraduates(
  pyramid: PyramidWorld,
  familyTeamId: string,
  squads: readonly Club[],
  managedTeamId: string,
  nextSeason: number,
): Player[] {
  const byId = new Map(squads.map((c) => [c.id, c]));
  const family = familyTeams(pyramid, familyTeamId).filter((t) => byId.has(t.id));
  const joined: Player[] = [];
  // Oldest first, so the places they leave are free for the group below.
  for (const category of ['u19', 'u17', 'u15'] as const) {
    for (const team of family.filter((t) => t.category === category).reverse()) {
      const squad = byId.get(team.id)!;
      const leavers = squad.roster
        .filter((p) => p.age > MAX_AGE[category]!)
        .sort((a, b) => getOverallRating(b) - getOverallRating(a));
      squad.roster = squad.roster.filter((p) => p.age <= MAX_AGE[category]!);
      for (const player of leavers) {
        // The next age group up that the player is young enough for, best team first.
        const above = family
          .filter(
            (t) =>
              PATHWAY.indexOf(t.category) > PATHWAY.indexOf(category) && player.age <= (MAX_AGE[t.category] ?? 99),
          )
          .sort((a, b) => step(a) - step(b) || a.number - b.number);
        // A coach of a senior team gets the first pick of the U19 leavers.
        if (category === 'u19') above.sort((a, b) => Number(b.id === managedTeamId) - Number(a.id === managedTeamId));
        for (const next of above) {
          const youth = MAX_AGE[next.category] !== undefined;
          const moved = {
            ...player,
            contractEnd: youth ? nextSeason + 10 : nextSeason + TUNING.contracts.renewalYears - 1,
          };
          if (!join(byId.get(next.id)!, moved, next.id === managedTeamId)) continue;
          if (next.id === managedTeamId) joined.push(moved);
          break;
        }
      }
    }
  }
  return joined;
}

/**
 * Tops a squad up to the minimum size with new young players. Their level
 * follows the team's strength, not its rank inside the class.
 */
export function refillSquad(
  club: Club,
  ages: [number, number],
  level: number,
  season: number,
  seed: number,
): Player[] {
  const rng = new SeededRng((seed ^ Math.imul(season, 0x2c1b3c6d)) >>> 0);
  for (const ch of club.id) rng.int(0, ch.charCodeAt(0));
  const roster = [...club.roster];
  const roles = ['shooter', 'rebounder', 'playmaker', 'allrounder'] as const;
  for (const gender of ['F', 'M'] as Gender[]) {
    const have = roster.filter((p) => p.gender === gender).length;
    for (let i = have; i < LEAGUE_DEFAULTS.SQUAD_MIN_PER_GENDER; i++) {
      const player = generatePlayer(
        rng,
        `${club.id}-intake-s${season}-${gender.toLowerCase()}${i + 1}`,
        gender,
        roles[i % roles.length]!,
        level,
        false,
        [ages[0], ages[0]],
        club.culture,
      );
      player.contractEnd = youthAges(club.classId!) ? season + 10 : season + TUNING.contracts.renewalYears - 1;
      roster.push(player);
    }
  }
  return roster;
}

/** Player level (in tiers) of a new young player for a team of this strength. */
export const squadLevel = (strength: number) => (strength - 54) / 4.5;

/** The managed club's academy also raises the level of the club's other new youngsters. */
export function familyBoost(managed: Club | undefined): number {
  return managed ? academyQualityBoost(academyLevel(managed)) : 0;
}

/** Affiliate squads after the season rollover: full, renewed and with valid tactics. */
export function settleAffiliates(
  affiliates: readonly Club[],
  pyramid: PyramidWorld,
  managed: Club | undefined,
  season: number,
  seed: number,
): Club[] {
  return affiliates.map((club) => {
    const team = pyramid.teams.find((t) => t.id === club.id)!;
    const ages = youthAges(club.classId!);
    const strength = team.strength + familyBoost(managed) * 4.5;
    const roster = refillSquad(club, ages ?? [18, 19], squadLevel(strength), season, seed).map((p) =>
      !ages && (p.contractEnd ?? 0) < season ? { ...p, contractEnd: season + TUNING.contracts.renewalYears - 1 } : p,
    );
    return { ...club, roster, defaultTactics: buildDefaultTactics(roster, club.defaultTactics) };
  });
}

/**
 * The family teams the managed team can call players up from: the ones below it
 * on the pathway. A youth team only takes players within its age limit.
 */
export function callUpSources(world: LeagueWorld, managedTeamId: string): Club[] {
  const family = familyTeams(world.pyramid, managedTeamId);
  const own = family.find((t) => t.id === managedTeamId);
  if (!own) return [];
  return family
    .filter((t) => rank(t) < rank(own))
    .flatMap((t) => world.affiliates?.find((c) => c.id === t.id) ?? []);
}

/** Why a player cannot be called up, or null when the call-up is allowed. */
export function callUpBlock(world: LeagueWorld, managedTeamId: string, playerId: string): string | null {
  const managed = world.clubs.find((c) => c.id === managedTeamId);
  const source = callUpSources(world, managedTeamId).find((c) => c.roster.some((p) => p.id === playerId));
  const player = source?.roster.find((p) => p.id === playerId);
  if (!managed || !source || !player) return 'That player cannot be called up.';
  const ages = managed.classId ? youthAges(managed.classId) : null;
  if (ages && player.age > ages[1]) return `Too old for this team (maximum age ${ages[1]}).`;
  if (count(managed, player.gender) >= LEAGUE_DEFAULTS.SQUAD_MAX_PER_GENDER) {
    return `Squad limit reached (max ${LEAGUE_DEFAULTS.SQUAD_MAX_PER_GENDER} per gender).`;
  }
  if (count(source, player.gender) <= 4) return `${source.name} cannot spare this player.`;
  return null;
}

/** Moves a player from an affiliate team into the managed squad. */
export function callUp(world: LeagueWorld, managedTeamId: string, playerId: string): LeagueWorld {
  if (callUpBlock(world, managedTeamId, playerId)) return world;
  const source = callUpSources(world, managedTeamId).find((c) => c.roster.some((p) => p.id === playerId))!;
  const player = source.roster.find((p) => p.id === playerId)!;
  const managed = world.clubs.find((c) => c.id === managedTeamId)!;
  const youth = managed.classId ? youthAges(managed.classId) : null;
  const moved = {
    ...player,
    contractEnd: youth ? world.seasonNumber + 10 : world.seasonNumber + TUNING.contracts.renewalYears - 1,
  };
  const roster = [...managed.roster, moved];
  return {
    ...world,
    clubs: world.clubs.map((c) =>
      c.id === managedTeamId ? { ...c, roster, defaultTactics: buildDefaultTactics(roster, c.defaultTactics) } : c,
    ),
    affiliates: world.affiliates!.map((c) =>
      c.id === source.id ? { ...c, roster: c.roster.filter((p) => p.id !== playerId) } : c,
    ),
  };
}

/** Name of the class an affiliate plays in, for the club teams list. */
export function affiliateClassName(world: LeagueWorld, club: Club): string {
  return classOfTeam(world.pyramid, club.id) ? classDef(club.classId!).name : 'Outside the A category';
}

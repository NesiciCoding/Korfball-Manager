/**
 * Moves every team to its class of next season, following the KNKV promotion and
 * relegation regulation. Rule numbers in comments refer to that regulation.
 */
import { compareAcrossPoules, type PouleRow } from './ranking';
import { classDef, classSize, PYRAMID, type ClassId, type Ladder } from './structure';

export type TeamCategory = 'first' | 'reserve' | 'u19' | 'u17' | 'u15';

export interface PyramidTeam {
  id: string;
  clubId: string;
  category: TeamCategory;
  /** Team number within its club and category (1 = highest team). */
  number: number;
  strength: number;
}

/** Ranked tables per class: one ranked list of rows per poule. */
export type ClassTables = Record<ClassId, PouleRow[][]>;

/** Team ids per class. */
export type ClassMembers = Record<ClassId, string[]>;

export interface SeasonOutcome {
  tables: ClassTables;
  /** Winner of the Korfbal League / Korfbal League 2 promotion match. */
  klPromotionWinner: string;
}

export function emptyMembers(): ClassMembers {
  return Object.fromEntries(PYRAMID.map((c) => [c.id, [] as string[]])) as unknown as ClassMembers;
}

/** Teams at one table position (1 = winner) of every poule, best first (rule 6). */
function atPosition(tables: ClassTables, id: ClassId, position: number): string[] {
  return tables[id]
    .flatMap((poule) => (poule[position - 1] ? [poule[position - 1]!] : []))
    .sort(compareAcrossPoules)
    .map((r) => r.teamId);
}

function atPositions(tables: ClassTables, id: ClassId, ...positions: number[]): string[] {
  return positions.flatMap((p) => atPosition(tables, id, p));
}

interface Ladders {
  clubOf: (teamId: string) => string;
  /** True when adding the team would give its club more than one team per poule (rule 5). */
  blocked: (members: readonly string[], teamId: string, classId: ClassId) => boolean;
}

function ladderRules(teams: ReadonlyMap<string, PyramidTeam>): Ladders {
  const clubOf = (id: string) => teams.get(id)!.clubId;
  return {
    clubOf,
    blocked: (members, teamId, classId) =>
      members.filter((m) => clubOf(m) === clubOf(teamId)).length >= classDef(classId).poules,
  };
}

/**
 * Promotes the poule winners (or the next best ranked positions) into a class.
 * When a winner may not go up, the number 2 of that poule may (rules 2b and 3c).
 */
function promote(
  next: ClassMembers,
  tables: ClassTables,
  from: ClassId,
  to: ClassId,
  rules: Ladders,
  assigned: Set<string>,
  positions = 1,
  eligible: (teamId: string) => boolean = () => true,
): void {
  const poules = [...tables[from]].sort((a, b) => compareAcrossPoules(a[0]!, b[0]!));
  for (const poule of poules) {
    let places = positions;
    for (const row of poule.slice(0, positions + 1)) {
      if (places === 0) break;
      const id = row.teamId;
      if (assigned.has(id) || !eligible(id) || rules.blocked(next[to], id, to)) continue;
      next[to].push(id);
      assigned.add(id);
      places -= 1;
    }
  }
}

function place(next: ClassMembers, to: ClassId, ids: readonly string[], assigned: Set<string>): void {
  for (const id of ids) {
    if (assigned.has(id)) continue;
    next[to].push(id);
    assigned.add(id);
  }
}

function standardLadder(outcome: SeasonOutcome, rules: Ladders, next: ClassMembers): void {
  const t = outcome.tables;
  const done = new Set<string>();
  const winner = outcome.klPromotionWinner;

  // Korfbal League: 1-8 stay, the KL2 champion and the promotion match winner join.
  place(next, 'kl', [...atPositions(t, 'kl', 1, 2, 3, 4, 5, 6, 7, 8), ...atPosition(t, 'kl2', 1), winner], done);
  // Korfbal League 2: the loser of the promotion match ends up here.
  place(next, 'kl2', [...atPosition(t, 'kl', 10), ...atPosition(t, 'kl', 9),
    ...atPositions(t, 'kl2', 2, 3, 4, 5, 6, 7, 8)], done);
  promote(next, t, 'hk', 'kl2', rules, done);
  place(next, 'hk', [...atPositions(t, 'kl2', 9, 10), ...atPositions(t, 'hk', 2, 3, 4, 5, 6)], done);
  promote(next, t, 'ok', 'hk', rules, done);
  place(next, 'ok', [...atPositions(t, 'hk', 7, 8), ...atPositions(t, 'ok', 2, 3, 4, 5, 6)], done);
  promote(next, t, '1e', 'ok', rules, done);
  place(next, '1e', [...atPositions(t, 'ok', 7, 8), ...atPositions(t, '1e', 2, 3, 4, 5, 6)], done);
  promote(next, t, '2e', '1e', rules, done, 2);
  place(next, '2e', [...atPositions(t, '1e', 7, 8), ...atPositions(t, '2e', 3, 4, 5, 6)], done);
  // 3e klasse: every winner and the 6 best numbers 2 go up.
  promote(next, t, '3e', '2e', rules, done);
  place(next, '2e', atPosition(t, '3e', 2).filter((id) => !done.has(id)).slice(0, 6), done);
  place(next, '3e', [...atPositions(t, '2e', 7, 8), ...atPositions(t, '3e', 2, 3, 4, 5, 6, 7, 8)], done);
}

/**
 * Fills a class that is short of teams (rules 2a and 3a), taking in turn the best
 * number 7, number 2 of the class below, number 8 and number 3 of the class below.
 */
function fill(
  next: ClassMembers,
  tables: ClassTables,
  classId: ClassId,
  lower: ClassId,
  down: string[],
  rules: Ladders,
  assigned: Set<string>,
  keep: [number, number],
  rise: [number, number],
): void {
  const kept = (position: number) => atPosition(tables, classId, position).filter((id) => down.includes(id));
  const risen = (position: number) => atPosition(tables, lower, position).filter((id) => !assigned.has(id));
  // Korfbal League 2 keeps both its numbers 9 and 10 before anyone goes up (rule 2a).
  const sources =
    classDef(classId).poules === 1
      ? [() => kept(keep[0]), () => kept(keep[1]), () => risen(rise[0]), () => risen(rise[1])]
      : [() => kept(keep[0]), () => risen(rise[0]), () => kept(keep[1]), () => risen(rise[1])];
  let idle = 0;
  for (let i = 0; next[classId].length < classSize(classId) && idle < sources.length; i++) {
    const id = sources[i % sources.length]!().find((c) => !rules.blocked(next[classId], c, classId));
    if (!id) {
      idle += 1;
      continue;
    }
    idle = 0;
    const at = down.indexOf(id);
    if (at >= 0) down.splice(at, 1);
    next[classId].push(id);
    assigned.add(id);
  }
  // When the club rule blocks every preferred team, take the next best that fits.
  const rest = [...down, ...tables[lower].flat().sort(compareAcrossPoules).map((r) => r.teamId)];
  for (const id of rest) {
    if (next[classId].length >= classSize(classId)) break;
    if ((assigned.has(id) && !down.includes(id)) || rules.blocked(next[classId], id, classId)) continue;
    const at = down.indexOf(id);
    if (at >= 0) down.splice(at, 1);
    next[classId].push(id);
    assigned.add(id);
  }
}

/**
 * Rule 5: a club with too many teams in a class keeps its best ones (lowest team
 * number) and the others move down.
 */
function dropExtraTeams(
  next: ClassMembers,
  teams: ReadonlyMap<string, PyramidTeam>,
  classId: ClassId,
  down: string[],
  assigned: Set<string>,
): void {
  const count = new Map<string, number>();
  for (const id of [...next[classId]].sort((a, b) => teams.get(a)!.number - teams.get(b)!.number)) {
    const club = teams.get(id)!.clubId;
    const n = (count.get(club) ?? 0) + 1;
    count.set(club, n);
    if (n <= classDef(classId).poules) continue;
    next[classId].splice(next[classId].indexOf(id), 1);
    down.push(id);
    assigned.delete(id);
  }
}

/**
 * Moves the weakest stayers down while a class holds too many teams. The regulation
 * states this for the reserve Korfbal League 2 and reserve Hoofdklasse; we apply the
 * reserve Hoofdklasse form (worst number 6 first) to the lower reserve classes too.
 */
function trim(
  next: ClassMembers,
  tables: ClassTables,
  classId: ClassId,
  down: string[],
  assigned: Set<string>,
): void {
  const stayers = (position: number) => atPosition(tables, classId, position);
  // Many teams dropping in at once can push the cut far up the table.
  const positions = classDef(classId).poules === 1 ? [8, 7, 6, 5, 4, 3, 2, 1] : [6, 5, 4, 3, 2, 1];
  for (const position of positions) {
    for (const id of stayers(position).reverse()) {
      if (next[classId].length <= classSize(classId)) return;
      const at = next[classId].indexOf(id);
      if (at < 0) continue;
      next[classId].splice(at, 1);
      down.push(id);
      assigned.delete(id);
    }
  }
}

function reserveLadder(
  outcome: SeasonOutcome,
  teams: ReadonlyMap<string, PyramidTeam>,
  rules: Ladders,
  next: ClassMembers,
): void {
  const t = outcome.tables;
  const done = new Set<string>();

  // Rules 4 and 5: the reserve Korfbal League follows the first teams.
  for (const firstId of next.kl) {
    const club = teams.get(firstId)!.clubId;
    const best = [...teams.values()]
      .filter((x) => x.clubId === club && x.category === 'reserve')
      .sort((a, b) => a.number - b.number)[0];
    if (best) place(next, 'r-kl', [best.id], done);
  }

  // Reserve Korfbal League 2.
  place(next, 'r-kl2', atPositions(t, 'r-kl', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10), done);
  place(next, 'r-kl2', atPositions(t, 'r-kl2', 1, 2, 3, 4, 5, 6, 7, 8), done);
  promote(next, t, 'r-hk', 'r-kl2', rules, done);
  let down = atPositions(t, 'r-kl2', 9, 10).filter((id) => !done.has(id));
  dropExtraTeams(next, teams, 'r-kl2', down, done);
  trim(next, t, 'r-kl2', down, done);
  fill(next, t, 'r-kl2', 'r-hk', down, rules, done, [9, 10], [2, 3]);

  /** One class with promotion of the winners and relegation of numbers 7 and 8. */
  const middle = (classId: ClassId, lower: ClassId) => {
    place(next, classId, down, done);
    place(next, classId, atPositions(t, classId, 2, 3, 4, 5, 6), done);
    promote(next, t, lower, classId, rules, done);
    const relegated = atPositions(t, classId, 7, 8).filter((id) => !done.has(id));
    dropExtraTeams(next, teams, classId, relegated, done);
    trim(next, t, classId, relegated, done);
    fill(next, t, classId, lower, relegated, rules, done, [7, 8], [2, 3]);
    down = relegated;
  };
  middle('r-hk', 'r-ok');
  middle('r-ok', 'r-1e');
  middle('r-1e', 'r-2e');

  // Reserve 2e and 3e klasse: numbers 5-8 leave the A category, wildcards refill.
  place(next, 'r-2e', down, done);
  place(next, 'r-2e', atPositions(t, 'r-2e', 2, 3, 4), done);
  promote(next, t, 'r-3e', 'r-2e', rules, done);
  place(next, 'r-3e', atPositions(t, 'r-3e', 2, 3, 4), done);
}

function youthLadders(
  outcome: SeasonOutcome,
  teams: ReadonlyMap<string, PyramidTeam>,
  rules: Ladders,
  next: ClassMembers,
): void {
  const t = outcome.tables;
  const done = new Set<string>();
  // Rule 4: only first youth teams play in a youth Hoofdklasse.
  const firstOnly = (id: string) => teams.get(id)!.number === 1;

  place(next, 'u19-hk', atPositions(t, 'u19-hk', 1, 2, 3, 4), done);
  promote(next, t, 'u19-ok', 'u19-hk', rules, done, 1, firstOnly);
  place(next, 'u19-ok', atPositions(t, 'u19-ok', 1, 2, 3, 4), done);
  promote(next, t, 'u19-1e', 'u19-ok', rules, done);
  place(next, 'u19-1e', [...atPositions(t, 'u19-hk', 5, 6, 7, 8), ...atPositions(t, 'u19-1e', 1, 2, 3, 4)], done);

  place(next, 'u17-hk', atPositions(t, 'u17-hk', 1, 2, 3, 4), done);
  promote(next, t, 'u17-1e', 'u17-hk', rules, done, 1, firstOnly);
  place(next, 'u17-1e', atPositions(t, 'u17-1e', 1, 2, 3, 4), done);

  place(next, 'u15-hk', atPositions(t, 'u15-hk', 1, 2, 3, 4), done);
  promote(next, t, 'u15-1e', 'u15-hk', rules, done, 1, firstOnly);
  place(next, 'u15-1e', atPositions(t, 'u15-1e', 1, 2, 3, 4), done);
}

/**
 * Fills the open places of the wildcard classes with the strongest teams that have
 * no place yet. The KNKV decides wildcards on a strength indication.
 */
export function awardWildcards(next: ClassMembers, teams: ReadonlyMap<string, PyramidTeam>): void {
  const rules = ladderRules(teams);
  const placed = new Set(Object.values(next).flat());
  const wildcardClasses: ClassId[] = ['r-2e', 'r-3e', 'u19-hk', 'u19-ok', 'u19-1e', 'u17-hk', 'u17-1e', 'u15-hk', 'u15-1e'];
  for (const classId of wildcardClasses) {
    const ladder: Ladder = classDef(classId).ladder;
    const youthTop = classId.endsWith('-hk') && ladder !== 'reserve';
    const candidates = [...teams.values()]
      .filter((x) => x.category === ladder && !placed.has(x.id) && (!youthTop || x.number === 1))
      .sort((a, b) => b.strength - a.strength || a.id.localeCompare(b.id));
    for (const team of candidates) {
      if (next[classId].length >= classSize(classId)) break;
      if (rules.blocked(next[classId], team.id, classId)) continue;
      next[classId].push(team.id);
      placed.add(team.id);
    }
  }
}

/** Class membership of the next season. */
export function nextSeasonMembers(
  outcome: SeasonOutcome,
  teams: ReadonlyMap<string, PyramidTeam>,
): ClassMembers {
  const next = emptyMembers();
  const rules = ladderRules(teams);
  standardLadder(outcome, rules, next);
  reserveLadder(outcome, teams, rules, next);
  youthLadders(outcome, teams, rules, next);
  awardWildcards(next, teams);
  return next;
}

/**
 * Numbers reserve and youth teams by the class they play in (competitiehandboek
 * 7.4.1), so a higher numbered team never plays above a lower numbered one.
 * Strength moves with the team's players, so it stays with the team id.
 */
export function renumberTeams(members: ClassMembers, teams: ReadonlyMap<string, PyramidTeam>): void {
  const level = new Map<string, number>();
  PYRAMID.forEach((c, i) => members[c.id].forEach((id) => level.set(id, i)));
  const groups = new Map<string, PyramidTeam[]>();
  for (const team of teams.values()) {
    if (team.category === 'first') continue;
    const key = `${team.clubId}|${team.category}`;
    groups.set(key, [...(groups.get(key) ?? []), team]);
  }
  for (const group of groups.values()) {
    const numbers = group.map((g) => g.number).sort((a, b) => a - b);
    group
      .sort((a, b) => (level.get(a.id) ?? PYRAMID.length) - (level.get(b.id) ?? PYRAMID.length) || a.number - b.number)
      .forEach((team, i) => (team.number = numbers[i]!));
  }
}

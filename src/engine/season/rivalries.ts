import type { Club, Fixture, LeagueWorld } from '../types';

type RivalClubLike = Pick<Club, 'id' | 'division' | 'tier'> & {
  identity?: Pick<Club['identity'], 'city'>;
  country?: string;
};

function normaliseCity(club: RivalClubLike): string {
  return (club.identity?.city ?? '').trim().toLowerCase();
}

function pair(map: Record<string, string>, a: RivalClubLike, b: RivalClubLike): void {
  map[a.id] = b.id;
  map[b.id] = a.id;
}

/**
 * Gives every club one rival. Clubs in the same city are paired first; the
 * other clubs are paired within their division (then by id) so every pair is
 * deterministic and symmetric. An odd leftover club has no rival.
 */
export function computeRivalPairs(clubs: readonly RivalClubLike[]): Record<string, string> {
  const map: Record<string, string> = {};
  const assigned = new Set<string>();
  const sorted = [...clubs].sort((a, b) => a.id.localeCompare(b.id));
  const byCity = new Map<string, RivalClubLike[]>();
  for (const club of sorted) {
    const city = normaliseCity(club);
    if (!city) continue;
    const list = byCity.get(city) ?? [];
    list.push(club);
    byCity.set(city, list);
  }
  for (const city of [...byCity.keys()].sort()) {
    const group = byCity.get(city)!;
    const available = group.filter((c) => !assigned.has(c.id));
    for (let i = 0; i + 1 < available.length; i += 2) {
      const a = available[i]!;
      const b = available[i + 1]!;
      pair(map, a, b);
      assigned.add(a.id);
      assigned.add(b.id);
    }
  }
  const remaining = sorted
    .filter((c) => !assigned.has(c.id))
    .sort(
      (a, b) =>
        (a.division ?? 1) - (b.division ?? 1) ||
        (a.tier ?? 0) - (b.tier ?? 0) ||
        a.id.localeCompare(b.id),
    );
  for (let i = 0; i + 1 < remaining.length; i += 2) {
    pair(map, remaining[i]!, remaining[i + 1]!);
  }
  return map;
}

/** True when two clubs are local rivals. */
export function isDerbyClubs(
  a: Pick<Club, 'id' | 'rivalClubId'> | undefined,
  b: Pick<Club, 'id' | 'rivalClubId'> | undefined,
): boolean {
  if (!a || !b || a.id === b.id) return false;
  return a.rivalClubId === b.id || b.rivalClubId === a.id;
}

/** True when a fixture is a derby between local rivals. */
export function isDerbyFixture(
  fixture: Pick<Fixture, 'homeClubId' | 'awayClubId'>,
  world: Pick<LeagueWorld, 'clubs'>,
): boolean {
  const home = world.clubs.find((c) => c.id === fixture.homeClubId);
  const away = world.clubs.find((c) => c.id === fixture.awayClubId);
  return isDerbyClubs(home, away);
}

/** Fills rivalClubId on every club in place. */
export function assignRivalries(clubs: Club[]): void {
  const pairs = computeRivalPairs(clubs);
  const ids = new Set(clubs.map((c) => c.id));
  for (const club of clubs) {
    const rival = pairs[club.id];
    if (rival && ids.has(rival) && rival !== club.id) club.rivalClubId = rival;
    else delete club.rivalClubId;
  }
}

/** Short label with the rival club name, if any. */
export function rivalName(
  club: Pick<Club, 'rivalClubId'>,
  world: Pick<LeagueWorld, 'clubs'>,
): string | undefined {
  if (!club.rivalClubId) return undefined;
  return world.clubs.find((c) => c.id === club.rivalClubId)?.name;
}

/** What a class means for the game: money level, age limit and the manager's career ladder. */
import { classDef, type ClassId } from './structure';

/** Level used for wages, sponsors and prizes (1 = Korfbal League .. 8 = reserve and youth). */
export function economyLevel(classId: ClassId): number {
  const standard: ClassId[] = ['kl', 'kl2', 'hk', 'ok', '1e', '2e', '3e'];
  const at = standard.indexOf(classId);
  return at >= 0 ? at + 1 : 8;
}

/** Ages of the players of a youth class, or null for senior classes. */
export function youthAges(classId: ClassId): [number, number] | null {
  switch (classDef(classId).ladder) {
    case 'u15':
      return [13, 14];
    case 'u17':
      return [15, 16];
    case 'u19':
      return [17, 18];
    default:
      return null;
  }
}

/** How big a job is. A manager moves up by taking a team with a higher rank. */
export const CAREER_RANK: Record<ClassId, number> = {
  'u15-1e': 1,
  'u15-hk': 2,
  'u17-1e': 2,
  'u17-hk': 3,
  'u19-1e': 3,
  'u19-ok': 4,
  'u19-hk': 5,
  'r-3e': 2,
  'r-2e': 3,
  'r-1e': 4,
  'r-ok': 5,
  'r-hk': 6,
  'r-kl2': 7,
  'r-kl': 8,
  '3e': 3,
  '2e': 4,
  '1e': 5,
  ok: 6,
  hk: 7,
  kl2: 9,
  kl: 10,
};

/** Name of an economy level, for season records. */
export function levelName(division: number): string {
  const names = ['Korfbal League', 'Korfbal League 2', 'Hoofdklasse', 'Overgangsklasse', '1e klasse', '2e klasse', '3e klasse'];
  return names[division - 1] ?? 'Reserve and youth';
}

/** How many rating points a youth squad is below the senior teams of the same club. */
export function youthHandicap(classId: ClassId): number {
  const ages = youthAges(classId);
  if (!ages) return 0;
  return ages[1] <= 14 ? 18 : ages[1] <= 16 ? 12 : 6;
}

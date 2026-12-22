/**
 * Title and promotion play-offs of the PD regulation, as data. The background
 * simulation and the matches the manager plays both follow these definitions.
 */
import type { ClassId } from './structure';

/** A side of a tie: a table position, or the winner of an earlier tie. */
export type TieSide = { classId: ClassId; poule: number; position: number } | { winnerOf: string };

export interface TieSpec {
  id: string;
  label: string;
  /** 1 = a single match, 3 = best of three (home, away, home for side `high`). */
  bestOf: 1 | 3;
  /** The better placed side, which plays the first match at home. */
  high: TieSide;
  low: TieSide;
  kind: 'semi' | 'final' | 'promotion';
}

const pos = (classId: ClassId, position: number, poule = 0): TieSide => ({ classId, poule, position });
const won = (id: string): TieSide => ({ winnerOf: id });
const tie = (
  id: string,
  label: string,
  bestOf: 1 | 3,
  high: TieSide,
  low: TieSide,
  kind: TieSpec['kind'] = 'semi',
): TieSpec => ({ id, label, bestOf, high, low, kind });

/** Korfbal League and Korfbal League 2: the title and the promotion match. */
const LEAGUE_TIES: TieSpec[] = [
  tie('kl-sf1', 'Korfbal League semi-final (#1 v #4)', 3, pos('kl', 1), pos('kl', 4)),
  tie('kl-sf2', 'Korfbal League semi-final (#2 v #3)', 3, pos('kl', 2), pos('kl', 3)),
  tie('kl-final', 'Korfbal League final', 1, won('kl-sf1'), won('kl-sf2'), 'final'),
  tie('kl-down', 'Promotion series (KL #9 v KL2 #4)', 3, pos('kl', 9), pos('kl2', 4), 'promotion'),
  tie('kl2-up', 'Promotion series (KL2 #2 v #3)', 3, pos('kl2', 2), pos('kl2', 3), 'promotion'),
  tie('kl-promotion', 'Korfbal League promotion match', 1, won('kl-down'), won('kl2-up'), 'promotion'),
];

const RESERVE_TIES: TieSpec[] = [
  tie('r-kl-sf1', 'Reserve League semi-final (#1 v #4)', 1, pos('r-kl', 1), pos('r-kl', 4)),
  tie('r-kl-sf2', 'Reserve League semi-final (#2 v #3)', 1, pos('r-kl', 2), pos('r-kl', 3)),
  tie('r-kl-final', 'Reserve League final', 1, won('r-kl-sf1'), won('r-kl-sf2'), 'final'),
];

const U19_TIES: TieSpec[] = [
  tie('u19-hk-sf1', 'U19 semi-final (A1 v B2)', 3, pos('u19-hk', 1, 0), pos('u19-hk', 2, 1)),
  tie('u19-hk-sf2', 'U19 semi-final (B1 v A2)', 3, pos('u19-hk', 1, 1), pos('u19-hk', 2, 0)),
  tie('u19-hk-final', 'U19 final', 1, won('u19-hk-sf1'), won('u19-hk-sf2'), 'final'),
];

/** U17 and U15: quarter-finals a-d, semi-finals a-c and b-d, final. */
function youthTies(classId: 'u17-hk' | 'u15-hk', name: string): TieSpec[] {
  const quarter = (key: string, winner: number, runnerUp: number) =>
    tie(`${classId}-q${key}`, `${name} quarter-final`, 1, pos(classId, 1, winner), pos(classId, 2, runnerUp));
  return [
    quarter('a', 0, 1),
    quarter('b', 1, 0),
    quarter('c', 2, 3),
    quarter('d', 3, 2),
    tie(`${classId}-sf1`, `${name} semi-final`, 1, won(`${classId}-qa`), won(`${classId}-qc`)),
    tie(`${classId}-sf2`, `${name} semi-final`, 1, won(`${classId}-qb`), won(`${classId}-qd`)),
    tie(`${classId}-final`, `${name} final`, 1, won(`${classId}-sf1`), won(`${classId}-sf2`), 'final'),
  ];
}

/** Ties that involve a class, in playing order. Empty for classes without play-offs. */
export function tiesFor(classId: ClassId): TieSpec[] {
  switch (classId) {
    case 'kl':
    case 'kl2':
      return LEAGUE_TIES;
    case 'r-kl':
      return RESERVE_TIES;
    case 'u19-hk':
      return U19_TIES;
    case 'u17-hk':
      return youthTies('u17-hk', 'U17');
    case 'u15-hk':
      return youthTies('u15-hk', 'U15');
    default:
      return [];
  }
}

/** Every tie of the season, each once. */
export const ALL_TIES: readonly TieSpec[] = (['kl', 'r-kl', 'u19-hk', 'u17-hk', 'u15-hk'] as const).flatMap(tiesFor);

/** Title final of each class that has one. */
export const TITLE_TIES: Partial<Record<ClassId, string>> = {
  kl: 'kl-final',
  'r-kl': 'r-kl-final',
  'u19-hk': 'u19-hk-final',
  'u17-hk': 'u17-hk-final',
  'u15-hk': 'u15-hk-final',
};

export const KL_PROMOTION_TIE = 'kl-promotion';

/** Classes that must be played together because a tie crosses them. */
export function playedTogether(classId: ClassId): ClassId[] {
  return classId === 'kl' || classId === 'kl2' ? ['kl', 'kl2'] : [classId];
}

/** Winner of every tie, given how to fill a table position and how to play a match. */
export function resolveTies(
  ties: readonly TieSpec[],
  teamAt: (classId: ClassId, poule: number, position: number) => string,
  match: (home: string, away: string) => string,
): Map<string, string> {
  const winners = new Map<string, string>();
  const side = (s: TieSide) => ('winnerOf' in s ? winners.get(s.winnerOf)! : teamAt(s.classId, s.poule, s.position));
  for (const t of ties) {
    const high = side(t.high);
    const low = side(t.low);
    let highWins = 0;
    let lowWins = 0;
    const needed = t.bestOf === 3 ? 2 : 1;
    while (highWins < needed && lowWins < needed) {
      const second = highWins + lowWins === 1;
      const winner = second ? match(low, high) : match(high, low);
      if (winner === high) highWins += 1;
      else lowWins += 1;
    }
    winners.set(t.id, highWins === needed ? high : low);
  }
  return winners;
}

import { LEAGUE_DEFAULTS } from '../constants';
import type { Fixture, StandingRow } from '../types';
import { rankPoule } from './pyramid/ranking';

/**
 * Computes regular-season standings using standard korfball league points:
 * Win = 2 pts, Draw = 1 pt, Loss = 0 pts.
 * Tiebreakers: see rankPoule (mutual matches first, then goal difference).
 */
export function computeStandings(
  clubIds: readonly string[],
  fixtures: readonly Fixture[],
): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  for (const clubId of clubIds) {
    rows.set(clubId, {
      clubId,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
      form: [],
    });
  }

  const orderedFixtures = [...fixtures]
    .filter((f) => f.stage === 'regular' && f.played && f.result)
    .sort((a, b) => a.round - b.round);

  for (const f of orderedFixtures) {
    const res = f.result!;
    const home = rows.get(f.homeClubId);
    const away = rows.get(f.awayClubId);
    if (!home || !away) continue;

    home.played++;
    away.played++;
    home.goalsFor += res.homeGoals;
    home.goalsAgainst += res.awayGoals;
    away.goalsFor += res.awayGoals;
    away.goalsAgainst += res.homeGoals;

    if (res.homeGoals > res.awayGoals) {
      home.won++;
      home.points += LEAGUE_DEFAULTS.POINTS_WIN;
      home.form.push('W');
      away.lost++;
      away.points += LEAGUE_DEFAULTS.POINTS_LOSS;
      away.form.push('L');
    } else if (res.awayGoals > res.homeGoals) {
      away.won++;
      away.points += LEAGUE_DEFAULTS.POINTS_WIN;
      away.form.push('W');
      home.lost++;
      home.points += LEAGUE_DEFAULTS.POINTS_LOSS;
      home.form.push('L');
    } else {
      home.drawn++;
      away.drawn++;
      home.points += LEAGUE_DEFAULTS.POINTS_DRAW;
      away.points += LEAGUE_DEFAULTS.POINTS_DRAW;
      home.form.push('D');
      away.form.push('D');
    }
  }

  const list = [...rows.values()].map((r) => ({
    ...r,
    goalDifference: r.goalsFor - r.goalsAgainst,
    form: r.form.slice(-5),
  }));

  // Table order by the KNKV rules.
  const order = rankPoule(
    clubIds,
    orderedFixtures.map((f) => ({
      homeId: f.homeClubId,
      awayId: f.awayClubId,
      homeGoals: f.result!.homeGoals,
      awayGoals: f.result!.awayGoals,
    })),
  );
  const at = new Map(order.map((row, i) => [row.teamId, i]));
  return list.sort((a, b) => at.get(a.clubId)! - at.get(b.clubId)!);
}

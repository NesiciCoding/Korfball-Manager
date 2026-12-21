import { LEAGUE_DEFAULTS } from '../constants';
import type { Fixture, StandingRow } from '../types';

function headToHeadPoints(
  clubA: string,
  clubB: string,
  fixtures: readonly Fixture[],
): { ptsA: number; ptsB: number; gdA: number; gdB: number } {
  let ptsA = 0;
  let ptsB = 0;
  let gdA = 0;
  let gdB = 0;

  for (const f of fixtures) {
    if (!f.played || !f.result || f.stage !== 'regular') continue;
    const isAB = f.homeClubId === clubA && f.awayClubId === clubB;
    const isBA = f.homeClubId === clubB && f.awayClubId === clubA;
    if (!isAB && !isBA) continue;

    const aGoals = isAB ? f.result.homeGoals : f.result.awayGoals;
    const bGoals = isAB ? f.result.awayGoals : f.result.homeGoals;
    gdA += aGoals - bGoals;
    gdB += bGoals - aGoals;
    if (aGoals > bGoals) ptsA += LEAGUE_DEFAULTS.POINTS_WIN;
    else if (bGoals > aGoals) ptsB += LEAGUE_DEFAULTS.POINTS_WIN;
    else {
      ptsA += LEAGUE_DEFAULTS.POINTS_DRAW;
      ptsB += LEAGUE_DEFAULTS.POINTS_DRAW;
    }
  }

  return { ptsA, ptsB, gdA, gdB };
}

/**
 * Computes regular-season standings using standard korfball league points:
 * Win = 2 pts, Draw = 1 pt, Loss = 0 pts.
 * Tiebreakers: Points -> Goal Difference -> Head-to-Head -> Goals For -> Club ID.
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

  list.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
    const h2h = headToHeadPoints(a.clubId, b.clubId, orderedFixtures);
    if (h2h.ptsB !== h2h.ptsA) return h2h.ptsB - h2h.ptsA;
    if (h2h.gdB !== h2h.gdA) return h2h.gdB - h2h.gdA;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.clubId.localeCompare(b.clubId);
  });

  return list;
}

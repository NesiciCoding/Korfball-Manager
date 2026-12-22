/** Table order rules of the KNKV. Win = 2 points, draw = 1 point. */

export interface PouleMatch {
  homeId: string;
  awayId: string;
  homeGoals: number;
  awayGoals: number;
}

export interface PouleRow {
  teamId: string;
  played: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
}

function tally(teamIds: readonly string[], matches: readonly PouleMatch[]): Map<string, PouleRow> {
  const rows = new Map<string, PouleRow>(
    teamIds.map((teamId) => [teamId, { teamId, played: 0, points: 0, goalsFor: 0, goalsAgainst: 0 }]),
  );
  for (const m of matches) {
    const home = rows.get(m.homeId);
    const away = rows.get(m.awayId);
    if (!home || !away) continue;
    home.played += 1;
    away.played += 1;
    home.goalsFor += m.homeGoals;
    home.goalsAgainst += m.awayGoals;
    away.goalsFor += m.awayGoals;
    away.goalsAgainst += m.homeGoals;
    if (m.homeGoals > m.awayGoals) home.points += 2;
    else if (m.awayGoals > m.homeGoals) away.points += 2;
    else {
      home.points += 1;
      away.points += 1;
    }
  }
  return rows;
}

const goalDiff = (r: PouleRow) => r.goalsFor - r.goalsAgainst;

/**
 * Orders one poule by Reglement van Wedstrijden article 11: match points, then for
 * level teams the points, goal difference and goals scored in their own matches,
 * then the goal difference and goals scored over the whole competition. When a
 * criterion splits a level group, each smaller group starts again at the top
 * (article 11c). The decider match of the last criterion is replaced by team id.
 */
export function rankPoule(teamIds: readonly string[], matches: readonly PouleMatch[]): PouleRow[] {
  const all = tally(teamIds, matches);

  const order = (group: string[]): string[] => {
    if (group.length < 2) return group;
    const members = new Set(group);
    const mutual = tally(
      group,
      matches.filter((m) => members.has(m.homeId) && members.has(m.awayId)),
    );
    const criteria: Array<(id: string) => number> = [
      (id) => mutual.get(id)!.points,
      (id) => goalDiff(mutual.get(id)!),
      (id) => mutual.get(id)!.goalsFor,
      (id) => goalDiff(all.get(id)!),
      (id) => all.get(id)!.goalsFor,
    ];
    for (const value of criteria) {
      const values = [...new Set(group.map(value))].sort((a, b) => b - a);
      if (values.length > 1) return values.flatMap((v) => order(group.filter((id) => value(id) === v)));
    }
    return [...group].sort((a, b) => a.localeCompare(b));
  };

  const byPoints = [...new Set([...all.values()].map((r) => r.points))].sort((a, b) => b - a);
  return byPoints
    .flatMap((points) => order(teamIds.filter((id) => all.get(id)!.points === points)))
    .map((id) => all.get(id)!);
}

/**
 * Order of teams from different poules (PD regulation, general rules 6a and 6b):
 * points, goal difference, goals scored. Results of poules that are not of 8 teams
 * count as if 14 matches were played.
 */
export function compareAcrossPoules(a: PouleRow, b: PouleRow): number {
  const scale = (r: PouleRow) => (r.played > 0 ? 14 / r.played : 0);
  return (
    b.points * scale(b) - a.points * scale(a) ||
    goalDiff(b) * scale(b) - goalDiff(a) * scale(a) ||
    b.goalsFor * scale(b) - a.goalsFor * scale(a) ||
    a.teamId.localeCompare(b.teamId)
  );
}

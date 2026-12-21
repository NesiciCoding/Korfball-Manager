import type { LeagueWorld } from '../types';
import { cupWinner } from './cup';
import { getCupCompetition, getLeagueCompetitions, getPromotionPlayoffCompetition, getSuperCupCompetition } from './competitions';
import { computeStandings } from './standings';

export interface NewsItem {
  id: string;
  kind: 'supercup' | 'cup' | 'league' | 'promotion' | 'youth';
  text: string;
}

/** Short numbered summary of a fixture result, for example "A 20–18 B". */
function resultText(name: (clubId: string) => string, homeClubId: string, awayClubId: string, homeGoals: number, awayGoals: number): string {
  return `${name(homeClubId)} ${homeGoals}–${awayGoals} ${name(awayClubId)}`;
}

/**
 * Builds a short news digest for the dashboard from the current world state:
 * Super Cup result, youth intake, cup upsets, the latest round in other
 * divisions and the promotion race. Deterministic: no data is stored.
 */
export function buildNewsDigest(world: LeagueWorld, managedClubId: string, limit = 5): NewsItem[] {
  const items: NewsItem[] = [];
  const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
  const name = (clubId: string) => clubMap.get(clubId)?.name ?? clubId;
  const managedClub = clubMap.get(managedClubId);
  const managedDivision = managedClub?.division ?? 1;

  // Super Cup result.
  const superCup = getSuperCupCompetition(world);
  const superCupResult = superCup?.fixture.played ? superCup.fixture.result : undefined;
  if (superCup && superCupResult) {
    const f = superCup.fixture;
    const homeWon = superCupResult.homeGoals > superCupResult.awayGoals;
    const winner = homeWon ? f.homeClubId : f.awayClubId;
    const loser = homeWon ? f.awayClubId : f.homeClubId;
    const winnerGoals = homeWon ? superCupResult.homeGoals : superCupResult.awayGoals;
    const loserGoals = homeWon ? superCupResult.awayGoals : superCupResult.homeGoals;
    items.push({
      id: `supercup-${superCup.seasonNumber}`,
      kind: 'supercup',
      text: `Super Cup: ${name(winner)} beat ${name(loser)} ${winnerGoals}–${loserGoals} to take the first trophy of the season.`,
    });
  }

  // Youth intake at the managed club this season.
  if (managedClub) {
    const intakeCount = managedClub.roster.filter((p) => p.id.includes(`-intake-s${world.seasonNumber}-`)).length;
    if (intakeCount > 0) {
      items.push({
        id: `youth-${world.seasonNumber}`,
        kind: 'youth',
        text: `Youth intake: ${intakeCount} young ${intakeCount === 1 ? 'player joined' : 'players joined'} your squad from the club facility.`,
      });
    }
  }

  // Cup upsets: a lower-division club knocked out a higher-division club.
  const cup = getCupCompetition(world);
  if (cup) {
    const upsets: Array<{ round: number; roundName: string; text: string }> = [];
    for (const round of cup.cup.rounds) {
      for (const f of round.fixtures) {
        if (!f.played) continue;
        const winnerId = cupWinner(f);
        if (!winnerId) continue;
        const loserId = winnerId === f.homeClubId ? f.awayClubId : f.homeClubId;
        const winner = clubMap.get(winnerId);
        const loser = clubMap.get(loserId);
        if (!winner || !loser) continue;
        if (winner.division > loser.division) {
          upsets.push({
            round: round.round,
            roundName: round.name,
            text: `Cup upset: ${winner.division > 1 ? 'second-division' : 'lower-division'} club ${winner.name} knocked out ${loser.name} in the ${round.name}.`,
          });
        }
      }
    }
    upsets.sort((a, b) => b.round - a.round);
    for (const upset of upsets.slice(0, 1)) {
      items.push({ id: `cup-upset-${upset.round}-${items.length}`, kind: 'cup', text: upset.text });
    }
    // Next cup round draw, when the cup is still running.
    if (!cup.cup.winnerClubId) {
      const last = cup.cup.rounds[cup.cup.rounds.length - 1];
      if (last && last.fixtures.every((f) => f.played) && last.round < cup.cup.totalRounds) {
        items.push({
          id: `cup-next-${last.round}`,
          kind: 'cup',
          text: `${cup.name}: the ${last.name} is done. The next round is drawn.`,
        });
      } else if (managedClub && last) {
        const mine = last.fixtures.find((f) => f.homeClubId === managedClubId || f.awayClubId === managedClubId);
        if (mine && !mine.played) {
          const oppId = mine.homeClubId === managedClubId ? mine.awayClubId : mine.homeClubId;
          items.push({
            id: `cup-mine-${last.round}`,
            kind: 'cup',
            text: `${cup.name} ${last.name}: you play ${name(oppId)}${mine.homeClubId === managedClubId ? ' at home' : ' away'}.`,
          });
        }
      }
    }
  }

  // Promotion play-off, once both divisions are done.
  const playoff = getPromotionPlayoffCompetition(world);
  if (playoff) {
    const f = playoff.fixture;
    if (f.played && f.result) {
      const awayWon = f.result.awayGoals > f.result.homeGoals;
      items.push({
        id: `promotion-playoff-${world.seasonNumber}`,
        kind: 'promotion',
        text: awayWon
          ? `Promotion play-off: ${name(f.awayClubId)} won at ${name(f.homeClubId)} (${f.result.awayGoals}–${f.result.homeGoals}) and goes up. ${name(f.homeClubId)} goes down.`
          : `Promotion play-off: ${name(f.homeClubId)} beat ${name(f.awayClubId)} ${f.result.homeGoals}–${f.result.awayGoals} and stays up.`,
      });
    } else {
      items.push({
        id: `promotion-playoff-next-${world.seasonNumber}`,
        kind: 'promotion',
        text: `Promotion play-off: ${name(f.homeClubId)} vs ${name(f.awayClubId)}. The winner plays in the top division next season.`,
      });
    }
  }

  // Other division: latest played round and the promotion race.
  for (const comp of getLeagueCompetitions(world)) {
    if (comp.division === managedDivision) continue;
    const playedRounds = comp.schedule.fixtures.filter((f) => f.played).map((f) => f.round);
    if (playedRounds.length === 0) continue;
    const latestRound = Math.max(...playedRounds);
    const roundFixtures = comp.schedule.fixtures.filter((f) => f.round === latestRound && f.played && f.result);
    if (roundFixtures.length > 0) {
      const lines = roundFixtures
        .slice(0, 3)
        .map((f) => resultText(name, f.homeClubId, f.awayClubId, f.result!.homeGoals, f.result!.awayGoals));
      items.push({
        id: `league-${comp.division}-r${latestRound}`,
        kind: 'league',
        text: `${comp.name} round ${latestRound}: ${lines.join(', ')}${roundFixtures.length > 3 ? ', …' : ''}.`,
      });
    }
    const ids = world.clubs.filter((c) => c.division === comp.division).map((c) => c.id);
    const table = computeStandings(ids, comp.schedule.fixtures);
    const contenders = table.slice(0, 3);
    if (contenders.length === 3 && contenders[0]!.played > 0) {
      items.push({
        id: `race-${comp.division}`,
        kind: 'league',
        text: `${comp.name} promotion race: ${contenders
          .map((row, idx) => `${idx + 1}. ${name(row.clubId)} ${row.points} pts`)
          .join(', ')}.`,
      });
    }
  }

  return items.slice(0, limit);
}

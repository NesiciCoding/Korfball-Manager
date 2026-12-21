import type { Fixture, PlayoffBracket, SeasonSchedule, StandingRow } from '../types';

/**
 * Id prefix for a division's fixtures. Division 1 keeps plain ids (`s1-r1-m1`);
 * lower divisions get a prefix (`d2-s1-r1-m1`) so fixture ids stay unique in the world.
 */
export function leagueFixturePrefix(division: number): string {
  return division > 1 ? `d${division}-` : '';
}

/**
 * Generates a balanced double round-robin schedule using the circle method.
 * For 10 clubs: 18 rounds, 5 matches per round, 90 total matches.
 * Every club plays every other club once at home and once away.
 */
export function generateDoubleRoundRobin(
  clubIds: readonly string[],
  seasonNumber = 1,
  idPrefix = '',
): SeasonSchedule {
  if (clubIds.length < 2 || clubIds.length % 2 !== 0) {
    throw new Error(`Club count must be an even number >= 2 (got ${clubIds.length}).`);
  }

  const n = clubIds.length;
  const singleRounds = n - 1;
  const matchesPerRound = n / 2;
  const ring = [...clubIds];
  const fixtures: Fixture[] = [];

  // First half of the season (rounds 1 .. n-1).
  for (let round = 0; round < singleRounds; round++) {
    for (let i = 0; i < matchesPerRound; i++) {
      const a = ring[i]!;
      const b = ring[n - 1 - i]!;
      // Alternate home/away cleanly across rounds so no club stacks home games.
      const flip = (round + i) % 2 === 1;
      const homeClubId = flip ? b : a;
      const awayClubId = flip ? a : b;
      fixtures.push({
        id: `${idPrefix}s${seasonNumber}-r${round + 1}-m${i + 1}`,
        round: round + 1,
        stage: 'regular',
        homeClubId,
        awayClubId,
        played: false,
      });
    }
    // Rotate everyone except index 0.
    const last = ring.pop()!;
    ring.splice(1, 0, last);
  }

  // Second half mirrors every fixture with reversed venues.
  const firstHalfCount = fixtures.length;
  for (let idx = 0; idx < firstHalfCount; idx++) {
    const f = fixtures[idx]!;
    fixtures.push({
      id: `${idPrefix}s${seasonNumber}-r${f.round + singleRounds}-m${(idx % matchesPerRound) + 1}`,
      round: f.round + singleRounds,
      stage: 'regular',
      homeClubId: f.awayClubId,
      awayClubId: f.homeClubId,
      played: false,
    });
  }

  return {
    seasonNumber,
    totalRegularRounds: singleRounds * 2,
    fixtures,
  };
}

/**
 * Generates Top-4 playoffs (Semi-final 1: #1 vs #4, Semi-final 2: #2 vs #3).
 * Higher seeds host the semi-final.
 */
export function generatePlayoffBracket(
  standings: readonly StandingRow[],
  seasonNumber: number,
  semiRound: number,
  idPrefix = '',
): PlayoffBracket {
  if (standings.length < 4) {
    throw new Error('Playoffs require at least 4 clubs in the standings.');
  }
  const [first, second, third, fourth] = standings;
  return {
    semi1: {
      id: `${idPrefix}s${seasonNumber}-sf1`,
      round: semiRound,
      stage: 'playoff_semi',
      homeClubId: first!.clubId,
      awayClubId: fourth!.clubId,
      label: 'Semi-Final 1 (#1 vs #4)',
      played: false,
    },
    semi2: {
      id: `${idPrefix}s${seasonNumber}-sf2`,
      round: semiRound,
      stage: 'playoff_semi',
      homeClubId: second!.clubId,
      awayClubId: third!.clubId,
      label: 'Semi-Final 2 (#2 vs #3)',
      played: false,
    },
  };
}

/** Creates the Championship Final fixture once both semi-finals are decided. */
export function advancePlayoffsToFinal(bracket: PlayoffBracket, finalRound: number): PlayoffBracket {
  if (!bracket.semi1.played || !bracket.semi1.result || !bracket.semi2.played || !bracket.semi2.result) {
    throw new Error('Both semi-finals must be completed before creating the final.');
  }
  const winner1 =
    bracket.semi1.result.homeGoals > bracket.semi1.result.awayGoals
      ? bracket.semi1.homeClubId
      : bracket.semi1.awayClubId;
  const winner2 =
    bracket.semi2.result.homeGoals > bracket.semi2.result.awayGoals
      ? bracket.semi2.homeClubId
      : bracket.semi2.awayClubId;

  // Keep the same prefix as the semi-finals (`s1-sf1` -> `s1-final`, `d2-s1-sf1` -> `d2-s1-final`).
  const prefix = bracket.semi1.id.replace(/-sf1$/, '');
  return {
    ...bracket,
    final: {
      id: `${prefix}-final`,
      round: finalRound,
      stage: 'playoff_final',
      homeClubId: winner1,
      awayClubId: winner2,
      label: 'Grand Final',
      played: false,
    },
  };
}

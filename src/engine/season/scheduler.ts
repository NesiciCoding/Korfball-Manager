import type { Fixture, SeasonSchedule } from '../types';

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

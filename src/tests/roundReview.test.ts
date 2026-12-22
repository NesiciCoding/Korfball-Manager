import { describe, expect, it } from 'vitest';
import { mergeRoundReview, type RoundReview } from '../state/persistence';

const review = (over: Partial<RoundReview>): RoundReview => ({
  seasonNumber: 1,
  round: 4,
  isPlayoff: false,
  results: [],
  injuries: [],
  trainingGains: [],
  wagesPaid: 0,
  budgetAfter: 100,
  boardTargetPosition: 5,
  ...over,
});

describe('mergeRoundReview', () => {
  it('keeps the wages and results of an earlier match in the same round', () => {
    const cup = review({ wagesPaid: 5.7, cupRound: 'Round of 16', results: [{ homeClubId: 'a', awayClubId: 'b', homeGoals: 17, awayGoals: 16 }] });
    const league = review({ matchIncome: 2, results: [{ homeClubId: 'a', awayClubId: 'c', homeGoals: 18, awayGoals: 15 }] });
    const merged = mergeRoundReview(cup, league);
    expect(merged.wagesPaid).toBe(5.7);
    expect(merged.matchIncome).toBe(2);
    expect(merged.cupRound).toBe('Round of 16');
    expect(merged.results).toHaveLength(2);
  });

  it('starts fresh in a new round', () => {
    const next = review({ round: 5 });
    expect(mergeRoundReview(review({ wagesPaid: 5 }), next)).toBe(next);
  });
});

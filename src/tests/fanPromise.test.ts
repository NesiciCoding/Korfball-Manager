import { describe, expect, it } from 'vitest';
import { createBoardPromise, evaluateBoardPromises, fanGrowthTarget, type Club } from '../engine';

const club = (members: number) =>
  ({ id: 'a', tier: 3, roster: [], fans: { members, mood: 55, shopLevel: 0 } }) as unknown as Club;

describe('fan growth promise', () => {
  const promise = createBoardPromise('fan_growth', 1, { targetMembers: fanGrowthTarget(club(300)) });
  const evaluate = (members: number) =>
    evaluateBoardPromises([promise], { seasonNumber: 1, club: club(members), seasonPlayerStats: {}, cup: undefined });

  it('asks for ten percent more members', () => {
    expect(promise.targetMembers).toBe(330);
  });

  it('is kept at the target and failed below it', () => {
    expect(evaluate(330).kept).toBe(1);
    expect(evaluate(329).failed).toBe(1);
  });
});

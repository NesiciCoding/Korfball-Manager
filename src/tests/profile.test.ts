import { describe, expect, it } from 'vitest';
import { closeSeasonLegacy, coachingShotEdge, generateLeagueWorld, openMediaQuestion, TUNING } from '../engine';

describe('manager profile', () => {
  it('gives every coaching style a trade-off', () => {
    const none = {};
    expect(coachingShotEdge({ coachingStyle: 'attack' }, none)).toBeGreaterThan(1);
    expect(coachingShotEdge(none, { coachingStyle: 'attack' })).toBeGreaterThan(1);
    expect(coachingShotEdge(none, { coachingStyle: 'defense' })).toBeLessThan(1);
    expect(coachingShotEdge({ coachingStyle: 'defense' }, none)).toBeLessThan(1);
  });

  it('asks a press question every few rounds, once', () => {
    const round = 1 + TUNING.coaching.mediaEveryRounds;
    const open = openMediaQuestion(1, round, []);
    expect(open).not.toBeNull();
    expect(openMediaQuestion(1, round, [open!.key])).toBeNull();
    expect(openMediaQuestion(1, round + 1, [])).toBeNull();
  });

  it('puts a retiring regular into the hall of fame', () => {
    const club = structuredClone(generateLeagueWorld(3).clubs[0]!);
    const veteran = club.roster[0]!;
    veteran.age = TUNING.growth.retireAge - 1;
    const after = { ...club, roster: club.roster.slice(1) };
    const stats = { [veteran.id]: { matches: TUNING.coaching.legendMatches, goals: 10 } };
    const result = closeSeasonLegacy({}, stats, club, after, 4);
    expect(result.legends.map((l) => l.playerId)).toEqual([veteran.id]);
  });
});

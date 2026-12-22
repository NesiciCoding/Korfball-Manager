import { describe, expect, it } from 'vitest';
import { familiarityEdge, generateLeagueWorld, practiseTactics, tacticalFamiliarity, TUNING } from '../engine';

const setup = () => {
  const club = structuredClone(generateLeagueWorld(7).clubs[0]!);
  return { club, tactics: structuredClone(club.defaultTactics) };
};

describe('tactical familiarity', () => {
  it('is neutral before any practice', () => {
    const { club, tactics } = setup();
    expect(familiarityEdge(club, tactics)).toBe(1);
  });

  it('grows with practice and stays within the cap', () => {
    const { club, tactics } = setup();
    for (let i = 0; i < 50; i++) practiseTactics(club, tactics, 5);
    expect(tacticalFamiliarity(club, tactics)).toBe(100);
    expect(familiarityEdge(club, tactics)).toBeCloseTo(1 + TUNING.familiarity.maxEdge);
  });

  it('fades for styles that are no longer used', () => {
    const { club, tactics } = setup();
    for (const vak of ['vak1', 'vak2'] as const) tactics.vakTactics[vak].attackStyle = 'static';
    for (let i = 0; i < 10; i++) practiseTactics(club, tactics, 5);
    const other = structuredClone(tactics);
    for (const vak of ['vak1', 'vak2'] as const) other.vakTactics[vak].attackStyle = 'dynamic';
    const before = tacticalFamiliarity(club, tactics);
    for (let i = 0; i < 10; i++) practiseTactics(club, other, 5);
    expect(tacticalFamiliarity(club, tactics)).toBeLessThan(before);
  });
});

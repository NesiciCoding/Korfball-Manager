import { describe, expect, it } from 'vitest';
import { friendlyIncome, generateLeagueWorld, roundConditions, TUNING } from '../engine';

describe('field weather', () => {
  const club = generateLeagueWorld(5).clubs[0]!;

  it('lowers the friendly gate in bad weather', () => {
    expect(friendlyIncome(club, 'dry')).toBe(TUNING.calendar.friendlyIncome);
    expect(friendlyIncome(club, 'rain')).toBeLessThan(friendlyIncome(club, 'cold'));
  });

  it('reports training and injury effects of the round', () => {
    const rain = roundConditions(club, 'rain');
    const dry = roundConditions(club, 'dry');
    expect(rain.training).toBeLessThan(dry.training);
    expect(rain.injuryRisk).toBeGreaterThan(dry.injuryRisk);
  });
});

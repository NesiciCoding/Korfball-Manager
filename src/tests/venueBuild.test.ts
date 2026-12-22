import { describe, expect, it } from 'vitest';
import {
  academyFieldBlock,
  applyVenueAction,
  atmosphere,
  checkVenueAction,
  courtShooting,
  generateLeagueWorld,
  homeCrowd,
  outdoorEffects,
  simulateMatch,
  TUNING,
  venueEffects,
  venueOf,
  wearVenue,
  type Club,
} from '../engine';

const newClub = (): Club => ({ ...generateLeagueWorld(7).clubs[0]!, budget: 1000 });
const withVenue = (patch: Partial<ReturnType<typeof venueOf>>): Club => {
  const club = newClub();
  return { ...club, venue: { ...venueOf(club), ...patch } };
};

describe('shared ground', () => {
  it('opens the first tier of field parts and counts towards an own field', () => {
    let club = newClub();
    const drainage = { kind: 'part', part: 'drainage' } as const;
    expect(checkVenueAction(club, drainage, true).blocked).toBeTruthy();

    club = applyVenueAction(club, { kind: 'shareField' }, true);
    expect(venueOf(club).fieldTenure).toBe('shared');
    club = applyVenueAction(club, drainage, true);
    expect(venueOf(club).parts.drainage).toBe(1);
    expect(checkVenueAction(club, drainage, true).blocked).toContain('own field');
    expect(checkVenueAction(club, { kind: 'field' }, true).cost).toBe(
      TUNING.venue.fieldPrice - TUNING.venue.sharedFieldPrice,
    );
  });

  it('is needed before the academy grows', () => {
    expect(academyFieldBlock(newClub(), 2)).toBeTruthy();
    expect(academyFieldBlock(withVenue({ fieldTenure: 'shared' }), 2)).toBeUndefined();
    expect(academyFieldBlock(withVenue({ fieldTenure: 'shared' }), 3)).toContain('surface');
  });
});

describe('hall comfort and condition', () => {
  it('loses fans when run down', () => {
    expect(venueEffects(withVenue({ hallCondition: 45 })).demand).toBeLessThan(venueEffects(newClub()).demand);
  });

  it('softens the effect of expensive tickets', () => {
    const drop = (club: Club) =>
      homeCrowd({ ...club, ticketPriceId: 'high' }) / homeCrowd({ ...club, ticketPriceId: 'standard' });
    const comfy = withVenue({ parts: { roof: 3, lights: 3, scoreboard: 3, access: 3 } });
    expect(drop(comfy)).toBeGreaterThan(drop(newClub()));
  });

  it('keeps the field in better shape with storage', () => {
    const plain = newClub();
    const stored = withVenue({ parts: { storage: 2 } });
    wearVenue(plain, false, 'rain');
    wearVenue(stored, false, 'rain');
    expect(venueOf(stored).fieldCondition).toBeGreaterThan(venueOf(plain).fieldCondition);
  });
});

describe('venue in a match', () => {
  it('keeps atmosphere and court effects small', () => {
    expect(atmosphere(1)).toBeCloseTo(TUNING.venue.atmosphere);
    expect(atmosphere(0)).toBeCloseTo(-TUNING.venue.atmosphere);
    expect(courtShooting(withVenue({ parts: { lights: 3, floor: 3 } }))).toBeLessThan(1.02);
    expect(courtShooting(withVenue({ hallCondition: 40 }))).toBeLessThan(1);
  });

  it('makes outdoor rain harder, less so with drainage', () => {
    const wet = outdoorEffects(newClub(), 'rain');
    const drained = outdoorEffects(withVenue({ parts: { drainage: 3 } }), 'rain');
    expect(wet.shooting).toBeLessThan(1);
    expect(wet.interception).toBeGreaterThan(1);
    expect(wet.stamina).toBeGreaterThan(1);
    expect(drained.shooting).toBeGreaterThan(wet.shooting);
    expect(outdoorEffects(newClub(), 'dry')).toEqual({ shooting: 1, interception: 1, stamina: 1 });
  });

  it('scores fewer goals in the rain over many friendlies', () => {
    const world = generateLeagueWorld(7);
    const [home, away] = [world.clubs[0]!, world.clubs[1]!];
    const goals = (weather: 'dry' | 'rain') => {
      let total = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const r = simulateMatch(home, away, { seed, allowDraw: true, weather });
        total += r.homeGoals + r.awayGoals;
      }
      return total;
    };
    expect(goals('rain')).toBeLessThan(goals('dry'));
  });
});

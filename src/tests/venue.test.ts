import { describe, expect, it } from 'vitest';
import {
  advanceWorldToNextSeason,
  applyFriendly,
  applyVenueAction,
  applyWinterRest,
  canRunEvent,
  checkVenueAction,
  COMMUNITY_EVENTS,
  createFans,
  generateLeagueWorld,
  homeCrowd,
  isOffSeason,
  playReserveRound,
  runCommunityEvent,
  SeededRng,
  simulateMatch,
  TUNING,
  venueEffects,
  venueOf,
  VENUE_PARTS,
  type Club,
} from '../engine';
import { migrateSave, SAVE_VERSION, type SaveGameData } from '../state/persistence';

const newClub = (budget = 1000): Club => ({ ...generateLeagueWorld(7).clubs[0]!, budget });

/** A club with every part maxed out. */
function maxedClub(): Club {
  const parts = Object.fromEntries(VENUE_PARTS.map((p) => [p.id, p.maxTier]));
  return {
    ...newClub(),
    facilityLevel: 5,
    venue: { ...venueOf(newClub()), hallTenure: 'owned', fieldTenure: 'owned', parts },
  };
}

describe('Venue model', () => {
  it('starts every club in a municipal rental hall and field at level 1', () => {
    const club = newClub();
    expect(club.facilityLevel).toBe(1);
    expect(venueOf(club)).toMatchObject({ hallTenure: 'rental', fieldTenure: 'rental', parts: {} });
  });

  it('keeps the old facility level as the rental hall level when migrating a save', () => {
    const world = generateLeagueWorld(11);
    world.clubs[0]!.facilityLevel = 4;
    const budget = world.clubs[0]!.budget;
    const save = {
      id: 'old', name: 'old', managerName: 'm', managedClubId: world.clubs[0]!.id, currentRound: 1,
      updatedAt: '', version: 17, world, seasonPlayerStats: {}, matchSummaries: {},
    } as SaveGameData;
    const migrated = migrateSave(save);
    const club = migrated.world.clubs[0]!;
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(club.facilityLevel).toBe(4);
    expect(club.budget).toBe(budget);
    expect(venueOf(club).hallTenure).toBe('rental');
  });

  it('never lets the crowd exceed the hall capacity', () => {
    const club = { ...maxedClub(), tier: 5, ticketPriceId: 'low' as const, fans: { ...createFans(5), mood: 100 } };
    for (const options of [{}, { cup: true }, { derby: true }, { cup: true, derby: true }]) {
      expect(homeCrowd(club, options)).toBeLessThanOrEqual(venueEffects(club).capacity);
      expect(homeCrowd({ ...club, facilityLevel: 1, venue: undefined }, options)).toBeLessThanOrEqual(
        TUNING.venue.capacityByLevel[0]!,
      );
    }
  });

  it('keeps every effect inside its cap', () => {
    const e = venueEffects(maxedClub());
    const caps = TUNING.venue.caps;
    expect(e.demand).toBeLessThanOrEqual(1 + caps.demand);
    expect(e.recovery).toBeLessThanOrEqual(caps.recovery);
    expect(e.injuryMultiplier).toBeGreaterThanOrEqual(1 - caps.injury);
    expect(e.trainingMultiplier).toBeLessThanOrEqual(1 + caps.training);
    expect(e.homeIncome).toBeLessThanOrEqual(caps.homeIncome);
    expect(e.homeAdvantage).toBeLessThanOrEqual(caps.homeAdvantage);
  });

  it('caps a rental hall at level 3 and charges an upgrade once', () => {
    let club = newClub();
    club = applyVenueAction(club, { kind: 'level' }, true);
    expect(club.budget).toBe(1000 - 40);
    club = applyVenueAction(club, { kind: 'level' }, true);
    expect(club.facilityLevel).toBe(3);
    expect(checkVenueAction(club, { kind: 'level' }, true).blocked).toMatch(/cap/);
    expect(applyVenueAction(club, { kind: 'level' }, true)).toBe(club);
  });

  it('blocks building work during the season but allows equipment', () => {
    const club = newClub();
    expect(checkVenueAction(club, { kind: 'field' }, false).blocked).toMatch(/off-season/);
    expect(checkVenueAction(club, { kind: 'part', part: 'gym' }, false).blocked).toBeUndefined();
    expect(checkVenueAction(club, { kind: 'part', part: 'stands' }, true).blocked).toMatch(/lease/);
  });

  it('builds an own hall over the off-season and starts its loan', () => {
    const world = generateLeagueWorld(3);
    let club: Club = { ...world.clubs[0]!, budget: 2000, facilityLevel: 2 };
    for (const action of [{ kind: 'lease' }, { kind: 'level' }, { kind: 'ownHall' }] as const) {
      club = applyVenueAction(club, action, true);
    }
    expect(venueOf(club).building).toBe('ownHall');
    expect(venueOf(club).hallTenure).toBe('lease');
    world.clubs[0] = club;
    const next = advanceWorldToNextSeason(world, new SeededRng(1), { excludeClubId: club.id }).world.clubs[0]!;
    expect(venueOf(next).hallTenure).toBe('owned');
    expect(venueOf(next).loan?.roundsLeft).toBe(TUNING.venue.ownHall.loanRounds);
  });

  it('lets AI clubs invest over several seasons without going broke', () => {
    let world = generateLeagueWorld(5);
    for (let s = 1; s <= 6; s++) {
      world.clubs = world.clubs.map((c) => ({ ...c, budget: (c.budget ?? 0) + 150 }));
      world = advanceWorldToNextSeason(world, new SeededRng(s)).world;
    }
    expect(world.clubs.some((c) => Object.keys(venueOf(c).parts).length > 0)).toBe(true);
    for (const c of world.clubs) expect(c.budget).toBeGreaterThan(0);
  });

  it('is off-season before round 1 only, until the season ends', () => {
    const world = generateLeagueWorld(9);
    const id = world.clubs[0]!.id;
    expect(isOffSeason(world, id)).toBe(true);
    const league = world.competitions.find((c) => c.kind === 'league')!;
    if (league.kind === 'league') league.schedule.fixtures[0]!.played = true;
    expect(isOffSeason(world, id)).toBe(false);
  });
});

describe('Supporters, reserves and calendar', () => {
  it('runs one community event per few rounds and charges it', () => {
    const club = { ...newClub(100), fans: createFans(3) };
    const after = runCommunityEvent(club, COMMUNITY_EVENTS[2]!, 1, 2);
    expect(after.budget).toBe(100 - COMMUNITY_EVENTS[2]!.cost);
    expect(after.fans!.mood).toBeGreaterThan(club.fans.mood);
    expect(canRunEvent(after, 1, 3)).toBe(false);
    expect(canRunEvent(after, 1, 2 + TUNING.fans.eventCooldownRounds)).toBe(true);
  });

  it('gives reserve growth only to prospects below their potential', () => {
    const club = newClub();
    const rng = new SeededRng(4);
    const before = new Map(club.roster.map((p) => [p.id, { ...p.attributes }]));
    const played = new Set(club.roster.slice(0, 8).map((p) => p.id));
    for (let i = 0; i < 40; i++) {
      const report = playReserveRound(club, played, rng)!;
      expect(report.playerIds.some((id) => played.has(id))).toBe(false);
    }
    for (const p of club.roster) {
      const changed = JSON.stringify(before.get(p.id)) !== JSON.stringify(p.attributes);
      if (changed) expect(p.age < 23 || (p.gender === 'F' && p.age < 25)).toBe(true);
      if (played.has(p.id)) expect(changed).toBe(false);
    }
  });

  it('pays a friendly, tires the players and heals over the winter break', () => {
    const world = generateLeagueWorld(21);
    const [home, away] = world.clubs as [Club, Club];
    const budget = home.budget!;
    const result = simulateMatch(home, away, { seed: 5 });
    const player = home.roster.find((p) => (result.playerStats[p.id]?.secondsPlayed ?? 0) > 0)!;
    player.fitness = 80;
    applyFriendly(home, result, new SeededRng(2));
    expect(home.budget).toBeCloseTo(budget + TUNING.calendar.friendlyIncome, 6);
    expect(player.fitness).toBe(80 - TUNING.calendar.friendlyFitnessCost);
    player.injuryMatches = 2;
    applyWinterRest(home);
    expect(player.injuryMatches).toBe(1);
    expect(player.fitness).toBeGreaterThan(80);
  });
});

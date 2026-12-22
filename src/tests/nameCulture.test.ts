import { describe, expect, it } from 'vitest';
import {
  advanceWorldToNextSeason,
  CLUB_TEMPLATES,
  generateCup,
  generateDoubleRoundRobin,
  generateLeagueWorld,
  generateTransferMarket,
  pickNameCulture,
  SeededRng,
  TUNING,
} from '../engine';
import type { NameCultureId, Player } from '../engine';
import { migrateSave } from '../state/persistence';

/** Checks that a generated player's names come from the expected home-culture pool. */
function expectHomeCultureNames(homeCulture: NameCultureId | undefined, player: Player) {
  expect(homeCulture).toBeDefined();
  const culture = pickNameCulture(homeCulture, `${player.id}:${player.gender}`);
  const firstNames = player.gender === 'M' ? culture.maleFirstNames : culture.femaleFirstNames;
  expect(firstNames).toContain(player.firstName);
  expect(culture.lastNames).toContain(player.lastName);
}

function templateCulture(name: string): NameCultureId | undefined {
  return CLUB_TEMPLATES.find((t) => t.name === name)?.culture;
}

describe('Club home culture wiring', () => {
  it('uses the club home culture for youth intake players', () => {
    const world = generateLeagueWorld(2468);
    // Low budgets keep AI clubs from upgrading facilities during this check.
    world.clubs = world.clubs.map((c) => ({ ...c, budget: 50 }));

    const next = advanceWorldToNextSeason(world, new SeededRng(31), { excludeClubId: 'club-1' });

    let checked = 0;
    for (const club of next.world.clubs) {
      expect(club.culture).toBe(templateCulture(club.name));
      const intake = club.roster.filter((p) => p.id.includes('-intake-s2-'));
      expect(intake.length).toBeGreaterThan(0);
      for (const player of intake) {
        expectHomeCultureNames(club.culture, player);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('uses the club home culture for retirement replacements', () => {
    const world = generateLeagueWorld(2468);
    // Force every player to retire at rollover, so each squad slot gets a youth prospect.
    world.clubs = world.clubs.map((c) => ({
      ...c,
      budget: 50,
      roster: c.roster.map((p) => ({ ...p, age: TUNING.growth.retireAge })),
    }));

    const next = advanceWorldToNextSeason(world, new SeededRng(31), { excludeClubId: 'club-1' });

    let checked = 0;
    for (const club of next.world.clubs) {
      expect(club.culture).toBe(templateCulture(club.name));
      const replacements = club.roster.filter((p) => p.id.includes('-youth-s2-'));
      expect(replacements.length).toBeGreaterThan(0);
      for (const player of replacements) {
        expectHomeCultureNames(club.culture, player);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('uses a league club home culture for free agents', () => {
    const world = generateLeagueWorld(2468);
    const market = generateTransferMarket(world, new SeededRng(123), 12);

    expect(market).toHaveLength(12);
    for (const listing of market) {
      const match = /^fa-s1-(\d+)$/.exec(listing.player.id);
      expect(match).not.toBeNull();
      const index = Number(match![1]) - 1;
      const homeCulture = world.clubs[index % world.clubs.length]?.culture;
      expect(homeCulture).toBeDefined();
      expectHomeCultureNames(homeCulture, listing.player);
    }
  });

  it('fills the club home culture for old saves, including new Division 2 clubs', () => {
    const world = generateLeagueWorld(55);
    const legacyWorld = {
      ...world,
      clubs: world.clubs.map(({ culture: _culture, ...club }) => club),
    };
    const legacySave = {
      id: 'save-culture',
      name: 'Old Save',
      managerName: 'Coach',
      managedClubId: 'club-1',
      currentRound: 2,
      updatedAt: new Date().toISOString(),
      version: 8,
      world: legacyWorld,
      seasonPlayerStats: {},
      matchSummaries: {},
    } as unknown as Parameters<typeof migrateSave>[0];

    const migrated = migrateSave(legacySave);
    expect(migrated.world.clubs).toHaveLength(20);
    for (const club of migrated.world.clubs) {
      expect(club.culture).toBe(templateCulture(club.name));
    }

    // A v5 save has only Division 1 clubs without a culture. Migration adds
    // Division 2 clubs, and all clubs must get their template culture.
    const full = generateLeagueWorld(55);
    const oldClubs = full.clubs
      .filter((c) => c.division === 1)
      .map(({ division: _division, culture: _culture, ...club }) => club);
    const oldSchedule = generateDoubleRoundRobin(oldClubs.map((c) => c.id), 1);
    const oldCup = generateCup(oldClubs, 1, oldSchedule.totalRegularRounds, new SeededRng(999));
    const oldWorld = {
      name: full.name,
      seasonNumber: 1,
      seed: full.seed,
      clubs: oldClubs,
      competitions: [
        { id: 'league', name: full.name, kind: 'league', seasonNumber: 1, schedule: oldSchedule },
        oldCup,
      ],
    };
    const v5Save = {
      id: 'save-v5-culture',
      name: 'V5 Save',
      managerName: 'Coach',
      managedClubId: 'club-1',
      currentRound: 2,
      updatedAt: new Date().toISOString(),
      version: 5,
      world: oldWorld,
      seasonPlayerStats: {},
      matchSummaries: {},
    } as unknown as Parameters<typeof migrateSave>[0];

    const migratedV5 = migrateSave(v5Save);
    expect(migratedV5.world.clubs).toHaveLength(20);
    expect(migratedV5.world.clubs.filter((c) => c.division === 2)).toHaveLength(10);
    for (const club of migratedV5.world.clubs) {
      expect(club.culture).toBe(templateCulture(club.name));
    }
  });
});

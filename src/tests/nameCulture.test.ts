import { describe, expect, it } from 'vitest';
import {
  advanceWorldToNextSeason,
  CLUB_TEMPLATES,
  generateLeagueWorld,
  generateTransferMarket,
  pickNameCulture,
  SeededRng,
  TUNING,
} from '../engine';
import type { NameCultureId, Player } from '../engine';

/** Checks that a generated player's names come from the expected home-culture pool. */
function expectHomeCultureNames(homeCulture: NameCultureId | undefined, player: Player) {
  expect(homeCulture).toBeDefined();
  const culture = pickNameCulture(homeCulture, `${player.id}:${player.gender}`);
  const firstNames = player.gender === 'M' ? culture.maleFirstNames : culture.femaleFirstNames;
  expect(firstNames).toContain(player.firstName);
  expect(culture.lastNames).toContain(player.lastName);
}

function templateCulture(name: string): NameCultureId | undefined {
  return CLUB_TEMPLATES.find((t) => t.name === name.replace(/ 1$/, ''))?.culture;
}

describe('Club home culture wiring', () => {
  it('uses the club home culture for youth intake players', () => {
    const world = generateLeagueWorld(2468);
    // Low budgets keep AI clubs from upgrading facilities during this check.
    world.clubs = world.clubs.map((c) => ({ ...c, budget: 50 }));

    const next = advanceWorldToNextSeason(world, new SeededRng(31), { excludeClubId: 'club-1' });

    let checked = 0;
    // Teams that just joined the group have new squads.
    for (const club of next.world.clubs.filter((c) => world.clubs.some((w) => w.id === c.id))) {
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
    // Teams that just joined the group have new squads.
    for (const club of next.world.clubs.filter((c) => world.clubs.some((w) => w.id === c.id))) {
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

});

import { describe, expect, it } from 'vitest';
import {
  advancePlayoffsToFinal,
  advanceWorldToNextSeason,
  applyPostMatchConditions,
  applySeasonPrizeMoney,
  boardTargetLabel,
  buildClubHonours,
  buildNewsDigest,
  clubWageBill,
  computeSeasonAwards,
  computeStandings,
  ensurePromotionPlayoff,
  expectedAttendance,
  generateCup,
  generateDoubleRoundRobin,
  generateLeagueWorld,
  generatePlayoffBracket,
  getBoardTarget,
  getCupCompetition,
  getLeagueCompetitions,
  getLeagueSchedule,
  isBoardTargetMet,
  isBoardWarning,
  isSackedByBoard,
  leagueFixturePrefix,
  nextBoardConfidence,
  playerWage,
  SeededRng,
  simulateMatch,
  sponsorIncome,
  startingBudgetForTier,
  TUNING,
} from '../engine';
import type { Club, Fixture, LeagueWorld, PlayerAttributes, SeasonHistoryEntry, SeasonSchedule } from '../engine';
import { migrateSave, SAVE_VERSION } from '../state/persistence';

function playFixture(f: Fixture, clubMap: Map<string, Club>, seed: number, allowDraw: boolean) {
  const res = simulateMatch(clubMap.get(f.homeClubId)!, clubMap.get(f.awayClubId)!, { seed, allowDraw });
  f.played = true;
  f.result = {
    homeGoals: res.homeGoals,
    awayGoals: res.awayGoals,
    wentToOvertime: res.wentToOvertime,
    seed: res.seed,
  };
  return res;
}

describe('Career loop, economy and season rollover', () => {
  it('plays a full season, pays prize money and rolls over to a fresh season', () => {
    const world = generateLeagueWorld(2468);
    const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
    const schedule = getLeagueSchedule(world);

    const division1Ids = world.clubs.filter((c) => c.division === 1).map((c) => c.id);
    schedule.fixtures.forEach((f, idx) => playFixture(f, clubMap, 3000 + idx, true));
    const standings = computeStandings(division1Ids, schedule.fixtures);
    expect(standings).toHaveLength(10);
    expect(standings.every((row) => row.played === 18)).toBe(true);

    let bracket = generatePlayoffBracket(standings, 1, schedule.totalRegularRounds + 1);
    for (const semi of [bracket.semi1, bracket.semi2]) {
      playFixture(semi, clubMap, 9000 + semi.round, false);
    }
    bracket = advancePlayoffsToFinal(bracket, schedule.totalRegularRounds + 2);
    const final = bracket.final!;
    const finalRes = playFixture(final, clubMap, 9100, false);
    bracket.championClubId = finalRes.homeGoals > finalRes.awayGoals ? final.homeClubId : final.awayClubId;
    schedule.playoffs = bracket;

    // Prize money is paid per position, like the game store does after the Grand Final.
    applySeasonPrizeMoney(world, standings, 1);
    // Low budgets keep AI clubs from buying facility upgrades during this check.
    world.clubs = world.clubs.map((c) => ({ ...c, budget: 50 }));
    const budgetsBefore = new Map(world.clubs.map((c) => [c.id, c.budget]));
    const agesBefore = new Map(world.clubs[0]!.roster.map((p) => [p.id, p.age]));

    const next = advanceWorldToNextSeason(world, new SeededRng(777));

    expect(next.seasonNumber).toBe(2);
    expect(next.competitions.filter((c) => c.kind === 'league')).toHaveLength(2);
    const nextCup = next.competitions.find((c) => c.kind === 'cup');
    expect(nextCup?.seasonNumber).toBe(2);
    const nextSchedule = getLeagueSchedule(next);
    expect(nextSchedule.seasonNumber).toBe(2);
    expect(nextSchedule.fixtures).toHaveLength(90);
    expect(nextSchedule.fixtures.every((f) => !f.played)).toBe(true);
    expect(nextSchedule.playoffs).toBeUndefined();

    for (const club of next.clubs) {
      // Rollover adds the season baseline (defaultPrize + seasonBonus) to every club.
      const expected = budgetsBefore.get(club.id)! + TUNING.economy.defaultPrize + TUNING.economy.seasonBonus;
      expect(club.budget).toBe(expected);
    }

    // Every returning player is exactly one year older; veterans are replaced by youth.
    const kept = next.clubs[0]!.roster.filter((p) => agesBefore.has(p.id));
    expect(kept.length).toBeGreaterThan(0);
    for (const p of kept) {
      expect(p.age).toBe(agesBefore.get(p.id)! + 1);
    }
  });

  it('computes wages, board targets and difficulty settings', () => {
    const world = generateLeagueWorld(99);
    for (const club of world.clubs) {
      expect(clubWageBill(club)).toBeGreaterThan(0);
      const target = getBoardTarget(club, 'normal');
      expect(target).toBeGreaterThanOrEqual(1);
      expect(target).toBeLessThanOrEqual(10);
      expect(boardTargetLabel(target)).toMatch(/top|Win/);
    }

    const strong = world.clubs[0]!;
    const weak = world.clubs[9]!;
    // Stronger clubs have a stricter target; hard is stricter, easy is softer.
    expect(getBoardTarget(strong)).toBeLessThan(getBoardTarget(weak));
    expect(getBoardTarget(strong, 'hard')).toBeLessThanOrEqual(getBoardTarget(strong, 'normal'));
    expect(getBoardTarget(strong, 'easy')).toBeGreaterThanOrEqual(getBoardTarget(strong, 'normal'));
    expect(startingBudgetForTier(3, 'easy')).toBeGreaterThan(startingBudgetForTier(3, 'normal'));
    expect(startingBudgetForTier(3, 'hard')).toBeLessThan(startingBudgetForTier(3, 'normal'));
    expect(isBoardTargetMet(2, 4)).toBe(true);
    expect(isBoardTargetMet(5, 4)).toBe(false);
    expect(playerWage(strong.roster[0]!)).toBeGreaterThanOrEqual(TUNING.economy.wageMin);
    // Lower divisions pay smaller wages for the same player.
    expect(playerWage(strong.roster[0]!, 2)).toBeLessThan(playerWage(strong.roster[0]!, 1));
    // A low-rated player gets the minimum wage, and the minimum scales with the division.
    const lowAttributes: PlayerAttributes = {
      shooting: 20,
      composure: 20,
      cutting: 20,
      passing: 20,
      marking: 20,
      stealing: 20,
      rebounding: 20,
      stamina: 20,
      pace: 20,
      teamwork: 20,
    };
    const lowRated = { ...strong.roster[0]!, attributes: lowAttributes };
    expect(playerWage(lowRated, 1)).toBe(TUNING.economy.wageMin);
    const lowDivisionTwo = playerWage(lowRated, 2);
    expect(lowDivisionTwo).toBeLessThan(TUNING.economy.wageMin);
    // Rounded to €10: 0.1 * 0.75 = 0.075 -> 0.08.
    expect(lowDivisionTwo).toBeCloseTo(TUNING.economy.wageMin * TUNING.economy.wageDivisionFactor[2]!, 1);
  });

  it('reports training changes and injuries after a round of matches', () => {
    const world = generateLeagueWorld(555);
    const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
    const schedule = getLeagueSchedule(world);
    const firstRound = schedule.fixtures.filter((f) => f.round === 1);
    const results = firstRound.map((f, i) => playFixture(f, clubMap, 800 + i, true));

    let gains = 0;
    let injuries = 0;
    const rng = new SeededRng(123);
    for (let i = 0; i < 40; i++) {
      const report: { injuries: Array<{ playerId: string; clubId: string; matches: number }>; trainingGains: Array<{ playerId: string; clubId: string; attribute: keyof PlayerAttributes; amount: number }> } = {
        injuries: [],
        trainingGains: [],
      };
      applyPostMatchConditions(structuredClone(world), results, rng, report);
      gains += report.trainingGains.length;
      injuries += report.injuries.length;
    }
    expect(gains).toBeGreaterThan(0);
    expect(injuries).toBeGreaterThan(0);
  });

  it('gives a best young player award to a player aged 23 or younger', () => {
    const world = generateLeagueWorld(31);
    const stats: Record<string, { playerId: string; clubId: string; matches: number; goals: number; assists: number; rebounds: number; steals: number; turnovers: number; ratingSum: number }> = {};
    for (const club of world.clubs) {
      for (const p of club.roster) {
        stats[p.id] = {
          playerId: p.id,
          clubId: club.id,
          matches: 10,
          goals: p.preferredRole === 'shooter' ? 20 : 5,
          assists: 4,
          rebounds: 10,
          steals: 6,
          turnovers: 3,
          ratingSum: 70 + (p.age <= 23 ? 12 : 0),
        };
      }
    }
    const awards = computeSeasonAwards(world, stats);
    const youngAward = awards.find((a) => a.key === 'best_young');
    expect(youngAward).toBeDefined();
    const lookup = new Map(world.clubs.flatMap((c) => c.roster.map((p) => [p.id, p] as const)));
    expect(lookup.get(youngAward!.playerId)!.age).toBeLessThanOrEqual(23);
  });

  it('migrates a v3 save (world.schedule) into the competitions list', () => {
    const world = generateLeagueWorld(12);
    const legacyWorld = { ...world, schedule: getLeagueSchedule(world) } as Partial<LeagueWorld> & {
      schedule: SeasonSchedule;
    };
    delete legacyWorld.competitions;
    const legacySave = {
      id: 'save-legacy',
      name: 'Old Save',
      managerName: 'Coach',
      managedClubId: 'club-1',
      currentRound: 3,
      updatedAt: new Date().toISOString(),
      version: 3,
      world: legacyWorld,
      seasonPlayerStats: {},
      matchSummaries: {},
    } as unknown as Parameters<typeof migrateSave>[0];

    const migrated = migrateSave(legacySave);

    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.world.competitions).toHaveLength(3);
    expect(migrated.world.competitions.some((c) => c.kind === 'cup')).toBe(true);
    expect(getLeagueCompetitions(migrated.world).map((c) => c.division)).toEqual([1, 2]);
    expect(getLeagueSchedule(migrated.world).fixtures).toHaveLength(90);
    expect((migrated.world as unknown as { schedule?: SeasonSchedule }).schedule).toBeUndefined();
    expect(migrated.difficulty).toBe('normal');
    expect(migrated.onboarding?.firstMatchPlayed).toBe(true);
    expect(migrated.seasonStartAttributes).toEqual({});
    expect(migrated.transferMarket?.length).toBeGreaterThan(0);
  });

  it('promotes and relegates clubs between divisions at season rollover', () => {
    const world = generateLeagueWorld(4321);
    const leagueComps = getLeagueCompetitions(world);
    expect(leagueComps.map((c) => c.division)).toEqual([1, 2]);
    // Fixture ids are unique across all competitions (league divisions, cup, playoffs).
    const allIds = leagueComps.flatMap((c) => c.schedule.fixtures.map((f) => f.id));
    expect(new Set(allIds).size).toBe(allIds.length);
    const clubMap = new Map(world.clubs.map((c) => [c.id, c]));

    const tables = new Map<number, string[]>();
    for (const comp of leagueComps) {
      const ids = world.clubs.filter((c) => c.division === comp.division).map((c) => c.id);
      comp.schedule.fixtures.forEach((f, idx) => playFixture(f, clubMap, 20000 + comp.division * 1000 + idx, true));
      tables.set(
        comp.division,
        computeStandings(ids, comp.schedule.fixtures).map((row) => row.clubId),
      );
    }
    const spots = TUNING.competition.promotionSpots;
    const promoted = tables.get(2)!.slice(0, spots);
    const relegated = tables.get(1)!.slice(-spots);
    // Low budgets keep AI clubs from buying facility upgrades during this check.
    world.clubs = world.clubs.map((c) => ({ ...c, budget: 50 }));
    const budgetsBefore = new Map(world.clubs.map((c) => [c.id, c.budget ?? 0]));

    const next = advanceWorldToNextSeason(world, new SeededRng(555));
    const nextComps = getLeagueCompetitions(next);
    expect(nextComps.map((c) => c.division)).toEqual([1, 2]);

    for (const clubId of promoted) {
      expect(next.clubs.find((c) => c.id === clubId)!.division).toBe(1);
    }
    for (const clubId of relegated) {
      const club = next.clubs.find((c) => c.id === clubId)!;
      expect(club.division).toBe(2);
      // Relegated clubs get the one-season payment on top of the season baseline.
      expect(club.budget).toBe(
        budgetsBefore.get(clubId)! +
          TUNING.economy.defaultPrize +
          TUNING.economy.seasonBonus +
          TUNING.economy.relegationPayment,
      );
    }
    // Strength tiers follow the squad strength inside each division.
    for (const division of [1, 2]) {
      const tiers = next.clubs.filter((c) => c.division === division).map((c) => c.tier);
      expect(Math.max(...tiers)).toBe(5);
      expect(Math.min(...tiers)).toBe(1);
    }
    // Every club plays in exactly one division, and each schedule only has clubs of its division.
    for (const division of [1, 2]) {
      const ids = next.clubs.filter((c) => c.division === division).map((c) => c.id);
      expect(ids).toHaveLength(10);
      const comp = nextComps.find((c) => c.division === division)!;
      expect(comp.schedule.fixtures).toHaveLength(90);
      expect(comp.schedule.fixtures.every((f) => f.id.startsWith(`${leagueFixturePrefix(division)}s2-`))).toBe(true);
      const inSchedule = new Set(comp.schedule.fixtures.flatMap((f) => [f.homeClubId, f.awayClubId]));
      expect(inSchedule).toEqual(new Set(ids));
    }
  }, 30_000);

  it('migrates a v5 save (one division, 10 clubs) by adding Division 2 and a fresh 20-club cup', () => {
    const full = generateLeagueWorld(55);
    const oldClubs = full.clubs
      .filter((c) => c.division === 1)
      .map((c) => {
        const { division: _division, ...rest } = c;
        return rest;
      });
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
    const legacySave = {
      id: 'save-v5',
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

    const migrated = migrateSave(legacySave);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.world.clubs).toHaveLength(20);
    const leagues = getLeagueCompetitions(migrated.world);
    expect(leagues.map((c) => c.division)).toEqual([1, 2]);
    expect(migrated.world.clubs.filter((c) => c.division === 1)).toHaveLength(10);
    expect(migrated.world.clubs.filter((c) => c.division === 2)).toHaveLength(10);
    for (const comp of leagues) {
      const ids = migrated.world.clubs.filter((c) => c.division === comp.division).map((c) => c.id);
      expect(comp.schedule.fixtures).toHaveLength(90);
      expect(new Set(comp.schedule.fixtures.flatMap((f) => [f.homeClubId, f.awayClubId]))).toEqual(new Set(ids));
    }
    // The old cup had no matches played, so it is redrawn with all 20 clubs.
    const cup = getCupCompetition(migrated.world)!;
    expect(cup.cup.byes).toHaveLength(12);
    expect(cup.cup.rounds[0]!.fixtures).toHaveLength(4);
  });

  it('adds a youth intake and lets AI clubs upgrade facilities at rollover', () => {
    const world = generateLeagueWorld(2468);
    const managedId = 'club-1';
    // Plenty of money, so AI clubs can upgrade their facility.
    world.clubs = world.clubs.map((c) => ({ ...c, budget: 400 }));
    const next = advanceWorldToNextSeason(world, new SeededRng(31), { excludeClubId: managedId });
    for (const club of next.clubs) {
      const intake = club.roster.filter((p) => p.id.includes(`-intake-s2-`));
      expect(intake.length).toBeGreaterThanOrEqual(1);
      expect(intake.length).toBeLessThanOrEqual(2);
      for (const p of intake) {
        expect(p.age).toBeGreaterThanOrEqual(16);
        expect(p.age).toBeLessThanOrEqual(18);
      }
    }
    // The managed club keeps its own facility level; AI clubs with spare money upgrade.
    expect(next.clubs.find((c) => c.id === managedId)!.facilityLevel).toBe(1);
    expect(next.clubs.filter((c) => c.id !== managedId && (c.facilityLevel ?? 1) > 1).length).toBeGreaterThan(0);
    // A better facility brings more home fans; a cup match brings more fans than a league match.
    expect(expectedAttendance({ tier: 3, facilityLevel: 5 })).toBeGreaterThan(
      expectedAttendance({ tier: 3, facilityLevel: 1 }),
    );
    expect(expectedAttendance({ tier: 3, facilityLevel: 1 }, { cup: true })).toBeGreaterThan(
      expectedAttendance({ tier: 3, facilityLevel: 1 }),
    );
    // A higher tier and the top division pay more sponsor money.
    expect(sponsorIncome({ tier: 5, division: 1 })).toBeGreaterThan(sponsorIncome({ tier: 1, division: 2 }));
  });

  it('plays a promotion play-off and swaps clubs when the lower club wins', () => {
    const setup = () => {
      const world = generateLeagueWorld(4321);
      const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
      const tables = new Map<number, string[]>();
      for (const comp of getLeagueCompetitions(world)) {
        const ids = world.clubs.filter((c) => c.division === comp.division).map((c) => c.id);
        comp.schedule.fixtures.forEach((f, idx) =>
          playFixture(f, clubMap, 22000 + comp.division * 1000 + idx, true),
        );
        tables.set(
          comp.division,
          computeStandings(ids, comp.schedule.fixtures).map((row) => row.clubId),
        );
      }
      return { world, tables };
    };

    const first = setup();
    const playoff = ensurePromotionPlayoff(first.world)!;
    expect(playoff).toBeDefined();
    expect(playoff.fixture.stage).toBe('promotion_playoff');
    // Third-last of Division 1 hosts the third club of Division 2 (10 clubs: 8th hosts 3rd).
    expect(playoff.fixture.homeClubId).toBe(first.tables.get(1)![7]);
    expect(playoff.fixture.awayClubId).toBe(first.tables.get(2)![2]);
    // The lower-division club wins: it goes up and the higher club goes down.
    playoff.fixture.played = true;
    playoff.fixture.result = { homeGoals: 20, awayGoals: 22, wentToOvertime: false, seed: 1 };
    const next = advanceWorldToNextSeason(first.world, new SeededRng(556));
    expect(next.clubs.find((c) => c.id === playoff.fixture.awayClubId)!.division).toBe(1);
    expect(next.clubs.find((c) => c.id === playoff.fixture.homeClubId)!.division).toBe(2);
    expect(next.clubs.filter((c) => c.division === 1)).toHaveLength(10);

    // When the higher-division club wins, both stay in their division.
    const second = setup();
    const playoff2 = ensurePromotionPlayoff(second.world)!;
    playoff2.fixture.played = true;
    playoff2.fixture.result = { homeGoals: 25, awayGoals: 20, wentToOvertime: false, seed: 1 };
    const next2 = advanceWorldToNextSeason(second.world, new SeededRng(556));
    expect(next2.clubs.find((c) => c.id === playoff2.fixture.homeClubId)!.division).toBe(1);
    expect(next2.clubs.find((c) => c.id === playoff2.fixture.awayClubId)!.division).toBe(2);
  }, 30_000);

  it('tracks board confidence, club honours and the news digest', () => {
    const start = TUNING.economy.confidenceStart;
    expect(nextBoardConfidence(start, { leagueTargetMet: true, cupTargetMet: true })).toBeGreaterThan(start);
    expect(nextBoardConfidence(start, { leagueTargetMet: false, cupTargetMet: false })).toBeLessThan(start);
    expect(isSackedByBoard(nextBoardConfidence(start, { leagueTargetMet: false, cupTargetMet: false }))).toBe(false);
    expect(isSackedByBoard(nextBoardConfidence(5, { leagueTargetMet: false, cupTargetMet: false }))).toBe(true);
    expect(isBoardWarning(10)).toBe(true);

    const world = generateLeagueWorld(123);
    const history: SeasonHistoryEntry[] = [
      {
        seasonNumber: 1,
        championClubId: 'club-1',
        awards: [],
        standings: [],
        cupWinnerClubId: 'club-2',
        superCupWinnerClubId: 'club-1',
        divisionResults: [
          { division: 1, championClubId: 'club-1' },
          { division: 2, championClubId: 'club-11' },
        ],
        promotedClubIds: ['club-11'],
        relegatedClubIds: ['club-10'],
        topScorers: [
          { playerId: 'p1', playerName: 'A Player', clubName: 'Club One', goals: 20 },
          { playerId: 'p2', playerName: 'B Player', clubName: 'Club Two', goals: 15 },
        ],
      },
      {
        seasonNumber: 2,
        championClubId: 'club-2',
        awards: [],
        standings: [],
        divisionResults: [
          { division: 1, championClubId: 'club-2' },
          { division: 2, championClubId: 'club-11' },
        ],
        cupWinnerClubId: 'club-11',
        topScorers: [{ playerId: 'p1', playerName: 'A Player', clubName: 'Club One', goals: 10 }],
      },
    ];
    const honours = buildClubHonours(history, world);
    const c1 = honours.clubs.find((c) => c.clubId === 'club-1')!;
    expect(c1.divisionTitles[1]).toBe(1);
    expect(c1.superCupWins).toBe(1);
    const c11 = honours.clubs.find((c) => c.clubId === 'club-11')!;
    expect(c11.divisionTitles[2]).toBe(2);
    expect(c11.cupWins).toBe(1);
    expect(c11.promotions).toBe(1);
    expect(honours.seasons).toHaveLength(2);
    expect(honours.topScorers[0]).toMatchObject({ playerId: 'p1', goals: 30, seasons: 2 });

    // News digest: latest played round in the other division.
    const world2 = generateLeagueWorld(123);
    const league2 = getLeagueCompetitions(world2).find((c) => c.division === 2)!;
    const fixture2 = league2.schedule.fixtures[0]!;
    fixture2.played = true;
    fixture2.result = { homeGoals: 21, awayGoals: 19, wentToOvertime: false, seed: 1 };
    const news = buildNewsDigest(world2, 'club-1');
    expect(news.some((n) => n.kind === 'league' && n.text.includes('round 1'))).toBe(true);
  });
});

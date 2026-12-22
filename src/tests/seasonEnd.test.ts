import { beforeEach, describe, expect, it } from 'vitest';
import {
  advancePlayoffsToFinal,
  buildNewsDigest,
  computeStandings,
  ensureClubAvailable,
  ensurePromotionPlayoff,
  generateLeagueWorld,
  generatePlayoffBracket,
  getBoardCupTarget,
  getBoardTarget,
  getLeagueCompetitions,
  leagueFixturePrefix,
  simulateMatch,
  TUNING,
} from '../engine';
import type { Club, Fixture, LeagueWorld, PlayerAttributes, SeasonHistoryEntry } from '../engine';
import { SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

/** Same fixture seed as the game store uses, so test simulations match the store. */
function fixtureSeed(worldSeed: number, f: Fixture): number {
  let hash = worldSeed ^ 0x9e3779b9;
  for (let i = 0; i < f.id.length; i++) hash = Math.imul(hash ^ f.id.charCodeAt(i), 0x85ebca6b);
  return (hash >>> 0) || 12345;
}

function playFixtureForPreview(f: Fixture, clubMap: Map<string, Club>, worldSeed: number, allowDraw: boolean) {
  const home = clubMap.get(f.homeClubId)!;
  const away = clubMap.get(f.awayClubId)!;
  ensureClubAvailable(home);
  ensureClubAvailable(away);
  const res = simulateMatch(home, away, { seed: fixtureSeed(worldSeed, f), allowDraw });
  f.played = true;
  f.result = {
    homeGoals: res.homeGoals,
    awayGoals: res.awayGoals,
    wentToOvertime: res.wentToOvertime,
    seed: res.seed,
  };
  return res;
}

/** Plays every regular fixture of both divisions with the engine and returns the world and tables. */
function previewSeason(seed: number) {
  const world = generateLeagueWorld(seed);
  const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
  for (const comp of getLeagueCompetitions(world)) {
    for (const f of comp.schedule.fixtures) playFixtureForPreview(f, clubMap, world.seed, true);
  }
  const tableOf = (division: number) => {
    const comp = getLeagueCompetitions(world).find((c) => c.division === division)!;
    const ids = world.clubs.filter((c) => c.division === division).map((c) => c.id);
    return computeStandings(ids, comp.schedule.fixtures);
  };
  return { world, tableOf };
}

function makeSave(world: LeagueWorld, managedClub: Club, overrides: Partial<SaveGameData> = {}): SaveGameData {
  return {
    id: 'save-season-end-test',
    name: 'Season End Test',
    managerName: 'Coach',
    managedClubId: managedClub.id,
    currentRound: 1,
    updatedAt: new Date().toISOString(),
    version: SAVE_VERSION,
    world,
    seasonPlayerStats: {},
    matchSummaries: {},
    seasonHistory: [],
    transferMarket: [],
    difficulty: 'normal',
    boardTargetPosition: getBoardTarget(managedClub, 'normal', 10),
    boardCupTargetRound: getBoardCupTarget(managedClub),
    boardConfidence: TUNING.economy.confidenceStart,
    sacked: false,
    seasonStartAttributes: {} as Record<string, PlayerAttributes>,
    onboarding: { squadViewed: true, tacticsSaved: true, firstMatchPlayed: true },
    ...overrides,
  };
}

describe('Season-end store flows', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('patches the season history with the promotion play-off result and moves the clubs', async () => {
    const seed = 4321;
    const preview = previewSeason(seed);
    const d1 = preview.tableOf(1);
    const d2 = preview.tableOf(2);
    const upperClubId = d1[7]!.clubId; // 8th of Division 1
    const lowerClubId = d2[2]!.clubId; // 3rd of Division 2

    // Build one finished regular season and clone it for the two possible outcomes.
    const baseWorld = preview.world;
    const baseTables: NonNullable<SeasonHistoryEntry['tables']> = [1, 2].map((division) => ({
      division,
      standings: (division === 1 ? d1 : d2).map((row, idx) => ({
        clubId: row.clubId,
        position: idx + 1,
        points: row.points,
      })),
    }));

    const setup = () => {
      const world = structuredClone(baseWorld);
      const playoff = ensurePromotionPlayoff(world)!;
      expect(playoff.fixture.homeClubId).toBe(upperClubId);
      expect(playoff.fixture.awayClubId).toBe(lowerClubId);
      // Finish the top-division playoffs so the season is decided.
      const topComp = getLeagueCompetitions(world).find((c) => c.division === 1)!;
      const bracket = generatePlayoffBracket(d1, 1, topComp.schedule.totalRegularRounds + 1, leagueFixturePrefix(1));
      const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
      playFixtureForPreview(bracket.semi1, clubMap, world.seed, false);
      playFixtureForPreview(bracket.semi2, clubMap, world.seed, false);
      const withFinal = advancePlayoffsToFinal(bracket, topComp.schedule.totalRegularRounds + 2);
      const final = withFinal.final!;
      const finalRes = playFixtureForPreview(final, clubMap, world.seed, false);
      withFinal.championClubId = finalRes.homeGoals > finalRes.awayGoals ? final.homeClubId : final.awayClubId;
      topComp.schedule.playoffs = withFinal;

      // History entry recorded before the play-off: only the automatic swaps.
      const historyEntry: SeasonHistoryEntry = {
        seasonNumber: 1,
        championClubId: withFinal.championClubId,
        awards: [],
        standings: d1.map((row, idx) => ({ clubId: row.clubId, position: idx + 1, points: row.points })),
        boardTargetPosition: 7,
        boardTargetMet: false,
        managedPosition: 8,
        managedDivision: 1,
        managedPromoted: false,
        managedRelegated: false,
        divisionResults: [
          { division: 1, championClubId: withFinal.championClubId },
          { division: 2, championClubId: d2[0]!.clubId, runnerUpClubId: d2[1]!.clubId },
        ],
        tables: baseTables,
        promotedClubIds: d2.slice(0, 2).map((r) => r.clubId),
        relegatedClubIds: d1.slice(-2).map((r) => r.clubId),
      };
      const managedClub = world.clubs.find((c) => c.id === upperClubId)!;
      const save = makeSave(world, managedClub, {
        seasonHistory: [historyEntry],
        boardTargetPosition: 7,
        boardConfidence: 60,
      });
      return { save, playoff, home: world.clubs.find((c) => c.id === upperClubId)!, away: world.clubs.find((c) => c.id === lowerClubId)! };
    };

    // Find one playoff result with a home win and one with an away win.
    const probe = setup();
    let homeWinResult = null as ReturnType<typeof simulateMatch> | null;
    let awayWinResult = null as ReturnType<typeof simulateMatch> | null;
    for (let s = 1; s <= 200 && (!homeWinResult || !awayWinResult); s++) {
      const res = simulateMatch(probe.home, probe.away, { seed: s, allowDraw: false });
      if (res.homeGoals > res.awayGoals && !homeWinResult) homeWinResult = res;
      if (res.awayGoals > res.homeGoals && !awayWinResult) awayWinResult = res;
    }
    expect(homeWinResult).not.toBeNull();
    expect(awayWinResult).not.toBeNull();

    for (const scenario of [
      { name: 'lower club wins', result: awayWinResult!, awayWon: true },
      { name: 'higher club wins', result: homeWinResult!, awayWon: false },
    ]) {
      const { save, playoff } = setup();
      useGameStore.setState({ activeSave: save, statusMessage: null });
      await useGameStore.getState().recordCompletedMatch(playoff.fixture.id, scenario.result);

      const after = useGameStore.getState().activeSave!;
      const entry = after.seasonHistory!.find((h) => h.seasonNumber === 1)!;
      const review = after.roundReview!;
      const autoPromoted = d2.slice(0, 2).map((r) => r.clubId);
      const autoRelegated = d1.slice(-2).map((r) => r.clubId);
      if (scenario.awayWon) {
        expect(entry.promotedClubIds).toContain(lowerClubId);
        expect(entry.relegatedClubIds).toContain(upperClubId);
        expect(entry.promotedClubIds).toHaveLength(autoPromoted.length + 1);
        expect(entry.relegatedClubIds).toHaveLength(autoRelegated.length + 1);
        expect(entry.managedRelegated).toBe(true);
        expect(entry.managedPromoted).toBe(false);
      } else {
        expect(entry.promotedClubIds).not.toContain(lowerClubId);
        expect(entry.relegatedClubIds).not.toContain(upperClubId);
        expect(entry.promotedClubIds).toEqual(autoPromoted);
        expect(entry.relegatedClubIds).toEqual(autoRelegated);
        expect(entry.managedRelegated).toBe(false);
        expect(entry.managedPromoted).toBe(false);
      }
      // The play-off result is part of the round review (cup results may be in it too).
      expect(review.isPlayoff).toBe(true);
      const playoffLine = review.results.find(
        (r) => r.homeClubId === upperClubId && r.awayClubId === lowerClubId,
      );
      expect(playoffLine).toMatchObject({
        homeGoals: scenario.result.homeGoals,
        awayGoals: scenario.result.awayGoals,
      });

      // New season: the clubs swap only when the lower club won.
      await useGameStore.getState().startNextSeason();
      const nextSave = useGameStore.getState().activeSave!;
      expect(nextSave.world.seasonNumber).toBe(2);
      expect(nextSave.world.clubs.find((c) => c.id === lowerClubId)!.division).toBe(scenario.awayWon ? 1 : 2);
      expect(nextSave.world.clubs.find((c) => c.id === upperClubId)!.division).toBe(scenario.awayWon ? 2 : 1);
      // The history entry is kept in the next season.
      const kept = nextSave.seasonHistory!.find((h) => h.seasonNumber === 1)!;
      expect(kept.relegatedClubIds).toEqual(entry.relegatedClubIds);
    }
  }, 60_000);

  it('sacks the manager at zero confidence and lets them take a lower club', async () => {
    const seed = 4321;
    const preview = previewSeason(seed);
    const d1 = preview.tableOf(1);
    // Pick a top-division club that misses its board target, is not in the top 4
    // (no managed playoffs) and is not 8th (no managed promotion play-off).
    const candidateIndex = d1.findIndex((row, idx) => {
      const position = idx + 1;
      const club = preview.world.clubs.find((c) => c.id === row.clubId)!;
      return position > getBoardTarget(club, 'normal', 10) && position > 4 && position !== 8;
    });
    expect(candidateIndex).toBeGreaterThanOrEqual(0);
    const candidate = d1[candidateIndex]!;
    const club = preview.world.clubs.find((c) => c.id === candidate.clubId)!;

    // World where only the managed club's last regular fixture is still unplayed.
    const world = structuredClone(preview.world);
    const league = getLeagueCompetitions(world).find((c) => c.division === 1)!;
    const lastFixture = league.schedule.fixtures.find(
      (f) =>
        f.round === league.schedule.totalRegularRounds &&
        (f.homeClubId === club.id || f.awayClubId === club.id),
    )!;
    expect(lastFixture).toBeDefined();
    lastFixture.played = false;
    delete lastFixture.result;
    const managed = world.clubs.find((c) => c.id === club.id)!;
    const save = makeSave(world, managed, {
      currentRound: league.schedule.totalRegularRounds,
      boardTargetPosition: getBoardTarget(club, 'normal', 10),
      boardConfidence: 5,
    });
    useGameStore.setState({ activeSave: save, statusMessage: null });

    const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
    const lastResult = playFixtureForPreview(lastFixture, clubMap, world.seed, true);
    await useGameStore.getState().recordCompletedMatch(lastFixture.id, lastResult);

    const sacked = useGameStore.getState().activeSave!;
    expect(sacked.world.seasonNumber).toBe(1);
    expect(sacked.boardConfidence).toBe(0);
    expect(sacked.sacked).toBe(true);
    expect(sacked.seasonHistory).toHaveLength(1);
    const entry = sacked.seasonHistory![0]!;
    expect(entry.boardTargetMet).toBe(false);
    expect(entry.boardConfidence).toBe(0);

    // A sacked manager cannot start the next season yet.
    await useGameStore.getState().startNextSeason();
    expect(useGameStore.getState().activeSave!.world.seasonNumber).toBe(1);
    expect(useGameStore.getState().statusMessage).toMatch(/Take a new club/i);

    // Take a lower club: same division with a lower tier.
    const lowerClub = sacked.world.clubs
      .filter((c) => c.id !== managed.id && c.division === managed.division && c.tier < managed.tier)
      .sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name))[0]!;
    expect(lowerClub).toBeDefined();
    await useGameStore.getState().takeJobAtClub(lowerClub.id);
    const rehired = useGameStore.getState().activeSave!;
    expect(rehired.sacked).toBe(false);
    expect(rehired.managedClubId).toBe(lowerClub.id);
    expect(rehired.boardConfidence).toBe(TUNING.economy.confidenceAfterNewJob);
    expect(rehired.boardTargetPosition).toBe(getBoardTarget(lowerClub, 'normal', 10));
    expect(rehired.boardCupTargetRound).toBe(getBoardCupTarget(lowerClub));
    expect(rehired.roundReview).toBeUndefined();

    // With a new club the next season can start, including the youth intake news.
    await useGameStore.getState().startNextSeason();
    const next = useGameStore.getState().activeSave!;
    expect(next.world.seasonNumber).toBe(2);
    expect(next.managedClubId).toBe(lowerClub.id);
    expect(next.sacked).toBe(false);
    expect(useGameStore.getState().statusMessage).toMatch(/Youth intake: \d+ new player/);
  }, 60_000);

  it('announces the youth intake in the new season and in the news digest', async () => {
    const seed = 4321;
    const preview = previewSeason(seed);
    const world = preview.world;
    // Finish the top-division playoffs so the season is decided.
    const league = getLeagueCompetitions(world).find((c) => c.division === 1)!;
    const d1 = preview.tableOf(1);
    const bracket = generatePlayoffBracket(d1, 1, league.schedule.totalRegularRounds + 1, leagueFixturePrefix(1));
    const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
    playFixtureForPreview(bracket.semi1, clubMap, world.seed, false);
    playFixtureForPreview(bracket.semi2, clubMap, world.seed, false);
    const withFinal = advancePlayoffsToFinal(bracket, league.schedule.totalRegularRounds + 2);
    const final = withFinal.final!;
    const finalRes = playFixtureForPreview(final, clubMap, world.seed, false);
    withFinal.championClubId = finalRes.homeGoals > finalRes.awayGoals ? final.homeClubId : final.awayClubId;
    league.schedule.playoffs = withFinal;

    // The news digest has no youth item before the intake.
    const managedClub = world.clubs.find((c) => c.id === d1[0]!.clubId)!;
    expect(buildNewsDigest(world, managedClub.id).some((n) => n.kind === 'youth')).toBe(false);

    useGameStore.setState({ activeSave: makeSave(world, managedClub), statusMessage: null });
    await useGameStore.getState().startNextSeason();
    const state = useGameStore.getState();
    const save = state.activeSave!;
    expect(save.world.seasonNumber).toBe(2);
    // The new season market is left for the manager: no listing is already in a squad.
    const rosterIds = new Set(save.world.clubs.flatMap((c) => c.roster.map((p) => p.id)));
    expect(save.transferMarket!.length).toBeGreaterThan(0);
    expect(save.transferMarket!.length).toBeLessThanOrEqual(12);
    expect(save.transferMarket!.every((l) => !rosterIds.has(l.player.id))).toBe(true);
    const intake = save.world.clubs
      .find((c) => c.id === save.managedClubId)!
      .roster.filter((p) => p.id.includes(`-intake-s2-`));
    expect(intake.length).toBeGreaterThanOrEqual(1);
    expect(intake.length).toBeLessThanOrEqual(2);
    expect(state.statusMessage).toContain(`Youth intake: ${intake.length} new player`);
    const news = buildNewsDigest(save.world, save.managedClubId);
    const youthNews = news.find((n) => n.kind === 'youth');
    expect(youthNews).toBeDefined();
    expect(youthNews!.text).toContain(`Youth intake: ${intake.length} young player`);
  }, 60_000);
});

import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildNewsDigest,
  classOfTeam,
  generateJobOffers,
  generateLeagueWorld,
  getBoardTarget,
  CAREER_RANK,
  createManagerCareer,
  getPlayoffsCompetition,
  seasonDecided,
  simulateMatch,
  TUNING,
} from '../engine';
import type { Club, LeagueWorld, PlayerAttributes } from '../engine';
import { exportSaveToJson, parseImportedSave, SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';
import { playSeason } from './playSeason';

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
    boardConfidence: TUNING.economy.confidenceStart,
    sacked: false,
    seasonStartAttributes: {} as Record<string, PlayerAttributes>,
    onboarding: { squadViewed: true, tacticsSaved: true, firstMatchPlayed: true },
    ...overrides,
  };
}

const store = () => useGameStore.getState();

describe('Season-end store flows', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('announces the youth intake in the new season and in the news digest', async () => {
    const world = generateLeagueWorld(4321);
    playSeason(world);
    const managedClub = world.clubs.find((c) => c.id === 'club-1')!;
    expect(buildNewsDigest(world, managedClub.id).some((n) => n.kind === 'youth')).toBe(false);

    useGameStore.setState({ activeSave: makeSave(world, managedClub) });
    await store().startNextSeason();
    const save = store().activeSave!;
    expect(save.world.seasonNumber).toBe(2);
    // The new season market is left for the manager: no listing is already in a squad.
    const rosterIds = new Set(save.world.clubs.flatMap((c) => c.roster.map((p) => p.id)));
    expect(save.transferMarket!.length).toBeGreaterThan(0);
    expect(save.transferMarket!.every((l) => !rosterIds.has(l.player.id))).toBe(true);
    const intake = save.world.clubs
      .find((c) => c.id === save.managedClubId)!
      .roster.filter((p) => p.id.includes(`-intake-s2-`));
    expect(intake.length).toBeGreaterThanOrEqual(1);
    expect(store().statusMessage).toContain(`Youth intake: ${intake.length} new player`);
    const youthNews = buildNewsDigest(save.world, save.managedClubId).find((n) => n.kind === 'youth');
    expect(youthNews!.text).toContain(`Youth intake: ${intake.length} young player`);
  }, 60_000);

  it('starts at U15 1e klasse, moves every youth team on and keeps players within the age limit', async () => {
    await store().startNewCareer({ managerName: 'Coach', clubId: firstTeamOf('u15-1e'), seed: 11 });
    const start = store().activeSave!;
    const managed = start.world.clubs.find((c) => c.id === start.managedClubId)!;
    expect(managed.classId).toBe('u15-1e');
    expect(start.world.clubs).toHaveLength(8);
    expect(start.world.competitions.map((c) => c.kind)).toEqual(['league']);
    expect(start.transferMarket).toEqual([]);

    const world = structuredClone(start.world);
    playSeason(world);
    useGameStore.setState({ activeSave: { ...start, world } });
    await store().startNextSeason();
    const next = store().activeSave!;
    expect(next.world.seasonNumber).toBe(2);
    expect(['u15-1e', 'u15-hk']).toContain(classOfTeam(next.world.pyramid, next.managedClubId));
    for (const club of next.world.clubs) {
      expect(club.roster.every((p) => p.age <= 14)).toBe(true);
      expect(club.roster.filter((p) => p.gender === 'F').length).toBeGreaterThanOrEqual(4);
      expect(club.roster.filter((p) => p.gender === 'M').length).toBeGreaterThanOrEqual(4);
    }
  }, 60_000);

  it('offers higher jobs for reputation and moves to the new team next season', async () => {
    await store().startNewCareer({ managerName: 'Coach', clubId: firstTeamOf('3e'), seed: 12 });
    const start = store().activeSave!;
    const offers = generateJobOffers(
      { ...createManagerCareer(2), reputation: 100 },
      start.world,
      start.managedClubId,
    );
    expect(offers.length).toBeGreaterThan(0);
    for (const offer of offers) expect(CAREER_RANK[offer.classId]).toBeGreaterThan(CAREER_RANK['3e']);
    const offer = offers[0]!;

    useGameStore.setState({ activeSave: { ...start, jobOffers: offers } });
    expect((await store().acceptJobOffer(offer.clubId)).ok).toBe(true);
    // Nothing changes until the new season.
    expect(store().activeSave!.managedClubId).toBe(start.managedClubId);

    const world = structuredClone(start.world);
    playSeason(world);
    useGameStore.setState({ activeSave: { ...store().activeSave!, world } });
    await store().startNextSeason();
    const next = store().activeSave!;
    expect(next.managedClubId).toBe(offer.clubId);
    expect(next.pendingTeamId).toBeUndefined();
    expect(next.world.clubs.some((c) => c.id === offer.clubId)).toBe(true);
  }, 60_000);

  it('plays a season with play-offs through the store and records the history', async () => {
    const clubId = generateLeagueWorld(15).pyramid.poules['u15-hk'][0]![0]!;
    await store().startNewCareer({ managerName: 'Coach', clubId, seed: 15 });
    for (let i = 0; i < 30; i++) {
      const next = store().getNextFixtureForManagedClub();
      if (next) await store().simulateRestOfRound();
      else await store().advanceNextRoundAiOnly();
      const fixture = store().getNextFixtureForManagedClub();
      if (fixture) {
        const world = structuredClone(store().activeSave!.world);
        const home = world.clubs.find((c) => c.id === fixture.homeClubId)!;
        const away = world.clubs.find((c) => c.id === fixture.awayClubId)!;
        await store().recordCompletedMatch(
          fixture.id,
          simulateMatch(home, away, { seed: 100 + i, allowDraw: fixture.stage === 'regular' }),
        );
      }
      if (seasonDecided(store().activeSave!.world)) break;
    }
    const save = store().activeSave!;
    expect(seasonDecided(save.world)).toBe(true);
    const entry = save.seasonHistory![0]!;
    const final = getPlayoffsCompetition(save.world)!.ties.find((t) => t.spec.id === 'u15-hk-final')!;
    expect(entry.championClubId).toBe(final.winnerId);
    await store().startNextSeason();
    expect(store().activeSave!.world.seasonNumber).toBe(2);
  }, 120_000);

  it('offers only lower jobs after a sacking', () => {
    const world = generateLeagueWorld(13);
    const offers = generateJobOffers(createManagerCareer(3), world, 'club-1', { sacked: true });
    expect(offers.length).toBeGreaterThan(0);
    for (const offer of offers) expect(CAREER_RANK[offer.classId]).toBeLessThan(CAREER_RANK.kl);
  });

  it('round-trips a save and refuses one from before the pyramid', () => {
    const world = generateLeagueWorld(14);
    const json = exportSaveToJson(makeSave(world, world.clubs[0]!));
    expect(parseImportedSave(json).ok).toBe(true);
    const old = parseImportedSave(JSON.stringify({ ...JSON.parse(json), version: 18 }));
    expect(old).toEqual({ ok: false, error: expect.stringContaining('older version') });
  });
});

/** The first team listed in a class of the world with the same seed. */
function firstTeamOf(classId: 'u15-1e' | '3e'): string {
  const seed = classId === '3e' ? 12 : 11;
  return generateLeagueWorld(seed).pyramid.poules[classId][0]![0]!;
}

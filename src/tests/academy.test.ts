import { beforeEach, describe, expect, it } from 'vitest';
import { venueOf } from '../engine';
import {
  SeededRng,
  TUNING,
  academyIntakeBonus,
  academyLevel,
  academyQualityBoost,
  academySeasonCost,
  academyUpgradeCost,
  advanceWorldToNextSeason,
  generateLeagueWorld,
  generateYouthProspects,
  playYouthMatch,
  scoutingPotentialError,
  youthMatchEligiblePlayers,
} from '../engine';
import type { Club, LeagueWorld, PlayerAttributes } from '../engine';
import { migrateSave, SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

function makeSave(world: LeagueWorld, club: Club, currentRound = 1): SaveGameData {
  return {
    id: 'save-academy-test',
    name: 'Academy Test',
    managerName: 'Coach',
    managedClubId: club.id,
    currentRound,
    updatedAt: new Date().toISOString(),
    version: SAVE_VERSION,
    world,
    seasonPlayerStats: {},
    matchSummaries: {},
    seasonHistory: [],
    transferMarket: [],
    difficulty: 'normal',
    boardTargetPosition: 5,
    boardCupTargetRound: 2,
    boardConfidence: 60,
    sacked: false,
    seasonStartAttributes: {} as Record<string, PlayerAttributes>,
    youthProspects: [],
  };
}

function withAcademy(world: LeagueWorld, clubId: string, level: number | undefined): LeagueWorld {
  const copy = structuredClone(world);
  const club = copy.clubs.find((c) => c.id === clubId)!;
  if (level === undefined) delete club.academyLevel;
  else club.academyLevel = level;
  return copy;
}

function intakeCount(club: Club, season: number): number {
  return club.roster.filter((p) => p.id.includes(`-intake-s${season}-`)).length;
}

describe('Youth academy, scouting and youth matches', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('has academy levels 1-5 with growing costs and intake bonuses', () => {
    expect(academyLevel({ academyLevel: undefined })).toBe(1);
    expect(academyLevel({ academyLevel: 0 })).toBe(1);
    expect(academyLevel({ academyLevel: 9 })).toBe(5);
    expect(academySeasonCost(1)).toBe(0);
    expect(academySeasonCost(3)).toBeGreaterThan(academySeasonCost(2));
    expect(academyIntakeBonus(1)).toBe(0);
    expect(academyIntakeBonus(3)).toBeGreaterThan(academyIntakeBonus(1));
    expect(academyQualityBoost(1)).toBe(0);
    expect(academyQualityBoost(3)).toBeGreaterThan(academyQualityBoost(1));
    expect(scoutingPotentialError(1)).toBeGreaterThan(scoutingPotentialError(5));
    expect(academyUpgradeCost({ academyLevel: 5 })).toBeNull();
    const first = academyUpgradeCost({ academyLevel: 1 })!;
    const second = academyUpgradeCost({ academyLevel: 2 })!;
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(first);
  });

  it('scouts deterministic young prospects with a clearer potential range at higher levels', () => {
    const world = generateLeagueWorld(1234);
    const club = withAcademy(world, world.clubs[0]!.id, 1).clubs[0]!;
    const base = generateYouthProspects(club, world.seed, 1);
    expect(base).toHaveLength(3);
    expect(generateYouthProspects(club, world.seed, 1)).toEqual(base);
    for (const prospect of base) {
      expect(prospect.player.age).toBeGreaterThanOrEqual(16);
      expect(prospect.player.age).toBeLessThanOrEqual(19);
      expect(prospect.potentialMin).toBeLessThanOrEqual(prospect.player.potential);
      expect(prospect.potentialMax).toBeGreaterThanOrEqual(prospect.player.potential);
      expect(prospect.potentialMax - prospect.potentialMin).toBeLessThanOrEqual(
        2 * scoutingPotentialError(1),
      );
      expect(prospect.player.traits?.length ?? 0).toBeGreaterThanOrEqual(1);
    }
    const highClub = withAcademy(world, world.clubs[0]!.id, 5).clubs[0]!;
    const high = generateYouthProspects(highClub, world.seed, 1);
    expect(high.length).toBeGreaterThan(base.length);
    expect(high[0]!.potentialMax - high[0]!.potentialMin).toBeLessThan(
      base[0]!.potentialMax - base[0]!.potentialMin,
    );
  });

  it('keeps the current annual intake at level 1 and improves it at higher levels', () => {
    const world = generateLeagueWorld(555);
    const club = world.clubs[0]!;
    const nextSeason = world.seasonNumber + 1;
    const rngSeed = 777;

    const fallbackUndefined = advanceWorldToNextSeason(
      withAcademy(world, club.id, undefined),
      new SeededRng(rngSeed),
      { excludeClubId: club.id },
    );
    const levelOne = advanceWorldToNextSeason(
      withAcademy(world, club.id, 1),
      new SeededRng(rngSeed),
      { excludeClubId: club.id },
    );
    const clubFallback = fallbackUndefined.world.clubs.find((c) => c.id === club.id)!;
    const clubOne = levelOne.world.clubs.find((c) => c.id === club.id)!;
    expect(intakeCount(clubOne, nextSeason)).toBe(intakeCount(clubFallback, nextSeason));
    expect(academyLevel(clubFallback)).toBe(1);

    const levelThree = advanceWorldToNextSeason(
      withAcademy(world, club.id, 3),
      new SeededRng(rngSeed),
      { excludeClubId: club.id },
    );
    const clubThree = levelThree.world.clubs.find((c) => c.id === club.id)!;
    expect(intakeCount(clubThree, nextSeason)).toBeGreaterThan(intakeCount(clubOne, nextSeason));
    // The academy season cost is paid at the season end.
    const budgetOne = clubOne.budget ?? 0;
    const budgetThree = clubThree.budget ?? 0;
    expect(Math.round((budgetOne - budgetThree) * 10) / 10).toBeCloseTo(
      academySeasonCost(3),
      1,
    );
  });

  it('plays a youth match that develops young players without a first-team round', () => {
    const world = generateLeagueWorld(909);
    const club = structuredClone(world.clubs[0]!);
    club.roster = club.roster.map((p, idx) => ({
      ...p,
      age: idx < 6 ? 19 : 27,
      injuryMatches: 0,
      potential: idx < 6 ? 99 : p.potential,
      traits: [],
    }));
    const eligible = youthMatchEligiblePlayers(club);
    expect(eligible).toHaveLength(6);
    const before = eligible.map((p) => ({
      id: p.id,
      form: p.form,
      morale: p.morale,
      attrs: { ...p.attributes },
    }));
    const outcome = playYouthMatch(club, new SeededRng(2024), 1, 1);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.goalsFor).toBeGreaterThanOrEqual(0);
    expect(outcome.goalsAgainst).toBeGreaterThanOrEqual(0);
    expect(outcome.playersUsed).toBe(6);
    for (const prev of before) {
      const now = club.roster.find((p) => p.id === prev.id)!;
      expect(now.form).toBeGreaterThanOrEqual(prev.form);
      expect(now.morale).toBeGreaterThanOrEqual(prev.morale);
    }
    for (const gain of outcome.gains) {
      const player = club.roster.find((p) => p.id === gain.playerId)!;
      expect(player.attributes[gain.attribute]).toBeGreaterThan(
        before.find((p) => p.id === gain.playerId)!.attrs[gain.attribute],
      );
    }
    // Deterministic for the same seed.
    const clone = structuredClone(club);
    const again = playYouthMatch(clone, new SeededRng(2024), 1, 1);
    expect(again).toEqual(outcome);

    // Too few fit U23 players fails cleanly.
    const oldClub = structuredClone(world.clubs[0]!);
    oldClub.roster = oldClub.roster.map((p) => ({ ...p, age: 28, injuryMatches: 0 }));
    const fail = playYouthMatch(oldClub, new SeededRng(1), 1, 1);
    expect(fail.ok).toBe(false);
  });

  it('upgrades the academy, scouts and signs prospects, and limits youth matches per round', async () => {
    const world = generateLeagueWorld(404);
    const club = world.clubs[0]!;
    club.budget = 200;
    club.academyLevel = 1;
    // Guarantee enough U23 players.
    club.roster = club.roster.map((p, idx) => ({ ...p, age: idx < 6 ? 20 : 27, injuryMatches: 0 }));
    useGameStore.setState({ activeSave: makeSave(world, club), statusMessage: null });

    // On the municipal field the academy cannot grow yet.
    const blocked = await useGameStore.getState().upgradeAcademy();
    expect(blocked.ok).toBe(false);
    club.venue = { ...venueOf(club), fieldTenure: 'shared' };
    useGameStore.setState({ activeSave: makeSave(world, club) });

    const upgrade = await useGameStore.getState().upgradeAcademy();
    expect(upgrade.ok).toBe(true);
    let state = useGameStore.getState().activeSave!;
    let managed = state.world.clubs.find((c) => c.id === club.id)!;
    expect(managed.academyLevel).toBe(2);
    expect(managed.budget).toBe(200 - academyUpgradeCost({ academyLevel: 1 })!);

    const budgetBeforeScout = managed.budget!;
    const scout = await useGameStore.getState().scoutYouthProspects();
    expect(scout.ok).toBe(true);
    state = useGameStore.getState().activeSave!;
    managed = state.world.clubs.find((c) => c.id === club.id)!;
    expect(state.youthProspects).toHaveLength(3);
    expect(state.youthScoutSeason).toBe(state.world.seasonNumber);
    expect(managed.budget).toBe(budgetBeforeScout - 1);

    const again = await useGameStore.getState().scoutYouthProspects();
    expect(again.ok).toBe(false);

    const prospect = state.youthProspects![0]!;
    const rosterBefore = managed.roster.length;
    const sign = await useGameStore.getState().signYouthProspect(prospect.player.id);
    expect(sign.ok).toBe(true);
    state = useGameStore.getState().activeSave!;
    managed = state.world.clubs.find((c) => c.id === club.id)!;
    expect(managed.roster.length).toBe(rosterBefore + 1);
    expect(managed.roster.some((p) => p.id === prospect.player.id)).toBe(true);
    expect(state.youthProspects).toHaveLength(2);
    expect(managed.roster.find((p) => p.id === prospect.player.id)!.contractEnd).toBe(
      state.world.seasonNumber + TUNING.contracts.renewalYears - 1,
    );

    const roundBefore = state.currentRound;
    const youth = await useGameStore.getState().playYouthMatch();
    expect(youth.ok).toBe(true);
    state = useGameStore.getState().activeSave!;
    expect(state.currentRound).toBe(roundBefore);
    expect(state.youthLastMatchKey).toBe(`${state.world.seasonNumber}:${roundBefore}`);
    const duplicate = await useGameStore.getState().playYouthMatch();
    expect(duplicate.ok).toBe(false);
    // The next round allows another youth match.
    useGameStore.setState({ activeSave: { ...state, currentRound: roundBefore + 1 } });
    const nextRound = await useGameStore.getState().playYouthMatch();
    expect(nextRound.ok).toBe(true);
  });

  it('migrates old saves with academy level 1 and empty prospect data', () => {
    const world = generateLeagueWorld(606);
    const club = world.clubs[0]!;
    const save = makeSave(world, club);
    for (const c of save.world.clubs) delete c.academyLevel;
    delete save.youthProspects;
    delete save.youthScoutSeason;
    delete save.youthLastMatchKey;
    save.version = 13;
    const migrated = migrateSave(save);
    expect(migrated.version).toBe(SAVE_VERSION);
    for (const c of migrated.world.clubs) expect(c.academyLevel).toBe(1);
    expect(migrated.youthProspects).toEqual([]);
    expect(migrated.youthScoutSeason).toBeUndefined();
    expect(migrated.youthLastMatchKey).toBeUndefined();
  });
});

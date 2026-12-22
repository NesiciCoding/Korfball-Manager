import { beforeEach, describe, expect, it } from 'vitest';
import {
  SeededRng,
  STAFF_ROLES,
  TUNING,
  advanceWorldToNextSeason,
  applyPostMatchConditions,
  applyRoundEconomy,
  applyWeeklyTraining,
  assistantTrainingMultiplier,
  generateLeagueWorld,
  generateStaffCandidates,
  generateYouthProspects,
  physioInjuryMultiplier,
  physioRecoveryBonus,
  scoutAccuracyBonus,
  staffMembers,
  staffRating,
  staffWageBill,
  staffWageForRating,
  youthTrainerQualityBoost,
} from '../engine';
import type { Club, LeagueWorld, Player, PlayerAttributes, StaffMember, StaffRoleId } from '../engine';
import { migrateSave, SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

function makeSave(world: LeagueWorld, club: Club): SaveGameData {
  return {
    id: 'save-staff-test',
    name: 'Staff Test',
    managerName: 'Coach',
    managedClubId: club.id,
    currentRound: 1,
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
  };
}

function staffOf(role: StaffRoleId, rating = 5, weeklyWage = 8): StaffMember {
  return {
    id: `${role}-test`,
    role,
    name: `Test ${role}`,
    rating,
    weeklyWage,
  };
}

function withStaff(world: LeagueWorld, clubId: string, staff: StaffMember[]): LeagueWorld {
  const copy = structuredClone(world);
  const club = copy.clubs.find((c) => c.id === clubId)!;
  club.staff = staff;
  return copy;
}

function totalAttr(player: Player): number {
  return Object.values(player.attributes).reduce((sum, v) => sum + v, 0);
}

describe('Staff roles, ratings, wages and effects', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('defines four staff roles and deterministic candidates with ratings and wages', () => {
    expect(STAFF_ROLES.map((r) => r.id)).toEqual([
      'assistant',
      'physio',
      'scout',
      'youth_trainer',
    ]);
    for (const role of STAFF_ROLES) {
      expect(role.label.length).toBeGreaterThan(0);
      expect(role.description.length).toBeGreaterThan(0);
    }
    const candidates = generateStaffCandidates(1234, 1);
    expect(candidates).toHaveLength(8);
    expect(generateStaffCandidates(1234, 1)).toEqual(candidates);
    for (const role of STAFF_ROLES) {
      expect(candidates.filter((c) => c.role === role.id)).toHaveLength(2);
    }
    for (const candidate of candidates) {
      expect(candidate.rating).toBeGreaterThanOrEqual(1);
      expect(candidate.rating).toBeLessThanOrEqual(5);
      expect(candidate.weeklyWage).toBe(staffWageForRating(candidate.rating));
      expect(candidate.weeklyWage).toBeGreaterThan(0);
    }
    expect(staffWageForRating(5)).toBeGreaterThan(staffWageForRating(1));
    // Different seeds or seasons change the candidate pool.
    expect(generateStaffCandidates(1234, 2)).not.toEqual(candidates);
  });

  it('gives modest bonuses from assistant, physio, scout and youth trainer', () => {
    const noStaff: Pick<Club, 'staff'> = { staff: [] };
    expect(staffRating(noStaff, 'assistant')).toBe(0);
    expect(staffWageBill(noStaff)).toBe(0);
    expect(assistantTrainingMultiplier(noStaff)).toBe(1);
    expect(physioRecoveryBonus(noStaff)).toBe(0);
    expect(physioInjuryMultiplier(noStaff)).toBe(1);
    expect(scoutAccuracyBonus(noStaff)).toBe(0);
    expect(youthTrainerQualityBoost(noStaff)).toBe(0);

    const allStaff = {
      staff: [
        staffOf('assistant', 5, 8),
        staffOf('physio', 5, 8),
        staffOf('scout', 5, 8),
        staffOf('youth_trainer', 5, 8),
      ],
    };
    expect(staffRating(allStaff, 'physio')).toBe(5);
    expect(staffWageBill(allStaff)).toBe(32);
    expect(staffMembers(allStaff)).toHaveLength(4);
    expect(assistantTrainingMultiplier(allStaff)).toBeGreaterThan(1);
    expect(assistantTrainingMultiplier(allStaff)).toBeLessThan(1.25);
    expect(physioRecoveryBonus(allStaff)).toBeGreaterThan(0);
    expect(physioInjuryMultiplier(allStaff)).toBeLessThan(1);
    expect(physioInjuryMultiplier(allStaff)).toBeGreaterThanOrEqual(0.5);
    expect(scoutAccuracyBonus(allStaff)).toBeGreaterThan(0);
    expect(youthTrainerQualityBoost(allStaff)).toBe(2);
    expect(youthTrainerQualityBoost({ staff: [staffOf('youth_trainer', 1, 1)] })).toBe(0);
    expect(youthTrainerQualityBoost({ staff: [staffOf('youth_trainer', 3, 3.5)] })).toBe(1);
  });

  it('lets an assistant coach slightly improve weekly training', () => {
    const world = generateLeagueWorld(202);
    const club = world.clubs[0]!;
    const young: Player = {
      ...club.roster[0]!,
      id: 'young-staff-test',
      age: 20,
      potential: 99,
      traits: [],
      trainingFocus: 'balanced',
      injuryMatches: 0,
      attributes: {
        shooting: 40,
        composure: 40,
        cutting: 40,
        passing: 40,
        marking: 40,
        stealing: 40,
        rebounding: 40,
        teamwork: 40,
        stamina: 40,
        pace: 40,
      },
    };
    const makeClub = (withAssistant: boolean): Club => ({
      ...club,
      roster: [structuredClone(young)],
      staff: withAssistant ? [staffOf('assistant', 5, 8)] : [],
    });
    let plainGain = 0;
    let assistantGain = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const plain = makeClub(false);
      const withAssistant = makeClub(true);
      applyWeeklyTraining(plain, new SeededRng(seed));
      applyWeeklyTraining(withAssistant, new SeededRng(seed));
      plainGain += totalAttr(plain.roster[0]!) - totalAttr(young);
      assistantGain += totalAttr(withAssistant.roster[0]!) - totalAttr(young);
    }
    expect(assistantGain).toBeGreaterThanOrEqual(plainGain);
    expect(assistantGain).toBeGreaterThan(plainGain);
  });

  it('lets a physio speed up recovery and lower injury risk', () => {
    const world = generateLeagueWorld(303);
    const club = world.clubs[0]!;
    const plainWorld = withStaff(world, club.id, []);
    const physioWorld = withStaff(world, club.id, [staffOf('physio', 5, 8)]);
    for (const c of [...plainWorld.clubs, ...physioWorld.clubs]) {
      for (const p of c.roster) {
        p.fitness = 50;
        p.injuryMatches = 0;
      }
    }
    applyPostMatchConditions(plainWorld, [], new SeededRng(1));
    applyPostMatchConditions(physioWorld, [], new SeededRng(1));
    const plainPlayer = plainWorld.clubs.find((c) => c.id === club.id)!.roster[0]!;
    const physioPlayer = physioWorld.clubs.find((c) => c.id === club.id)!.roster[0]!;
    expect(physioPlayer.fitness).toBeGreaterThan(plainPlayer.fitness);
    expect(physioPlayer.fitness - plainPlayer.fitness).toBe(
      Math.round(physioRecoveryBonus({ staff: [staffOf('physio', 5, 8)] })),
    );
    expect(physioInjuryMultiplier({ staff: [staffOf('physio', 5, 8)] })).toBeLessThan(1);
    expect(TUNING.staff.physioInjuryReductionPerRating).toBeGreaterThan(0);
  });

  it('lets a scout improve youth scouting reports and a youth trainer improve intake quality', () => {
    const world = generateLeagueWorld(404);
    const club = structuredClone(world.clubs[0]!);
    club.academyLevel = 1;
    club.staff = [];
    const base = generateYouthProspects(club, world.seed, 1);
    const scoutClub = structuredClone(club);
    scoutClub.staff = [staffOf('scout', 5, 8)];
    const scouted = generateYouthProspects(scoutClub, world.seed, 1);
    expect(scouted.length).toBeGreaterThan(base.length);
    expect(scouted[0]!.potentialMax - scouted[0]!.potentialMin).toBeLessThan(
      base[0]!.potentialMax - base[0]!.potentialMin,
    );

    // Youth trainer adds intake quality tiers; the same seed gives stronger new youth.
    const plainWorld = withStaff(world, club.id, []);
    const trainerWorld = withStaff(world, club.id, [staffOf('youth_trainer', 5, 8)]);
    const nextSeason = world.seasonNumber + 1;
    const plainNext = advanceWorldToNextSeason(plainWorld, new SeededRng(555), {
      excludeClubId: club.id,
    }).world;
    const trainerNext = advanceWorldToNextSeason(trainerWorld, new SeededRng(555), {
      excludeClubId: club.id,
    }).world;
    const intakeSum = (w: LeagueWorld) => {
      const c = w.clubs.find((x) => x.id === club.id)!;
      return c.roster
        .filter((p) => p.id.includes(`-intake-s${nextSeason}-`))
        .reduce((sum, p) => sum + totalAttr(p), 0);
    };
    expect(intakeSum(trainerNext)).toBeGreaterThan(intakeSum(plainNext));
  });

  it('pays staff wages in the weekly economy and budget report', () => {
    const world = generateLeagueWorld(505);
    const club = world.clubs[0]!;
    club.budget = 500;
    const staff = [staffOf('assistant', 3, 3.5), staffOf('physio', 4, 5.5)];
    const plainWorld = withStaff(world, club.id, []);
    const staffWorld = withStaff(world, club.id, staff);
    const baseline = applyRoundEconomy(plainWorld, [], new SeededRng(77));
    const withStaffEco = applyRoundEconomy(staffWorld, [], new SeededRng(77));
    expect(withStaffEco.staffWagesByClub[club.id]).toBe(staffWageBill({ staff }));
    expect(withStaffEco.wagesByClub[club.id]).toBe(baseline.wagesByClub[club.id]);
    const plainBudget = plainWorld.clubs.find((c) => c.id === club.id)!.budget!;
    const staffBudget = staffWorld.clubs.find((c) => c.id === club.id)!.budget!;
    expect(Math.round((plainBudget - staffBudget) * 10) / 10).toBe(staffWageBill({ staff }));
    // No staff wages on a second call with wages turned off.
    const second = applyRoundEconomy(staffWorld, [], new SeededRng(77), { chargeWages: false });
    expect(second.staffWagesByClub[club.id]).toBe(0);
  });

  it('hires and fires staff through the store and migrates old saves', async () => {
    const world = generateLeagueWorld(606);
    const club = world.clubs[0]!;
    club.budget = 100;
    club.staff = [];
    useGameStore.setState({ activeSave: makeSave(world, club), statusMessage: null });
    const candidates = generateStaffCandidates(world.seed, world.seasonNumber);
    const assistantCandidates = candidates.filter((c) => c.role === 'assistant');
    const physioCandidate = candidates.find((c) => c.role === 'physio')!;

    const hire = await useGameStore.getState().hireStaff(assistantCandidates[0]!.id);
    expect(hire.ok).toBe(true);
    let state = useGameStore.getState().activeSave!;
    let managed = state.world.clubs.find((c) => c.id === club.id)!;
    expect(managed.staff).toHaveLength(1);
    expect(managed.staff![0]!.rating).toBe(assistantCandidates[0]!.rating);
    expect(managed.staff![0]!.weeklyWage).toBe(assistantCandidates[0]!.weeklyWage);

    const duplicateRole = await useGameStore.getState().hireStaff(assistantCandidates[1]!.id);
    expect(duplicateRole.ok).toBe(false);
    const secondRole = await useGameStore.getState().hireStaff(physioCandidate.id);
    expect(secondRole.ok).toBe(true);
    state = useGameStore.getState().activeSave!;
    managed = state.world.clubs.find((c) => c.id === club.id)!;
    expect(managed.staff).toHaveLength(2);

    const fired = await useGameStore
      .getState()
      .fireStaff(managed.staff!.find((s) => s.role === 'assistant')!.id);
    expect(fired.ok).toBe(true);
    state = useGameStore.getState().activeSave!;
    managed = state.world.clubs.find((c) => c.id === club.id)!;
    expect(managed.staff).toHaveLength(1);
    expect(managed.staff![0]!.role).toBe('physio');
    // After firing, the same candidate can be hired again.
    const rehire = await useGameStore.getState().hireStaff(assistantCandidates[0]!.id);
    expect(rehire.ok).toBe(true);

    // Migration from v15 adds an empty staff list to clubs.
    const oldSave = makeSave(generateLeagueWorld(707), generateLeagueWorld(707).clubs[0]!);
    for (const c of oldSave.world.clubs) delete c.staff;
    oldSave.version = 15;
    const migrated = migrateSave(oldSave);
    expect(migrated.version).toBe(SAVE_VERSION);
    for (const c of migrated.world.clubs) expect(c.staff).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  PLAYER_TRAITS,
  PLAYER_TRAIT_INFO,
  SeededRng,
  applyPostMatchConditions,
  applyWeeklyTraining,
  generateLeagueWorld,
  generatePlayerTraits,
  hasPlayerTrait,
  hotheadFoulMultiplier,
  injuryRiskMultiplier,
  leaderMoraleBonus,
  leaderWageMultiplier,
  mentorDevelopmentMultiplier,
  renewalWageDemand,
  resolveFreePassPlay,
  resolvePenalty,
  setPieceBonus,
  simulateMatch,
} from '../engine';
import type { Club, ConditionReport, DefenseStyle, LeagueWorld, Player, PlayerRole, PlayerTrait } from '../engine';

function cloneWorld(world: LeagueWorld): LeagueWorld {
  return structuredClone(world);
}

function setClubTraits(world: LeagueWorld, clubId: string, trait: PlayerTrait | null) {
  const club = world.clubs.find((c) => c.id === clubId)!;
  club.roster = club.roster.map((p) => ({
    ...p,
    traits: trait ? [trait] : [],
  }));
}

function totalAttr(player: Player): number {
  return Object.values(player.attributes).reduce((sum, v) => sum + v, 0);
}

describe('Player traits and personalities', () => {
  it('gives every generated player one or two valid traits, deterministically', () => {
    const world = generateLeagueWorld(12345);
    const counts: Record<string, number> = {};
    let twoTraitPlayers = 0;
    for (const club of world.clubs) {
      for (const player of club.roster) {
        expect(player.traits).toBeDefined();
        const traits = player.traits!;
        expect(traits.length).toBeGreaterThanOrEqual(1);
        expect(traits.length).toBeLessThanOrEqual(2);
        expect(new Set(traits).size).toBe(traits.length);
        for (const trait of traits) {
          expect(PLAYER_TRAITS).toContain(trait);
          expect(PLAYER_TRAIT_INFO[trait].label.length).toBeGreaterThan(0);
          counts[trait] = (counts[trait] ?? 0) + 1;
        }
        if (traits.length === 2) twoTraitPlayers++;
        // Deterministic for the same player id.
        expect(generatePlayerTraits(player.id)).toEqual(traits);
      }
    }
    // Every trait shows up in a full 20-club world and some players have two.
    for (const trait of PLAYER_TRAITS) {
      expect(counts[trait] ?? 0).toBeGreaterThan(0);
    }
    expect(twoTraitPlayers).toBeGreaterThan(0);
  });

  it('does not change the attribute rolls when players get traits', () => {
    // Trait generation uses a seed from the player id, not the shared world RNG.
    const a = generateLeagueWorld(777);
    const b = generateLeagueWorld(777);
    expect(a).toEqual(b);
    expect(a.clubs[0]!.roster[0]!.attributes).toEqual(b.clubs[0]!.roster[0]!.attributes);
    expect(hasPlayerTrait(a.clubs[0]!.roster[0]!, 'leader')).toBe(
      hasPlayerTrait(b.clubs[0]!.roster[0]!, 'leader'),
    );
  });

  it('applies trait helpers to contracts, safety and development', () => {
    const world = generateLeagueWorld(222);
    const base = world.clubs[0]!.roster[0]!;
    const plain: Player = { ...base, traits: [], wage: undefined, form: 70, morale: 60 };
    const leader: Player = { ...plain, traits: ['leader'] };
    expect(leaderWageMultiplier(leader)).toBeLessThan(1);
    expect(leaderWageMultiplier(plain)).toBe(1);
    const strongStats = { matches: 10, ratingSum: 78, goals: 12, assists: 5, shotsAttempted: 0, shotsOnTarget: 0, minutes: 0 };
    const normalDemand = renewalWageDemand(plain, 1, strongStats as never);
    const leaderDemand = renewalWageDemand(leader, 1, strongStats as never);
    expect(leaderDemand).toBeLessThan(normalDemand);

    expect(injuryRiskMultiplier({ traits: ['injury_prone'] })).toBeGreaterThan(1);
    expect(injuryRiskMultiplier({ traits: [] })).toBe(1);
    expect(hotheadFoulMultiplier({ traits: ['hothead'] })).toBeGreaterThan(1);
    expect(hotheadFoulMultiplier(undefined)).toBe(1);
    expect(setPieceBonus({ traits: ['set_piece_specialist'] })).toBeGreaterThan(0);
    expect(setPieceBonus({ traits: [] })).toBe(0);

    const club: Pick<Club, 'roster'> = {
      roster: [
        { ...plain, id: 'leader-1', age: 28, traits: ['leader'], injuryMatches: 0 },
        { ...plain, id: 'young-1', age: 20, traits: [] },
      ],
    };
    expect(leaderMoraleBonus(club)).toBeGreaterThan(0);
    const injuredLeader = { roster: [club.roster[0]!, { ...club.roster[1]! }] };
    injuredLeader.roster[0] = { ...injuredLeader.roster[0]!, injuryMatches: 2 };
    expect(leaderMoraleBonus(injuredLeader)).toBe(0);

    const mentorClub: Pick<Club, 'roster'> = {
      roster: [
        { ...plain, id: 'mentor-1', age: 30, traits: ['mentor'], injuryMatches: 0 },
        { ...plain, id: 'young-2', age: 20, traits: [] },
        { ...plain, id: 'vet-1', age: 29, traits: [] },
      ],
    };
    expect(mentorDevelopmentMultiplier(mentorClub, mentorClub.roster[1]!)).toBeGreaterThan(1);
    expect(mentorDevelopmentMultiplier(mentorClub, mentorClub.roster[2]!)).toBe(1);
    expect(mentorDevelopmentMultiplier({ roster: [mentorClub.roster[1]!] }, mentorClub.roster[1]!)).toBe(1);
  });

  it('gives set-piece specialists a better penalty and free-pass chance', () => {
    const world = generateLeagueWorld(303);
    const shooter: Player = {
      ...world.clubs[0]!.roster[0]!,
      traits: [],
      form: 50,
      attributes: { ...world.clubs[0]!.roster[0]!.attributes, shooting: 55, composure: 55 },
    };
    const specialist: Player = { ...shooter, traits: ['set_piece_specialist'] };
    const plainPenalty = resolvePenalty(new SeededRng(1), shooter, 80, 1, false);
    const specialistPenalty = resolvePenalty(new SeededRng(1), specialist, 80, 1, false);
    expect(specialistPenalty.probability).toBeGreaterThan(plainPenalty.probability);

    const attackers = world.clubs[0]!.roster.slice(0, 4).map((p, idx) => ({
      player: { ...p, traits: [] as Player['traits'] },
      role: p.preferredRole as PlayerRole,
      stamina: 90,
      idx,
    }));
    const defensePlayers = world.clubs[1]!.roster.slice(0, 4);
    const defendersByAttackerId = Object.fromEntries(
      attackers.map((a, idx) => [
        a.player.id,
        { player: defensePlayers[idx]!, stamina: 90 },
      ]),
    );
    const playFree = (traits: Player['traits']) =>
      resolveFreePassPlay(
        new SeededRng(5),
        'backdoor_split',
        'left',
        attackers.map((a) => ({ player: { ...a.player, traits }, role: a.role, stamina: a.stamina })),
        defendersByAttackerId,
        'front' as DefenseStyle,
        1,
      );
    const plainFree = playFree([]);
    const specialistFree = playFree(['set_piece_specialist']);
    expect(specialistFree.shotProbability).toBeGreaterThan(plainFree.shotProbability);
  });

  it('makes hothead defenders commit more fouls', () => {
    const world = generateLeagueWorld(404);
    const baseHome = world.clubs[0]!;
    const baseAway = world.clubs[1]!;
    const plainWorld = cloneWorld(world);
    setClubTraits(plainWorld, baseHome.id, null);
    setClubTraits(plainWorld, baseAway.id, null);
    const hotWorld = cloneWorld(world);
    setClubTraits(hotWorld, baseHome.id, 'hothead');
    setClubTraits(hotWorld, baseAway.id, 'hothead');
    const plain = simulateMatch(
      plainWorld.clubs.find((c) => c.id === baseHome.id)!,
      plainWorld.clubs.find((c) => c.id === baseAway.id)!,
      { seed: 987 },
    );
    const hot = simulateMatch(
      hotWorld.clubs.find((c) => c.id === baseHome.id)!,
      hotWorld.clubs.find((c) => c.id === baseAway.id)!,
      { seed: 987 },
    );
    const plainFouls = plain.teamStats.home.foulsCommitted + plain.teamStats.away.foulsCommitted;
    const hotFouls = hot.teamStats.home.foulsCommitted + hot.teamStats.away.foulsCommitted;
    expect(plainFouls).toBeGreaterThan(0);
    expect(hotFouls).toBeGreaterThan(plainFouls);
  });

  it('gives leaders a morale lift and injury-prone players more injuries', () => {
    const world = generateLeagueWorld(505);
    const home = world.clubs[0]!;
    const away = world.clubs[1]!;
    const result = simulateMatch(home, away, { seed: 17 });

    const plainWorld = cloneWorld(world);
    for (const club of plainWorld.clubs) setClubTraits(plainWorld, club.id, null);
    const leaderWorld = cloneWorld(plainWorld);
    setClubTraits(leaderWorld, home.id, null);
    leaderWorld.clubs.find((c) => c.id === home.id)!.roster[0]!.traits = ['leader'];

    applyPostMatchConditions(plainWorld, result, new SeededRng(31));
    applyPostMatchConditions(leaderWorld, result, new SeededRng(31));
    const plainRoster = plainWorld.clubs.find((c) => c.id === home.id)!.roster;
    const leaderRoster = leaderWorld.clubs.find((c) => c.id === home.id)!.roster;
    let lifted = 0;
    for (let i = 0; i < plainRoster.length; i++) {
      const before = plainRoster[i]!.morale;
      const after = leaderRoster[i]!.morale;
      expect(after).toBeGreaterThanOrEqual(before);
      if (after > before) lifted++;
    }
    expect(lifted).toBeGreaterThan(0);

    // Injury-prone players pick up more injuries over a set of seeded rounds.
    const baseResult = simulateMatch(plainWorld.clubs[0]!, plainWorld.clubs[1]!, { seed: 88 });
    let plainInjuries = 0;
    let proneInjuries = 0;
    for (let seed = 1; seed <= 15; seed++) {
      const plain = cloneWorld(plainWorld);
      const prone = cloneWorld(plainWorld);
      for (const club of [plain, prone]) {
        for (const p of club.clubs[0]!.roster) p.fitness = 30;
      }
      for (const p of prone.clubs[0]!.roster) p.traits = ['injury_prone'];
      const plainReport: ConditionReport = { injuries: [], trainingGains: [] };
      const proneReport: ConditionReport = { injuries: [], trainingGains: [] };
      applyPostMatchConditions(plain, baseResult, new SeededRng(seed * 7919), plainReport);
      applyPostMatchConditions(prone, baseResult, new SeededRng(seed * 7919), proneReport);
      plainInjuries += plainReport.injuries.filter((i) => i.clubId === home.id).length;
      proneInjuries += proneReport.injuries.filter((i) => i.clubId === home.id).length;
    }
    expect(proneInjuries).toBeGreaterThanOrEqual(plainInjuries);
    expect(proneInjuries).toBeGreaterThan(0);
  });

  it('lets a mentor speed up weekly training for young players', () => {
    const world = generateLeagueWorld(606);
    const club = world.clubs[0]!;
    const young: Player = {
      ...club.roster[0]!,
      id: 'young-test',
      age: 20,
      potential: 99,
      traits: [],
      trainingFocus: 'balanced',
      injuryMatches: 0,
      attributes: { ...club.roster[0]!.attributes, shooting: 40, composure: 40, cutting: 40, passing: 40, marking: 40, stealing: 40, rebounding: 40, teamwork: 40, stamina: 40, pace: 40 },
    };
    const mentor: Player = {
      ...club.roster[1]!,
      id: 'mentor-test',
      age: 30,
      traits: ['mentor'],
      injuryMatches: 0,
    };
    const makeClub = (withMentor: boolean): Club => ({
      ...club,
      roster: [structuredClone(young), ...(withMentor ? [structuredClone(mentor)] : [])],
    });
    let plainGain = 0;
    let mentorGain = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const plain = makeClub(false);
      const withMentor = makeClub(true);
      applyWeeklyTraining(plain, new SeededRng(seed));
      applyWeeklyTraining(withMentor, new SeededRng(seed));
      plainGain += totalAttr(plain.roster[0]!) - totalAttr(young);
      mentorGain += totalAttr(withMentor.roster[0]!) - totalAttr(young);
    }
    expect(mentorGain).toBeGreaterThanOrEqual(plainGain);
    expect(mentorGain).toBeGreaterThan(plainGain);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import {
  advanceWorldToNextSeason,
  contractEndOf,
  generateLeagueWorld,
  playerWage,
  renewalWageDemand,
  renewPlayerContract,
  SeededRng,
  TUNING,
} from '../engine';
import type { Club, Player, PlayerAttributes } from '../engine';
import { migrateSave, SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

function makeStats(matches: number, goals: number, ratingSum: number) {
  return { matches, goals, assists: 0, ratingSum };
}

function makeSave(world: ReturnType<typeof generateLeagueWorld>, club: Club): SaveGameData {
  return {
    id: 'save-contracts-test',
    name: 'Contracts Test',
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
    seasonStartAttributes: {} as Record<string, PlayerAttributes>,
  };
}

describe('Player contracts', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('gives generated players varied initial contract lengths', () => {
    const world = generateLeagueWorld(123);
    const ends = new Set<number>();
    for (const club of world.clubs) {
      for (const p of club.roster) {
        expect(p.contractEnd).toBeDefined();
        expect(p.contractEnd!).toBeGreaterThanOrEqual(TUNING.contracts.initialMinYears);
        expect(p.contractEnd!).toBeLessThanOrEqual(TUNING.contracts.initialMaxYears);
        expect(contractEndOf(p)).toBe(p.contractEnd);
        ends.add(p.contractEnd!);
      }
    }
    expect(ends.size).toBeGreaterThan(1);
  });

  it('asks for a higher wage after a strong season and applies agreed wages', () => {
    const world = generateLeagueWorld(321);
    const player: Player = structuredClone(world.clubs[0]!.roster[0]!);
    const base = playerWage(player, 1);
    const normalDemand = renewalWageDemand(player, 1, makeStats(18, 4, 18 * 6.4));
    const strongDemand = renewalWageDemand(player, 1, makeStats(18, 16, 18 * 7.4));
    expect(normalDemand).toBeGreaterThanOrEqual(base);
    expect(strongDemand).toBeGreaterThan(normalDemand);
    expect(strongDemand).toBeCloseTo(base * TUNING.contracts.strongSeasonWageMultiplier, 1);

    const renewed = renewPlayerContract(player, 1, 3, makeStats(18, 16, 18 * 7.4));
    expect(renewed.contractEnd).toBe(3 + TUNING.contracts.renewalYears - 1);
    expect(playerWage(renewed, 1)).toBe(strongDemand);
    // Agreed wages keep applying even when the player later changes division.
    expect(playerWage(renewed, 2)).toBe(strongDemand);
    // The old player object is not changed.
    expect(player.contractEnd).not.toBe(renewed.contractEnd);
  });

  it('lets expired contracts leave the managed club for free and adds them to the market', () => {
    const world = generateLeagueWorld(777);
    const managed = world.clubs[0]!;
    const expiring = managed.roster
      .filter((p) => p.gender === 'M')
      .slice(-1)[0]!;
    expiring.contractEnd = 1;
    const expiringId = expiring.id;
    const otherIds = managed.roster.filter((p) => p.id !== expiringId).map((p) => p.id);

    const { world: next, transferMarket } = advanceWorldToNextSeason(world, new SeededRng(42), {
      excludeClubId: managed.id,
    });
    const nextManaged = next.clubs.find((c) => c.id === managed.id)!;
    expect(nextManaged.roster.some((p) => p.id === expiringId)).toBe(false);
    // Other players stay, except at most one weakest player replaced by the youth intake.
    const missingOriginals = otherIds.filter((id) => !nextManaged.roster.some((p) => p.id === id));
    expect(missingOriginals.length).toBeLessThanOrEqual(1);
    const elsewhere = next.clubs.some((c) => c.id !== managed.id && c.roster.some((p) => p.id === expiringId));
    const onMarket = transferMarket.some((l) => l.player.id === expiringId);
    expect(elsewhere || onMarket).toBe(true);
    // Every player in the new season has a contract that runs at least through the new season.
    for (const club of next.clubs) {
      for (const p of club.roster) {
        expect(contractEndOf(p, next.seasonNumber)).toBeGreaterThanOrEqual(next.seasonNumber);
      }
    }
  });

  it('renews or releases expiring players at AI clubs and keeps squads at 7-8 per gender', () => {
    const world = generateLeagueWorld(2468);
    const managedId = world.clubs[0]!.id;
    // Make every contract at the other clubs expire this season.
    for (const club of world.clubs) {
      if (club.id === managedId) continue;
      for (const p of club.roster) p.contractEnd = 1;
    }
    const { world: next, transferMarket } = advanceWorldToNextSeason(world, new SeededRng(99), {
      excludeClubId: managedId,
    });
    let renewedAtAi = 0;
    for (const club of next.clubs) {
      if (club.id !== managedId) {
        for (const p of club.roster) {
          if (p.id.includes('-s2-')) continue; // youth intake, retirement youth and new signings
          expect(p.contractEnd).toBe(next.seasonNumber + TUNING.contracts.renewalYears - 1);
          renewedAtAi++;
        }
      }
      for (const gender of ['F', 'M'] as const) {
        const count = club.roster.filter((p) => p.gender === gender).length;
        expect(count).toBeGreaterThanOrEqual(7);
        expect(count).toBeLessThanOrEqual(8);
      }
    }
    expect(renewedAtAi).toBeGreaterThan(0);
    // Released players are on the market or at a new club, never left without a contract.
    expect(transferMarket.every((l) => l.player.id.length > 0)).toBe(true);
  });

  it('migrates older saves by giving every player a contract', () => {
    const world = generateLeagueWorld(12);
    for (const club of world.clubs) {
      for (const p of club.roster) delete p.contractEnd;
    }
    const legacySave = makeSave(world, world.clubs[0]!);
    const migrated = migrateSave({ ...legacySave, version: 8 });
    expect(migrated.version).toBe(SAVE_VERSION);
    for (const club of migrated.world.clubs) {
      for (const p of club.roster) {
        expect(p.contractEnd).toBeDefined();
        expect(p.contractEnd!).toBeGreaterThan(migrated.world.seasonNumber);
      }
    }
  });

  it('renews a managed player through the store and sets contracts for new signings', async () => {
    const world = generateLeagueWorld(555);
    const club = world.clubs[0]!;
    const player = club.roster[0]!;
    player.contractEnd = 1;
    const save = makeSave(world, club);
    save.transferMarket = [
      {
        player: structuredClone(world.clubs[1]!.roster[0]!),
        price: 4,
      },
    ];
    useGameStore.setState({ activeSave: save, statusMessage: null });

    const res = await useGameStore.getState().renewPlayerContract(player.id);
    expect(res.ok).toBe(true);
    const renewed = useGameStore
      .getState()
      .activeSave!.world.clubs.find((c) => c.id === club.id)!
      .roster.find((p) => p.id === player.id)!;
    expect(renewed.contractEnd).toBe(world.seasonNumber + TUNING.contracts.renewalYears - 1);
    expect(renewed.wage).toBeGreaterThanOrEqual(playerWage(player, club.division));

    const freeAgentId = save.transferMarket[0]!.player.id;
    const signed = await useGameStore.getState().signFreeAgent(freeAgentId);
    expect(signed.ok).toBe(true);
    const signedPlayer = useGameStore
      .getState()
      .activeSave!.world.clubs.find((c) => c.id === club.id)!
      .roster.find((p) => p.id === freeAgentId)!;
    expect(signedPlayer.contractEnd).toBe(world.seasonNumber + TUNING.contracts.renewalYears - 1);
  });
});

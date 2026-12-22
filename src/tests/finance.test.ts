import { beforeEach, describe, expect, it } from 'vitest';
import {
  TICKET_PRICE_OPTIONS,
  TUNING,
  applyRoundEconomy,
  evaluateSponsorDeals,
  facilityUpkeep,
  generateLeagueWorld,
  generateSponsorOffers,
  SeededRng,
  simulateMatch,
  ticketDemandFactor,
  ticketPriceMultiplier,
  ticketPriceOption,
} from '../engine';
import type { Club, LeagueWorld, PlayerAttributes } from '../engine';
import { migrateSave, SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

function makeSave(world: LeagueWorld, club: Club): SaveGameData {
  return {
    id: 'save-finance-test',
    name: 'Finance Test',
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

function withTicket(world: LeagueWorld, clubId: string, id: 'low' | 'standard' | 'high'): LeagueWorld {
  return {
    ...world,
    clubs: world.clubs.map((c) => (c.id === clubId ? { ...c, ticketPriceId: id } : c)),
  };
}

describe('Sponsor deals, ticket pricing and budget report', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('has ticket options with clear demand response and per-fan price', () => {
    expect(TICKET_PRICE_OPTIONS.map((o) => o.id)).toEqual(['low', 'standard', 'high']);
    const low = ticketPriceOption('low');
    const standard = ticketPriceOption('standard');
    const high = ticketPriceOption('high');
    expect(low.demandFactor).toBeGreaterThan(standard.demandFactor);
    expect(high.demandFactor).toBeLessThan(standard.demandFactor);
    expect(high.priceMultiplier).toBeGreaterThan(low.priceMultiplier);
    expect(ticketDemandFactor({ ticketPriceId: 'high' })).toBe(high.demandFactor);
    expect(ticketPriceMultiplier({ ticketPriceId: 'low' })).toBe(low.priceMultiplier);
  });

  it('changes attendance and gate income with the ticket price', () => {
    const base = generateLeagueWorld(1234);
    const home = base.clubs[0]!;
    const away = base.clubs[1]!;
    const result = simulateMatch(home, away, { seed: 99 });
    const play = (id: 'low' | 'standard' | 'high') => {
      const world = withTicket(base, home.id, id);
      const homeClub = world.clubs.find((c) => c.id === home.id)!;
      const awayClub = world.clubs.find((c) => c.id === away.id)!;
      const res = simulateMatch(homeClub, awayClub, { seed: 99 });
      return {
        economy: applyRoundEconomy(world, [res], new SeededRng(4242)),
        budgetBefore: homeClub.budget ?? 0,
      };
    };
    expect(result.homeGoals + result.awayGoals).toBeGreaterThanOrEqual(0);
    const low = play('low');
    const standard = play('standard');
    const high = play('high');
    expect(low.economy.attendanceByClub[home.id]!).toBeGreaterThan(standard.economy.attendanceByClub[home.id]!);
    expect(high.economy.attendanceByClub[home.id]!).toBeLessThan(standard.economy.attendanceByClub[home.id]!);
    // Higher prices earn more per fan, but fewer fans attend.
    const gatePerFan = (e: ReturnType<typeof applyRoundEconomy>) =>
      (e.gateByClub[home.id] ?? 0) / (e.attendanceByClub[home.id] || 1);
    expect(gatePerFan(high.economy)).toBeGreaterThan(gatePerFan(low.economy));
    expect(low.economy.gateByClub[home.id]!).not.toBe(high.economy.gateByClub[home.id]!);
  });

  it('generates deterministic sponsor offers with two choices per slot and valid targets', () => {
    const world = generateLeagueWorld(321);
    const club = world.clubs[0]!;
    const offers = generateSponsorOffers(club, world.seed, 1);
    expect(offers).toHaveLength(6);
    expect(new Set(offers.map((o) => o.id)).size).toBe(6);
    for (const slot of ['main', 'shirt', 'naming'] as const) {
      const slotOffers = offers.filter((o) => o.slot === slot);
      expect(slotOffers).toHaveLength(2);
      for (const offer of slotOffers) {
        expect(offer.basePerRound).toBeGreaterThan(0);
        expect(offer.bonus).toBeGreaterThan(0);
        expect(offer.penalty).toBeGreaterThan(0);
        expect(['league_position', 'cup_round']).toContain(offer.target.kind);
        expect(offer.target.value).toBeGreaterThanOrEqual(1);
        expect(offer.target.label.length).toBeGreaterThan(0);
      }
    }
    expect(generateSponsorOffers(club, world.seed, 1)).toEqual(offers);
    // The two offers in a slot have different targets or money.
    const [first, second] = offers.filter((o) => o.slot === 'main');
    expect(first!.basePerRound).not.toBe(second!.basePerRound);
  });

  it('pays sponsor deal base income each round and evaluates targets at season end', () => {
    const base = generateLeagueWorld(444);
    const club = base.clubs[0]!;
    const other = base.clubs[1]!;
    const offers = generateSponsorOffers(club, base.seed, 1);
    const mainOffer = offers.find((o) => o.slot === 'main')!;
    const deal = {
      seasonNumber: 1,
      slot: mainOffer.slot,
      sponsorName: mainOffer.sponsorName,
      basePerRound: mainOffer.basePerRound,
      target: mainOffer.target,
      bonus: mainOffer.bonus,
      penalty: mainOffer.penalty,
    };
    const worldWithDeal: LeagueWorld = {
      ...base,
      clubs: base.clubs.map((c) => (c.id === club.id ? { ...c, sponsorDeals: [deal] } : c)),
    };
    const homeClub = worldWithDeal.clubs.find((c) => c.id === club.id)!;
    const awayClub = worldWithDeal.clubs.find((c) => c.id === other.id)!;
    const res = simulateMatch(homeClub, awayClub, { seed: 12, allowDraw: true });
    const withDeal = applyRoundEconomy(worldWithDeal, [res], new SeededRng(77));
    const withoutDeal = applyRoundEconomy(
      { ...base, clubs: base.clubs.map((c) => (c.id === club.id ? { ...c, sponsorDeals: [] } : c)) },
      [simulateMatch(base.clubs[0]!, base.clubs[1]!, { seed: 12, allowDraw: true })],
      new SeededRng(77),
    );
    expect(withDeal.sponsorByClub[club.id]!).toBeCloseTo(
      (withoutDeal.sponsorByClub[club.id] ?? 0) + deal.basePerRound,
      1,
    );

    // League position target met or missed changes the money by bonus/penalty.
    const target = deal.target.kind === 'league_position' ? deal.target : { ...deal.target };
    const metEval = evaluateSponsorDeals(
      { sponsorDeals: [deal] },
      {
        seasonNumber: 1,
        leaguePosition: target.kind === 'league_position' ? target.value : 1,
        cupReachedRound: target.kind === 'cup_round' ? target.value : 0,
      },
    );
    expect(metEval.results[0]!.met).toBe(true);
    expect(metEval.totalChange).toBe(deal.bonus);
    const missEval = evaluateSponsorDeals(
      { sponsorDeals: [deal] },
      {
        seasonNumber: 1,
        leaguePosition: target.kind === 'league_position' ? target.value + 1 : 10,
        cupReachedRound: target.kind === 'cup_round' ? target.value - 1 : 0,
      },
    );
    expect(missEval.results[0]!.met).toBe(false);
    expect(missEval.totalChange).toBe(-deal.penalty);
    // Old season deals do not pay out in a new season.
    const oldEval = evaluateSponsorDeals(
      { sponsorDeals: [deal] },
      { seasonNumber: 2, leaguePosition: 1, cupReachedRound: 5 },
    );
    expect(oldEval.results).toHaveLength(0);
    expect(oldEval.totalChange).toBe(0);
  });

  it('charges facility upkeep above level 1 and reports it in the weekly economy', () => {
    const world = generateLeagueWorld(555);
    const club = world.clubs[0]!;
    expect(facilityUpkeep({ facilityLevel: 1 })).toBe(0);
    expect(facilityUpkeep({ facilityLevel: 3 })).toBeGreaterThan(0);
    const upgraded: LeagueWorld = {
      ...world,
      clubs: world.clubs.map((c) => (c.id === club.id ? { ...c, facilityLevel: 3 } : c)),
    };
    const res = simulateMatch(upgraded.clubs[0]!, upgraded.clubs[1]!, { seed: 3 });
    const economy = applyRoundEconomy(upgraded, [res], new SeededRng(123));
    expect(economy.upkeepByClub[club.id]).toBe(facilityUpkeep({ facilityLevel: 3 }));
    expect(economy.matchIncomeByClub[club.id]).toBeGreaterThanOrEqual(0);
    // Upkeep is charged once per round, not on a second set of matches in the same round.
    const second = applyRoundEconomy(upgraded, [res], new SeededRng(123), { chargeWages: false });
    expect(second.upkeepByClub[club.id]).toBe(0);
  });

  it('signs sponsor deals and changes ticket price through the store', async () => {
    const world = generateLeagueWorld(808);
    const club = world.clubs[0]!;
    useGameStore.setState({ activeSave: makeSave(world, club), statusMessage: null });
    const offers = generateSponsorOffers(club, world.seed, 1);
    const main = offers.filter((o) => o.slot === 'main');

    const first = await useGameStore.getState().chooseSponsorDeal(main[0]!.id);
    expect(first.ok).toBe(true);
    let after = useGameStore.getState().activeSave!;
    let afterClub = after.world.clubs.find((c) => c.id === club.id)!;
    expect(afterClub.sponsorDeals).toHaveLength(1);
    expect(afterClub.sponsorDeals![0]!.sponsorName).toBe(main[0]!.sponsorName);

    // Switching the offer in the same slot replaces the old deal.
    const second = await useGameStore.getState().chooseSponsorDeal(main[1]!.id);
    expect(second.ok).toBe(true);
    after = useGameStore.getState().activeSave!;
    afterClub = after.world.clubs.find((c) => c.id === club.id)!;
    expect(afterClub.sponsorDeals).toHaveLength(1);
    expect(afterClub.sponsorDeals![0]!.sponsorName).toBe(main[1]!.sponsorName);

    // A second slot adds a second deal.
    const shirt = offers.find((o) => o.slot === 'shirt')!;
    const third = await useGameStore.getState().chooseSponsorDeal(shirt.id);
    expect(third.ok).toBe(true);
    after = useGameStore.getState().activeSave!;
    afterClub = after.world.clubs.find((c) => c.id === club.id)!;
    expect(afterClub.sponsorDeals).toHaveLength(2);

    const price = await useGameStore.getState().setTicketPrice('high');
    expect(price.ok).toBe(true);
    after = useGameStore.getState().activeSave!;
    afterClub = after.world.clubs.find((c) => c.id === club.id)!;
    expect(afterClub.ticketPriceId).toBe('high');
    expect(ticketPriceOption(afterClub.ticketPriceId).priceMultiplier).toBe(
      TICKET_PRICE_OPTIONS.find((o) => o.id === 'high')!.priceMultiplier,
    );
  });

  it('migrates old saves with default ticket price and sponsor deals', () => {
    const world = generateLeagueWorld(909);
    const club = world.clubs[0]!;
    const save = makeSave(world, club);
    for (const c of save.world.clubs) {
      delete c.ticketPriceId;
      delete c.sponsorDeals;
    }
    save.version = 12;
    const migrated = migrateSave(save);
    expect(migrated.version).toBe(SAVE_VERSION);
    for (const c of migrated.world.clubs) {
      expect(c.ticketPriceId).toBe('standard');
      expect(c.sponsorDeals).toEqual([]);
    }
    expect(TUNING.finance.facilityUpkeepPerLevel).toBeGreaterThan(0);
  });
});

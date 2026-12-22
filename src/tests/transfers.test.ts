import { beforeEach, describe, expect, it } from 'vitest';
import {
  SeededRng,
  TUNING,
  createLoanDeal,
  evaluateIncomingLoan,
  evaluateTransferOffer,
  executeTransfer,
  generateLeagueWorld,
  getTransferWindow,
  loanWage,
  resolveLoanReturns,
  roundMoney,
  runAiTransferWindow,
  splitSellOnProceeds,
  tickLoanMinutes,
  transferAskPrice,
} from '../engine';
import type { Club, LeagueWorld, Player, PlayerAttributes } from '../engine';
import { migrateSave, SAVE_VERSION } from '../state/persistence';
import type { SaveGameData } from '../state/persistence';
import { useGameStore } from '../state/gameStore';

function makeSave(world: LeagueWorld, club: Club, currentRound = 1): SaveGameData {
  return {
    id: 'save-transfer-test',
    name: 'Transfer Test',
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
    transferNegotiations: [],
    loanDeals: [],
  };
}

function findSellablePlayer(club: Club): Player {
  const player = club.roster.find(
    (p) => club.roster.filter((x) => x.gender === p.gender).length > 5,
  );
  if (!player) throw new Error('No sellable player in club');
  return player;
}

function setAllBudgets(world: LeagueWorld, budget: number): LeagueWorld {
  const copy = structuredClone(world);
  for (const c of copy.clubs) c.budget = budget;
  return copy;
}

describe('Transfer windows, negotiations, loans and sell-on clauses', () => {
  beforeEach(() => {
    useGameStore.setState({ activeSave: null, statusMessage: null, liveFixtureId: null });
  });

  it('opens a pre-season and a mid-season transfer window', () => {
    const world = generateLeagueWorld(111);
    const total = 18;
    const midStart = Math.ceil(total / 2);
    expect(getTransferWindow(world, 1)).toMatchObject({ id: 'preseason', open: true });
    expect(getTransferWindow(world, 2).open).toBe(true);
    expect(getTransferWindow(world, 3)).toMatchObject({ id: 'closed', open: false });
    expect(getTransferWindow(world, midStart)).toMatchObject({ id: 'midseason', open: true });
    expect(getTransferWindow(world, midStart + 1).open).toBe(true);
    expect(getTransferWindow(world, midStart + 2).open).toBe(false);
  });

  it('lets an AI club accept, counter or decline a transfer offer', () => {
    const world = generateLeagueWorld(222);
    const seller = world.clubs[1]!;
    const player = findSellablePlayer(seller);
    const ask = transferAskPrice(player);
    expect(evaluateTransferOffer(player, seller, ask).status).toBe('accepted');
    const counter = evaluateTransferOffer(player, seller, roundMoney(ask * 0.8));
    expect(counter.status).toBe('countered');
    expect(counter.counterFee).toBe(ask);
    expect(evaluateTransferOffer(player, seller, roundMoney(ask * 0.5)).status).toBe('declined');
    expect(evaluateTransferOffer(player, seller, 0).status).toBe('declined');

    // A club with exactly 5 players of that gender declines any offer.
    const small = structuredClone(seller);
    const sameGender = small.roster.filter((p) => p.gender === player.gender);
    const otherGender = small.roster.filter((p) => p.gender !== player.gender);
    small.roster = [...sameGender.slice(0, 5), ...otherGender];
    expect(evaluateTransferOffer(player, small, ask * 10).status).toBe('declined');
  });

  it('executes a transfer and pays sell-on clauses on a later sale', () => {
    const world = setAllBudgets(generateLeagueWorld(333), 300);
    const buyer = world.clubs[0]!;
    const seller = world.clubs[1]!;
    const player = findSellablePlayer(seller);
    const fee = transferAskPrice(player);
    const buyerBudget = buyer.budget!;
    const sellerBudget = seller.budget!;
    const result = executeTransfer(world, buyer.id, seller.id, player.id, fee, 1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const nextBuyer = result.world.clubs.find((c) => c.id === buyer.id)!;
    const nextSeller = result.world.clubs.find((c) => c.id === seller.id)!;
    expect(nextBuyer.roster.some((p) => p.id === player.id)).toBe(true);
    expect(nextSeller.roster.some((p) => p.id === player.id)).toBe(false);
    expect(nextBuyer.budget).toBe(roundMoney(buyerBudget - fee));
    expect(nextSeller.budget).toBe(roundMoney(sellerBudget + fee));
    const moved = nextBuyer.roster.find((p) => p.id === player.id)!;
    expect(moved.sellOnClauses).toEqual([
      { clubId: seller.id, percent: TUNING.transfers.sellOnPercent },
    ]);
    expect(splitSellOnProceeds(moved, 100)).toEqual({
      net: 90,
      payouts: [{ clubId: seller.id, amount: 10 }],
    });

    // A later sale from buyer to a third club pays 10% to the old club (seller).
    const third = result.world.clubs[2]!;
    const fee2 = transferAskPrice(moved);
    const beforeSecond = result.world.clubs.find((c) => c.id === seller.id)!.budget!;
    const buyerBeforeSecond = result.world.clubs.find((c) => c.id === buyer.id)!.budget!;
    const second = executeTransfer(result.world, third.id, buyer.id, moved.id, fee2, 1);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const oldSellerAfter = second.world.clubs.find((c) => c.id === seller.id)!.budget!;
    const middleSellerAfter = second.world.clubs.find((c) => c.id === buyer.id)!.budget!;
    expect(oldSellerAfter).toBe(roundMoney(beforeSecond + roundMoney(fee2 * 0.1)));
    expect(middleSellerAfter).toBe(roundMoney(buyerBeforeSecond + fee2 - roundMoney(fee2 * 0.1)));
  });

  it('lets AI clubs buy and sell among themselves in a window', () => {
    const world = setAllBudgets(generateLeagueWorld(444), 300);
    const managedId = world.clubs[0]!.id;
    const result = runAiTransferWindow(world, new SeededRng(99), managedId);
    expect(result.transfers.length).toBeGreaterThan(0);
    expect(result.transfers.length).toBeLessThanOrEqual(TUNING.transfers.aiTransfersPerWindow);
    for (const record of result.transfers) {
      expect(record.fromClubId).not.toBe(managedId);
      expect(record.toClubId).not.toBe(managedId);
      expect(record.fee).toBeGreaterThan(0);
      const buyer = result.world.clubs.find((c) => c.id === record.toClubId)!;
      const seller = result.world.clubs.find((c) => c.id === record.fromClubId)!;
      expect(buyer.roster.some((p) => p.id === record.playerId)).toBe(true);
      expect(seller.roster.some((p) => p.id === record.playerId)).toBe(false);
    }
    // Deterministic for the same seed.
    expect(runAiTransferWindow(world, new SeededRng(99), managedId)).toEqual(result);
  });

  it('handles loan offers, minutes promises and loan returns', () => {
    const world = generateLeagueWorld(555);
    const owner = world.clubs[1]!;
    const player = findSellablePlayer(owner);
    expect(evaluateIncomingLoan(player, owner, 25, 240).accepted).toBe(false);
    expect(evaluateIncomingLoan(player, owner, 50, 99999).accepted).toBe(false);
    expect(evaluateIncomingLoan(player, owner, 50, 240).accepted).toBe(true);
    expect(loanWage(10, 50)).toBe(5);

    const loan = createLoanDeal({
      id: 'loan-1',
      player,
      ownerClubId: owner.id,
      borrowerClubId: world.clubs[0]!.id,
      seasonNumber: 1,
      wageSharePct: 50,
      minMinutes: 240,
      originalWage: 12,
    });
    const ticked = tickLoanMinutes(
      [loan],
      world.clubs[0]!.id,
      [
        {
          homeClubId: world.clubs[0]!.id,
          awayClubId: world.clubs[2]!.id,
          homeGoals: 1,
          awayGoals: 0,
          playerStats: { [player.id]: { secondsPlayed: 600 } },
        } as never,
      ],
    );
    expect(ticked[0]!.minutesPlayed).toBe(10);
    // Tick again to hit the promised minutes, then a return without penalty.
    const loanedWorld = structuredClone(world);
    const borrower = loanedWorld.clubs.find((c) => c.id === world.clubs[0]!.id)!;
    const ownerClub = loanedWorld.clubs.find((c) => c.id === owner.id)!;
    borrower.roster.push(structuredClone(player));
    ownerClub.roster = ownerClub.roster.filter((p) => p.id !== player.id);
    const met = { ...ticked[0]!, minutesPlayed: 240 };
    const returned = resolveLoanReturns(loanedWorld, [met], 1, borrower.id);
    expect(returned.penalties).toHaveLength(0);
    expect(returned.returned).toEqual([`${player.firstName} ${player.lastName}`]);
    expect(returned.world.clubs.find((c) => c.id === owner.id)!.roster.some((p) => p.id === player.id)).toBe(true);
    // Missed promise charges the borrower.
    const missed = resolveLoanReturns(loanedWorld, [loan], 1, borrower.id);
    expect(missed.penalties).toHaveLength(1);
    expect(missed.penalties[0]!.amount).toBe(TUNING.transfers.loanBreachPenalty);
  });

  it('negotiates with the store, blocks closed windows and handles loans and sell-on', async () => {
    const world = setAllBudgets(generateLeagueWorld(666), 300);
    const managed = world.clubs[0]!;
    const seller = world.clubs[1]!;
    const target = findSellablePlayer(seller);
    const ask = transferAskPrice(target);
    useGameStore.setState({ activeSave: makeSave(world, managed, 1), statusMessage: null });

    const low = await useGameStore.getState().makeTransferOffer(target.id, roundMoney(ask * 0.4));
    expect(low.ok).toBe(false);
    expect(useGameStore.getState().activeSave!.world.clubs[0]!.budget).toBe(300);

    const mid = await useGameStore.getState().makeTransferOffer(target.id, roundMoney(ask * 0.8));
    expect(mid.ok).toBe(true);
    let state = useGameStore.getState().activeSave!;
    expect(state.transferNegotiations).toHaveLength(1);
    expect(state.transferNegotiations![0]!.status).toBe('countered');
    expect(state.transferNegotiations![0]!.counterFee).toBe(ask);

    const accepted = await useGameStore.getState().acceptTransferCounter(target.id);
    expect(accepted.ok).toBe(true);
    state = useGameStore.getState().activeSave!;
    expect(state.world.clubs[0]!.roster.some((p) => p.id === target.id)).toBe(true);
    expect(state.world.clubs[0]!.budget).toBe(roundMoney(300 - ask));
    expect(state.transferNegotiations![0]!.status).toBe('accepted');

    // Closed window blocks new negotiations, but the free-agent list still works.
    useGameStore.setState({ activeSave: { ...state, currentRound: 5 } });
    const other = findSellablePlayer(
      useGameStore.getState().activeSave!.world.clubs[2]!,
    );
    const closed = await useGameStore
      .getState()
      .makeTransferOffer(other.id, transferAskPrice(other));
    expect(closed.ok).toBe(false);
    expect(closed.message).toContain('window');

    // Mid-season window opens again.
    const midWorld = structuredClone(state.world);
    for (const c of midWorld.clubs) c.budget = 500;
    const total = 18;
    useGameStore.setState({
      activeSave: { ...state, currentRound: Math.ceil(total / 2), world: midWorld },
    });
    const reopened = await useGameStore
      .getState()
      .makeTransferOffer(other.id, transferAskPrice(other));
    expect(reopened.ok).toBe(true);

    // Loan in a player and check the deal fields.
    const loanWorld = setAllBudgets(generateLeagueWorld(777), 300);
    const loanManaged = loanWorld.clubs[0]!;
    useGameStore.setState({ activeSave: makeSave(loanWorld, loanManaged, 1), statusMessage: null });
    const loanTarget = findSellablePlayer(loanWorld.clubs[1]!);
    const loanIn = await useGameStore.getState().loanInPlayer(loanTarget.id, 50, 240);
    expect(loanIn.ok).toBe(true);
    const afterLoan = useGameStore.getState().activeSave!;
    expect(afterLoan.loanDeals).toHaveLength(1);
    expect(afterLoan.loanDeals![0]).toMatchObject({
      playerId: loanTarget.id,
      ownerClubId: loanWorld.clubs[1]!.id,
      borrowerClubId: loanManaged.id,
      wageSharePct: 50,
      minMinutes: 240,
    });
    expect(afterLoan.world.clubs[0]!.roster.some((p) => p.id === loanTarget.id)).toBe(true);
    expect(afterLoan.world.clubs[1]!.roster.some((p) => p.id === loanTarget.id)).toBe(false);

    // Loan out a managed player.
    const outWorld = setAllBudgets(generateLeagueWorld(888), 300);
    const outManaged = outWorld.clubs[0]!;
    useGameStore.setState({ activeSave: makeSave(outWorld, outManaged, 1), statusMessage: null });
    const outTarget = findSellablePlayer(outManaged);
    const loanOut = await useGameStore.getState().loanOutPlayer(outTarget.id, 75, 120);
    expect(loanOut.ok).toBe(true);
    const afterOut = useGameStore.getState().activeSave!;
    expect(afterOut.loanDeals).toHaveLength(1);
    expect(afterOut.world.clubs[0]!.roster.some((p) => p.id === outTarget.id)).toBe(false);
    const borrowerId = afterOut.loanDeals![0]!.borrowerClubId;
    expect(
      afterOut.world.clubs.find((c) => c.id === borrowerId)!.roster.some((p) => p.id === outTarget.id),
    ).toBe(true);

    // Sell-on clause is paid when the manager sells a player with a clause.
    const sellWorld = setAllBudgets(generateLeagueWorld(999), 300);
    const sellManaged = sellWorld.clubs[0]!;
    const oldClub = sellWorld.clubs[1]!;
    const playerWithClause = sellManaged.roster.find(
      (p) => sellManaged.roster.filter((x) => x.gender === p.gender).length > 5,
    )!;
    playerWithClause.sellOnClauses = [{ clubId: oldClub.id, percent: 10 }];
    const budgetBefore = sellManaged.budget!;
    const oldBudgetBefore = oldClub.budget!;
    useGameStore.setState({ activeSave: makeSave(sellWorld, sellManaged, 1), statusMessage: null });
    const sold = await useGameStore.getState().sellPlayer(playerWithClause.id);
    expect(sold.ok).toBe(true);
    const afterSell = useGameStore.getState().activeSave!;
    const fee = Math.round(
      (0.011 * Math.pow(Math.max(1, 60 - 45), 2) * 0.11 + 0) * 10,
    ) / 10; // only used to keep the assertion below independent of exact fee
    void fee;
    const managedBudgetAfter = afterSell.world.clubs.find((c) => c.id === sellManaged.id)!.budget!;
    const oldBudgetAfter = afterSell.world.clubs.find((c) => c.id === oldClub.id)!.budget!;
    expect(oldBudgetAfter).toBeGreaterThan(oldBudgetBefore);
    expect(managedBudgetAfter).toBeGreaterThan(budgetBefore);
    expect(oldBudgetAfter - oldBudgetBefore).toBeLessThan(managedBudgetAfter - budgetBefore);
  });

  it('migrates old saves with empty transfer negotiations and loan lists', () => {
    const world = generateLeagueWorld(1010);
    const club = world.clubs[0]!;
    const save = makeSave(world, club);
    delete save.transferNegotiations;
    delete save.loanDeals;
    delete save.lastAiTransferKey;
    save.version = 14;
    const migrated = migrateSave(save);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.transferNegotiations).toEqual([]);
    expect(migrated.loanDeals).toEqual([]);
    expect(migrated.lastAiTransferKey).toBeUndefined();
  });
});

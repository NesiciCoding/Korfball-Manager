import { clamp, SeededRng } from '../rng';
import { TUNING } from '../tuning';
import { getLeagueCompetitions } from './competitions';
import { buildDefaultTactics } from './aiManager';
import {
  MAX_SQUAD_PER_GENDER,
  defaultBudgetForTier,
  playerValue,
  playerWage,
  roundMoney,
} from './career';
import type {
  AiTransferRecord,
  Club,
  LeagueWorld,
  LoanDeal,
  MatchResult,
  Player,
  SellOnClause,
  TransferWindowState,
} from '../types';

export type { TransferNegotiation } from '../types';

export interface TransferDecision {
  status: 'accepted' | 'countered' | 'declined';
  counterFee?: number;
  message: string;
}

export interface TransferExecution {
  ok: true;
  world: LeagueWorld;
  netToSeller: number;
  payouts: Array<{ clubId: string; amount: number }>;
  player: Player;
}

export interface TransferFailure {
  ok: false;
  message: string;
}

export type TransferExecutionResult = TransferExecution | TransferFailure;

export interface LoanDecision {
  accepted: boolean;
  message: string;
}

export interface LoanReturnResult {
  world: LeagueWorld;
  loans: LoanDeal[];
  penalties: Array<{ loanId: string; playerName: string; amount: number }>;
  returned: string[];
}

/**
 * Transfer window based on the current round: a pre-season window in the first
 * two rounds and a short mid-season window around the middle of the season.
 */
export function getTransferWindow(
  world: LeagueWorld,
  currentRound: number,
): TransferWindowState {
  const totalRounds = getLeagueCompetitions(world)[0]?.schedule.totalRegularRounds ?? 18;
  const midStart = Math.max(3, Math.ceil(totalRounds / 2));
  const cfg = TUNING.transfers;
  if (currentRound <= cfg.preseasonThroughRound) {
    return {
      id: 'preseason',
      label: 'Pre-season window',
      open: true,
      description: `Open in rounds 1-${cfg.preseasonThroughRound}.`,
      closesAfterRound: cfg.preseasonThroughRound,
    };
  }
  if (currentRound >= midStart && currentRound < midStart + cfg.midseasonWindowRounds) {
    return {
      id: 'midseason',
      label: 'Mid-season window',
      open: true,
      description: `Open in rounds ${midStart}-${midStart + cfg.midseasonWindowRounds - 1}.`,
      closesAfterRound: midStart + cfg.midseasonWindowRounds - 1,
    };
  }
  return {
    id: 'closed',
    label: 'Transfer window closed',
    open: false,
    description: `Negotiated transfers open again in round ${midStart} or next pre-season. Free agents are always available.`,
  };
}

export function isTransferWindowOpen(
  world: LeagueWorld,
  currentRound: number,
): boolean {
  return getTransferWindow(world, currentRound).open;
}

/** Fee an AI club asks for one of its players. */
export function transferAskPrice(player: Player): number {
  return roundMoney(playerValue(player) * TUNING.transfers.askMultiplier);
}

/** Deterministic answer from an AI club to a manager offer. */
export function evaluateTransferOffer(
  player: Player,
  sellerClub: Pick<Club, 'roster'>,
  offerFee: number,
): TransferDecision {
  const fee = roundMoney(offerFee);
  if (fee <= 0) {
    return { status: 'declined', message: 'Offer must be higher than zero.' };
  }
  const inRoster = sellerClub.roster.some((p) => p.id === player.id);
  if (!inRoster) {
    return { status: 'declined', message: 'That player is no longer at the club.' };
  }
  const sameGender = sellerClub.roster.filter((p) => p.gender === player.gender).length;
  if (sameGender <= 5) {
    return {
      status: 'declined',
      message: `${player.firstName} ${player.lastName} is not for sale: the club needs squad depth.`,
    };
  }
  const ask = transferAskPrice(player);
  if (fee >= ask) {
    return {
      status: 'accepted',
      message: `${player.firstName} ${player.lastName} is available for €${fee}k.`,
    };
  }
  const counterThreshold = roundMoney(ask * TUNING.transfers.counterMinFractionOfAsk);
  if (fee >= counterThreshold) {
    return {
      status: 'countered',
      counterFee: ask,
      message: `Offer declined, but the club counters with €${ask}k for ${player.firstName} ${player.lastName}.`,
    };
  }
  return {
    status: 'declined',
    message: `Offer of €${fee}k is too low. The club wants about €${ask}k for ${player.firstName} ${player.lastName}.`,
  };
}

/** Splits a transfer fee between the seller and any old clubs with a sell-on clause. */
export function splitSellOnProceeds(
  player: Pick<Player, 'sellOnClauses'>,
  fee: number,
): { net: number; payouts: Array<{ clubId: string; amount: number }> } {
  let net = roundMoney(fee);
  const payouts: Array<{ clubId: string; amount: number }> = [];
  for (const clause of player.sellOnClauses ?? []) {
    if (net <= 0) break;
    const percent = clamp(clause.percent, 0, 50);
    if (percent <= 0) continue;
    const cut = Math.min(net, roundMoney((fee * percent) / 100));
    if (cut <= 0) continue;
    net = roundMoney(net - cut);
    const existing = payouts.find((p) => p.clubId === clause.clubId);
    if (existing) existing.amount = roundMoney(existing.amount + cut);
    else payouts.push({ clubId: clause.clubId, amount: cut });
  }
  return { net: roundMoney(net), payouts };
}

function findClubInWorld(world: LeagueWorld, clubId: string): Club | undefined {
  return (
    world.clubs.find((c) => c.id === clubId) ??
    world.internationalClubs?.find((c) => c.id === clubId)
  );
}

/**
 * Moves a player from one club to another for a fee. Pays sell-on clauses to
 * old clubs, rebuilds both tactics, and adds a fresh sell-on clause for the seller.
 */
export function executeTransfer(
  world: LeagueWorld,
  buyerClubId: string,
  sellerClubId: string,
  playerId: string,
  feeInput: number,
  seasonNumber: number,
): TransferExecutionResult {
  const fee = roundMoney(feeInput);
  if (!Number.isFinite(fee) || fee <= 0) {
    return { ok: false, message: 'Transfer fee must be higher than zero.' };
  }
  if (buyerClubId === sellerClubId) {
    return { ok: false, message: 'A club cannot buy its own player.' };
  }
  const nextWorld = structuredClone(world);
  const buyer = nextWorld.clubs.find((c) => c.id === buyerClubId);
  const seller = nextWorld.clubs.find((c) => c.id === sellerClubId);
  if (!buyer || !seller) {
    return { ok: false, message: 'Buyer or seller club not found.' };
  }
  const player = seller.roster.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, message: 'Player is no longer at the seller club.' };
  }
  if (buyer.roster.filter((p) => p.gender === player.gender).length >= MAX_SQUAD_PER_GENDER) {
    return { ok: false, message: `Squad limit reached (max ${MAX_SQUAD_PER_GENDER} per gender).` };
  }
  if (seller.roster.filter((p) => p.gender === player.gender).length <= 5) {
    return { ok: false, message: 'Seller must keep at least 5 players of each gender.' };
  }
  const buyerBudget = buyer.budget ?? defaultBudgetForTier(buyer.tier);
  if (buyerBudget < fee) {
    return { ok: false, message: `Not enough budget. Need €${fee}k, have €${buyerBudget}k.` };
  }
  const { net, payouts } = splitSellOnProceeds(player, fee);
  buyer.budget = roundMoney(buyerBudget - fee);
  seller.budget = roundMoney((seller.budget ?? defaultBudgetForTier(seller.tier)) + net);
  for (const payout of payouts) {
    const club = findClubInWorld(nextWorld, payout.clubId);
    if (!club || club.id === buyer.id || club.id === seller.id) continue;
    club.budget = roundMoney((club.budget ?? defaultBudgetForTier(club.tier)) + payout.amount);
  }
  const newClause: SellOnClause = {
    clubId: seller.id,
    percent: TUNING.transfers.sellOnPercent,
  };
  const moved: Player = {
    ...structuredClone(player),
    contractEnd: seasonNumber + TUNING.contracts.renewalYears - 1,
    wage: playerWage(player, buyer.division),
    sellOnClauses: [newClause],
  };
  seller.roster = seller.roster.filter((p) => p.id !== playerId);
  buyer.roster = [...buyer.roster, moved];
  try {
    buyer.defaultTactics = buildDefaultTactics(buyer.roster, buyer.defaultTactics);
    seller.defaultTactics = buildDefaultTactics(seller.roster, seller.defaultTactics);
  } catch {
    return { ok: false, message: 'Could not build valid tactics after the transfer.' };
  }
  return { ok: true, world: nextWorld, netToSeller: net, payouts, player: moved };
}

/**
 * Basic AI-to-AI transfer activity during a window so the market keeps moving.
 * AI clubs buy affordable players from other AI clubs when both squads allow it.
 */
export function runAiTransferWindow(
  world: LeagueWorld,
  rng: SeededRng,
  excludeClubId?: string,
): { world: LeagueWorld; transfers: AiTransferRecord[] } {
  let current = structuredClone(world);
  const records: AiTransferRecord[] = [];
  const cfg = TUNING.transfers;
  for (let attempt = 0; attempt < 40 && records.length < cfg.aiTransfersPerWindow; attempt++) {
    const buyers = current.clubs.filter(
      (c) =>
        c.id !== excludeClubId &&
        (c.budget ?? defaultBudgetForTier(c.tier)) > cfg.aiBuyerBudgetBuffer + 5,
    );
    if (buyers.length === 0) break;
    const buyer = rng.pick(buyers);
    const sellers = current.clubs.filter((c) => c.id !== excludeClubId && c.id !== buyer.id);
    if (sellers.length === 0) break;
    const seller = rng.pick(sellers);
    const buyerBudget = buyer.budget ?? defaultBudgetForTier(buyer.tier);
    const candidates = seller.roster.filter((p) => {
      const sellerGender = seller.roster.filter((x) => x.gender === p.gender).length;
      const buyerGender = buyer.roster.filter((x) => x.gender === p.gender).length;
      const fee = transferAskPrice(p);
      return (
        sellerGender > 5 &&
        buyerGender < MAX_SQUAD_PER_GENDER &&
        fee <= buyerBudget - cfg.aiBuyerBudgetBuffer
      );
    });
    if (candidates.length === 0) continue;
    const player = rng.pick(candidates);
    const fee = transferAskPrice(player);
    const result = executeTransfer(current, buyer.id, seller.id, player.id, fee, current.seasonNumber);
    if (!result.ok) continue;
    current = result.world;
    records.push({
      playerId: player.id,
      playerName: `${player.firstName} ${player.lastName}`,
      fromClubId: seller.id,
      toClubId: buyer.id,
      fee,
    });
  }
  return { world: current, transfers: records };
}

/** Checks whether an AI club accepts a loan offer from the manager. */
export function evaluateIncomingLoan(
  player: Player,
  ownerClub: Pick<Club, 'roster'>,
  wageSharePct: number,
  minMinutes: number,
): LoanDecision {
  const cfg = TUNING.transfers;
  if (!ownerClub.roster.some((p) => p.id === player.id)) {
    return { accepted: false, message: 'That player is no longer at the club.' };
  }
  const sameGender = ownerClub.roster.filter((p) => p.gender === player.gender).length;
  if (sameGender <= 5) {
    return { accepted: false, message: 'The owner will not loan out a player from a small squad group.' };
  }
  if (wageSharePct < cfg.loanMinWageShare) {
    return {
      accepted: false,
      message: `The owner wants at least ${cfg.loanMinWageShare}% wage share for a loan.`,
    };
  }
  if (minMinutes < 0 || minMinutes > cfg.loanMaxMinutes) {
    return {
      accepted: false,
      message: `The minimum playing time must be between 0 and ${cfg.loanMaxMinutes} minutes.`,
    };
  }
  return {
    accepted: true,
    message: `${player.firstName} ${player.lastName} is available on loan for ${wageSharePct}% wage share and ${minMinutes} promised minutes.`,
  };
}

export function loanWage(wage: number, wageSharePct: number): number {
  return roundMoney((wage * clamp(wageSharePct, 0, 100)) / 100);
}

export function createLoanDeal(input: {
  id: string;
  player: Player;
  ownerClubId: string;
  borrowerClubId: string;
  seasonNumber: number;
  wageSharePct: number;
  minMinutes: number;
  originalWage?: number;
}): LoanDeal {
  return {
    id: input.id,
    playerId: input.player.id,
    playerName: `${input.player.firstName} ${input.player.lastName}`,
    ownerClubId: input.ownerClubId,
    borrowerClubId: input.borrowerClubId,
    seasonNumber: input.seasonNumber,
    wageSharePct: input.wageSharePct,
    minMinutes: input.minMinutes,
    minutesPlayed: 0,
    originalWage: input.originalWage,
  };
}

/** Adds match minutes of loaned-in players from the managed club's results. */
export function tickLoanMinutes(
  loans: LoanDeal[],
  managedClubId: string,
  results: MatchResult[],
): LoanDeal[] {
  return loans.map((loan) => {
    if (loan.borrowerClubId !== managedClubId) return loan;
    let added = 0;
    for (const result of results) {
      if (result.homeClubId !== managedClubId && result.awayClubId !== managedClubId) continue;
      const stats = result.playerStats[loan.playerId];
      if (stats) added += stats.secondsPlayed / 60;
    }
    if (added <= 0) return loan;
    return {
      ...loan,
      minutesPlayed: Math.round((loan.minutesPlayed + added) * 10) / 10,
    };
  });
}

/** Finds an AI club that can take a player on loan from the manager. */
export function findAiLoanBorrower(
  world: Pick<LeagueWorld, 'clubs'>,
  player: Player,
  excludeClubId: string,
): Club | null {
  const candidates = world.clubs
    .filter(
      (c) =>
        c.id !== excludeClubId &&
        c.roster.filter((p) => p.gender === player.gender).length < MAX_SQUAD_PER_GENDER,
    )
    .sort((a, b) => (b.budget ?? 0) - (a.budget ?? 0) || a.id.localeCompare(b.id));
  return candidates[0] ?? null;
}

/**
 * Returns loaned players to their owner clubs at the end of the season and
 * charges the loan breach penalty when a managed borrower missed the minutes promise.
 */
export function resolveLoanReturns(
  world: LeagueWorld,
  loans: LoanDeal[],
  seasonNumber: number,
  managedClubId?: string,
): LoanReturnResult {
  const nextWorld = structuredClone(world);
  const remaining: LoanDeal[] = [];
  const penalties: Array<{ loanId: string; playerName: string; amount: number }> = [];
  const returned: string[] = [];
  for (const loan of loans) {
    if (loan.seasonNumber !== seasonNumber) {
      remaining.push(loan);
      continue;
    }
    const owner = nextWorld.clubs.find((c) => c.id === loan.ownerClubId);
    const borrower = nextWorld.clubs.find((c) => c.id === loan.borrowerClubId);
    if (!owner || !borrower) {
      remaining.push(loan);
      continue;
    }
    const player = borrower.roster.find((p) => p.id === loan.playerId);
    if (player) {
      borrower.roster = borrower.roster.filter((p) => p.id !== loan.playerId);
      const restored: Player = { ...structuredClone(player) };
      if (loan.originalWage !== undefined) restored.wage = loan.originalWage;
      else delete restored.wage;
      if (!owner.roster.some((p) => p.id === restored.id)) owner.roster.push(restored);
      returned.push(loan.playerName);
      if (managedClubId && loan.borrowerClubId === managedClubId && loan.minutesPlayed < loan.minMinutes) {
        const amount = TUNING.transfers.loanBreachPenalty;
        borrower.budget = roundMoney((borrower.budget ?? defaultBudgetForTier(borrower.tier)) - amount);
        owner.budget = roundMoney((owner.budget ?? defaultBudgetForTier(owner.tier)) + amount);
        penalties.push({ loanId: loan.id, playerName: loan.playerName, amount });
      }
      try {
        borrower.defaultTactics = buildDefaultTactics(borrower.roster, borrower.defaultTactics);
        owner.defaultTactics = buildDefaultTactics(owner.roster, owner.defaultTactics);
      } catch {
        // The season rollover rebuilds tactics after roster changes.
      }
    }
  }
  return { world: nextWorld, loans: remaining, penalties, returned };
}

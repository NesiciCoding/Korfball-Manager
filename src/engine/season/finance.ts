import { SeededRng } from '../rng';
import { TUNING } from '../tuning';
import type { Club } from '../types';

export type TicketPriceId = 'low' | 'standard' | 'high';

export interface TicketPriceOption {
  id: TicketPriceId;
  label: string;
  /** Multiplier on the ticket price per fan. */
  priceMultiplier: number;
  /** Multiplier on home attendance (demand response). */
  demandFactor: number;
  description: string;
}

export const TICKET_PRICE_OPTIONS: readonly TicketPriceOption[] = [
  {
    id: 'low',
    label: 'Low price',
    priceMultiplier: 0.8,
    demandFactor: 1.22,
    description: 'Cheaper tickets fill more seats. More fans, less money per fan.',
  },
  {
    id: 'standard',
    label: 'Standard price',
    priceMultiplier: 1,
    demandFactor: 1,
    description: 'The normal ticket price and demand.',
  },
  {
    id: 'high',
    label: 'High price',
    priceMultiplier: 1.4,
    demandFactor: 0.78,
    description: 'Higher price per fan, but fewer fans come to the hall.',
  },
];

export function ticketPriceOption(id: TicketPriceId | undefined): TicketPriceOption {
  return TICKET_PRICE_OPTIONS.find((o) => o.id === id) ?? TICKET_PRICE_OPTIONS[1]!;
}

export function ticketDemandFactor(club: Pick<Club, 'ticketPriceId'>): number {
  return ticketPriceOption(club.ticketPriceId).demandFactor;
}

export function ticketPriceMultiplier(club: Pick<Club, 'ticketPriceId'>): number {
  return ticketPriceOption(club.ticketPriceId).priceMultiplier;
}

export type SponsorSlot = 'main' | 'shirt' | 'naming';

export type SponsorTargetKind = 'league_position' | 'cup_round';

export interface SponsorTarget {
  kind: SponsorTargetKind;
  value: number;
  label: string;
}

export interface SponsorOffer {
  id: string;
  seasonNumber: number;
  slot: SponsorSlot;
  sponsorName: string;
  /** Base payment per round in thousands of euros. */
  basePerRound: number;
  target: SponsorTarget;
  /** Bonus paid when the target is met (thousands of euros). */
  bonus: number;
  /** Cut when the target is missed (thousands of euros, positive number). */
  penalty: number;
}

export interface SponsorDeal {
  seasonNumber: number;
  slot: SponsorSlot;
  sponsorName: string;
  basePerRound: number;
  target: SponsorTarget;
  bonus: number;
  penalty: number;
}

export const SPONSOR_SLOTS: readonly SponsorSlot[] = ['main', 'shirt', 'naming'];

export const SPONSOR_SLOT_LABELS: Record<SponsorSlot, string> = {
  main: 'Main sponsor',
  shirt: 'Shirt sponsor',
  naming: 'Hall naming rights',
};

const SPONSOR_NAMES: readonly string[] = [
  'Lowlands Bank',
  'Korfbal Energie',
  'Delta Sport',
  'Noordzee Verzekeringen',
  'Tulip Telecom',
  'Baken Brouwerij',
  'Veldzicht Bouw',
  'Oranje Media',
  'Havenlijn Logistiek',
  'Kanaal Koffie',
];

function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function targetLabel(target: SponsorTarget): string {
  if (target.kind === 'league_position') {
    return target.value <= 1 ? 'Win the league' : `Finish in the top ${target.value}`;
  }
  return `Reach cup round ${target.value}`;
}

/** Deterministic sponsor offers for a club and season: two offers per slot. */
export function generateSponsorOffers(
  club: Pick<Club, 'id' | 'tier' | 'division'>,
  seed: number,
  seasonNumber: number,
): SponsorOffer[] {
  const rng = new SeededRng(
    (seed ^ seasonNumber * 2654435 ^ hashString(club.id) ^ 0x5b0f5) >>> 0,
  );
  const eco = TUNING.finance;
  const baseTarget = TUNING.board.expectedPositionByTier[club.tier] ?? 6;
  const offers: SponsorOffer[] = [];
  for (const slot of SPONSOR_SLOTS) {
    for (let variant = 0; variant < 2; variant++) {
      const sponsorName = rng.pick(SPONSOR_NAMES);
      const slotCfg = eco.slots[slot]!;
      const safe = variant === 0;
      const basePerRound = Math.round(
        (slotCfg.basePerRoundMin + rng.range(0, slotCfg.basePerRoundMax - slotCfg.basePerRoundMin)) *
          (safe ? 1 : 1.35) *
          10,
      ) / 10;
      const level = club.division ?? 1;
      // Lower-level sponsors pay less; the factor is the League 2 one scaled by match income.
      const incomeByLevel = TUNING.economy.incomeFactorByDivision;
      const divisionFactor =
        level > 1 ? (eco.secondDivisionFactor * (incomeByLevel[level] ?? 1)) / (incomeByLevel[2] ?? 1) : 1;
      let target: SponsorTarget;
      if (slotCfg.kind === 'league_position') {
        const value = Math.max(1, safe ? baseTarget : baseTarget - 1);
        target = {
          kind: 'league_position',
          value,
          label: value <= 1 ? 'Win the league' : `Finish in the top ${value}`,
        };
      } else {
        const cupTarget = TUNING.board.cupTargetRoundByTier[club.tier] ?? 2;
        const value = safe ? cupTarget : Math.min(5, cupTarget + 1);
        target = { kind: 'cup_round', value, label: `Reach cup round ${value}` };
      }
      const bonus = Math.round(
        (slotCfg.bonusMin + rng.range(0, slotCfg.bonusMax - slotCfg.bonusMin)) * (safe ? 1 : 1.4),
      );
      const penalty = Math.round(slotCfg.penalty * (safe ? 1 : 1.25));
      offers.push({
        id: `sponsor-s${seasonNumber}-${slot}-${variant + 1}`,
        seasonNumber,
        slot,
        sponsorName,
        basePerRound: Math.round(basePerRound * divisionFactor * 10) / 10,
        target: { ...target, label: targetLabel(target) },
        bonus,
        penalty,
      });
    }
  }
  return offers;
}

/** Deals of a club that apply in the given season. */
export function activeSponsorDeals(
  club: Pick<Club, 'sponsorDeals'>,
  seasonNumber: number,
): SponsorDeal[] {
  return (club.sponsorDeals ?? []).filter((d) => d.seasonNumber === seasonNumber);
}

/** Extra sponsor income per round from active deals (thousands of euros). */
export function sponsorDealIncome(club: Pick<Club, 'sponsorDeals'>, seasonNumber: number): number {
  const total = activeSponsorDeals(club, seasonNumber).reduce((sum, d) => sum + d.basePerRound, 0);
  return Math.round(total * 10) / 10;
}

export interface SponsorDealResult {
  slot: SponsorSlot;
  sponsorName: string;
  label: string;
  met: boolean;
  /** Positive bonus when met, negative penalty when missed (thousands of euros). */
  amount: number;
}

export interface SponsorDealEvaluation {
  results: SponsorDealResult[];
  /** Total money change from targets (bonuses minus penalties). */
  totalChange: number;
  bonus: number;
  penalty: number;
}

/** Evaluates sponsor targets at season end and returns the bonus/cut per deal. */
export function evaluateSponsorDeals(
  club: Pick<Club, 'sponsorDeals'>,
  ctx: { seasonNumber: number; leaguePosition?: number; cupReachedRound: number },
): SponsorDealEvaluation {
  const results: SponsorDealResult[] = [];
  let bonus = 0;
  let penalty = 0;
  for (const deal of activeSponsorDeals(club, ctx.seasonNumber)) {
    let met = false;
    if (deal.target.kind === 'league_position') {
      met = ctx.leaguePosition !== undefined && ctx.leaguePosition <= deal.target.value;
    } else {
      met = ctx.cupReachedRound >= deal.target.value;
    }
    const amount = met ? deal.bonus : -deal.penalty;
    if (met) bonus += deal.bonus;
    else penalty += deal.penalty;
    results.push({
      slot: deal.slot,
      sponsorName: deal.sponsorName,
      label: deal.target.label,
      met,
      amount,
    });
  }
  return { results, totalChange: bonus - penalty, bonus, penalty };
}

/** Weekly facility upkeep cost for a club (thousands of euros). */
export function facilityUpkeep(club: Pick<Club, 'facilityLevel'>): number {
  const level = club.facilityLevel ?? 1;
  if (level <= 1) return 0;
  return Math.round(TUNING.finance.facilityUpkeepPerLevel * (level - 1) * 10) / 10;
}

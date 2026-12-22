import { applyFanResult, merchandiseIncome, seasonTicketIncome } from './fans';
import { practisePlays } from '../match/playbook';
import { coachingTraining } from './profile';
import { preparationInjuryMultiplier, preparationOf, preparationRecovery, scoutingCost } from '../preparation';
import { practiseTactics } from '../familiarity';
import { playReserveRound, type ReserveReport } from './reserves';
import {
  aiVenueInvest,
  completeConstruction,
  HALL_LEVEL_CAP,
  hireFeeFor,
  payVenueLoan,
  venueEffects,
  venueOf,
  wearVenue,
  weatherEffects,
  weatherFor,
} from './venue';
import type { Weather } from '../types';
import { LEAGUE_DEFAULTS } from '../constants';
import { clamp, SeededRng } from '../rng';
import { getOverallRating, validateTeamTactics } from '../match/tactics';
import { buildDefaultTactics } from './aiManager';
import {
  academyIntakeBonus,
  academyLevel,
  academyQualityBoost,
  academySeasonCost,
} from './academy';
import { isDerbyClubs } from './rivalries';
import {
  assistantTrainingMultiplier,
  physioInjuryMultiplier,
  physioRecoveryBonus,
  staffWageBill,
  youthTrainerQualityBoost,
} from './staff';
import {
  injuryRiskMultiplier,
  leaderMoraleBonus,
  leaderWageMultiplier,
  mentorDevelopmentMultiplier,
} from '../traits';
import { generateDoubleRoundRobin, leagueFixturePrefix } from './scheduler';
import { getDifficulty, TUNING } from '../tuning';
import { getLeagueCompetitions } from './competitions';
import { computeStandings } from './standings';
import { cupTargetLabel, generateCup } from './cup';
import { generateContinentalCup, selectContinentalParticipants } from './continentalCup';
import { createSuperCup } from './superCup';
import {
  facilityUpkeep,
  sponsorDealIncome,
  ticketDemandFactor,
  ticketPriceMultiplier,
} from './finance';
import { generateInternationalClubs, generatePlayer } from '../generator/worldGen';
import type {
  Club,
  Competition,
  DifficultyId,
  Gender,
  LeagueCompetition,
  LeagueWorld,
  MatchResult,
  Player,
  PlayerAttributes,
  PlayerRole,
  PromotionPlayoffCompetition,
  SeasonAward,
  StandingRow,
  TransferListing,
  TrainingFocus,
} from '../types';

export interface TrainingOption {
  id: TrainingFocus;
  label: string;
  description: string;
}

export const TRAINING_OPTIONS: readonly TrainingOption[] = [
  { id: 'balanced', label: 'Balanced', description: 'Small growth across all skills.' },
  { id: 'attack', label: 'Attack', description: 'Improves shooting, composure, cutting and passing.' },
  { id: 'defense', label: 'Defense', description: 'Improves marking, stealing, rebounding and teamwork.' },
  { id: 'fitness', label: 'Fitness', description: 'Improves stamina and pace. Faster recovery and lower injury risk.' },
  { id: 'youth', label: 'Youth', description: 'Doubles growth for players aged 23 or younger.' },
];

const ATTACK_KEYS: Array<keyof PlayerAttributes> = ['shooting', 'composure', 'cutting', 'passing'];
const DEFENSE_KEYS: Array<keyof PlayerAttributes> = ['marking', 'stealing', 'rebounding', 'teamwork'];
const FITNESS_KEYS: Array<keyof PlayerAttributes> = ['stamina', 'pace'];
const ALL_KEYS: Array<keyof PlayerAttributes> = [
  'shooting',
  'composure',
  'cutting',
  'passing',
  'marking',
  'stealing',
  'rebounding',
  'stamina',
  'pace',
  'teamwork',
];

function focusKeys(focus: TrainingFocus): Array<keyof PlayerAttributes> {
  switch (focus) {
    case 'attack':
      return ATTACK_KEYS;
    case 'defense':
      return DEFENSE_KEYS;
    case 'fitness':
      return FITNESS_KEYS;
    default:
      return ALL_KEYS;
  }
}

function focusGrowthMultiplier(focus: TrainingFocus, age: number): number {
  const g = TUNING.growth;
  if (focus === 'youth') return age <= g.youthFocusMaxAge ? g.youthFocusMultiplier : 0.8;
  if (focus === 'balanced') return g.balancedFocusMultiplier;
  return 1;
}

/** Starting budget (in thousands of euros) for clubs of a given strength tier (Normal difficulty). */
export function defaultBudgetForTier(tier: number): number {
  return TUNING.economy.budgetBase + tier * TUNING.economy.budgetPerTier;
}

/** Starting budget for a club tier, adjusted by the career difficulty. */
export function startingBudgetForTier(tier: number, difficulty: DifficultyId = 'normal'): number {
  const option = getDifficulty(difficulty);
  return Math.round(defaultBudgetForTier(tier) * option.budgetMultiplier);
}

/** Market value of a player in thousands of euros. */
export function playerValue(player: Player): number {
  const ovr = getOverallRating(player);
  const agePenalty = Math.max(0, player.age - 29) * 2.4;
  const youthBonus = player.age <= 21 ? Math.max(0, player.potential - ovr) * 1.1 : 0;
  const value =
    Math.pow(Math.max(1, ovr - 45), 2) * 0.11 + (player.potential - 48) * 0.7 - agePenalty + youthBonus;
  return Math.max(4, Math.round(value));
}

/** Rounds a money value to one decimal place (thousands of euros). */
export function roundMoney(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Makes sure a club can play its next match. When injuries leave fewer than 4
 * healthy players of one gender, the least-injured player makes an early return.
 * AI clubs only sign players between seasons, so this keeps their fixtures playable.
 */
export function ensureClubAvailable(club: Club): void {
  for (const gender of ['M', 'F'] as const) {
    while (club.roster.filter((p) => p.gender === gender && p.injuryMatches === 0).length < 4) {
      const next = club.roster
        .filter((p) => p.gender === gender && p.injuryMatches > 0)
        .sort((a, b) => a.injuryMatches - b.injuryMatches)[0];
      if (!next) break;
      next.injuryMatches = 0;
    }
  }
  if (!validateTeamTactics(club.roster, club.defaultTactics).valid) {
    const healthy = (gender: Gender) =>
      club.roster.filter((p) => p.gender === gender && p.injuryMatches === 0).length;
    if (healthy('M') >= 4 && healthy('F') >= 4) {
      club.defaultTactics = buildDefaultTactics(club.roster, club.defaultTactics);
    }
  }
}

/** Rounds one player wage to the nearest €10 (0.01 thousand euros). */
function roundWage(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Wage of one player in thousands of euros per round. Lower divisions pay a
 * smaller share (TUNING.economy.wageDivisionFactor), and the minimum wage
 * scales the same way, so their wage bills fit their smaller gate and sponsor
 * income. One player's wage is rounded to €10; the club bill is rounded to €100.
 */
function basePlayerWage(player: Player, division = 1): number {
  const e = TUNING.economy;
  const ovr = getOverallRating(player);
  const factor = e.wageDivisionFactor[division] ?? 1;
  return roundWage(Math.max(e.wageMin * factor, (ovr - e.wageOffset) * e.wageRate * factor));
}

export function playerWage(player: Player, division = 1): number {
  // An agreed contract wage replaces the formula wage.
  return player.wage !== undefined ? roundWage(player.wage) : basePlayerWage(player, division);
}

/** Total wage bill of a club in thousands of euros per round. */
export function clubWageBill(club: Club): number {
  return roundMoney(club.roster.reduce((sum, p) => sum + playerWage(p, club.division), 0));
}

/** End season of a player contract. Players without one get the minimum initial length. */
export function contractEndOf(player: Player, season = 1): number {
  return player.contractEnd ?? season + TUNING.contracts.initialMinYears - 1;
}

/** True when the contract ends at or before the given season (the player is free after it). */
export function isContractExpired(player: Player, season: number): boolean {
  return player.contractEnd !== undefined && player.contractEnd <= season;
}

/** Season totals used to judge whether a player had a strong season. */
export interface PlayerSeasonForm {
  matches: number;
  goals: number;
  assists: number;
  ratingSum: number;
}

/** True when a player had a strong season: high average rating or many goals. */
export function hadStrongSeason(player: Player, stats?: PlayerSeasonForm): boolean {
  const c = TUNING.contracts;
  if (stats && stats.matches >= c.strongSeasonMinMatches) {
    return stats.ratingSum / stats.matches >= c.strongSeasonMinRating || stats.goals >= c.strongSeasonMinGoals;
  }
  return player.form >= 60;
}

/** Wage (thousands of euros per round) a player asks for when renewing. */
export function renewalWageDemand(player: Player, division = 1, stats?: PlayerSeasonForm): number {
  const c = TUNING.contracts;
  const base = basePlayerWage(player, division);
  const current = player.wage ?? base;
  const seasonMultiplier = hadStrongSeason(player, stats)
    ? c.strongSeasonWageMultiplier
    : c.normalWageMultiplier;
  // Unhappy players drive a harder bargain.
  const moraleMultiplier =
    player.morale < TUNING.morale.lowThreshold ? TUNING.morale.lowWageMultiplier : 1;
  const traitMultiplier = leaderWageMultiplier(player);
  return Math.max(
    roundWage(current),
    roundWage(base * seasonMultiplier * moraleMultiplier * traitMultiplier),
  );
}

/** Returns a renewed copy of the player with a new wage and contract end season. */
export function renewPlayerContract(
  player: Player,
  division: number,
  season: number,
  stats?: PlayerSeasonForm,
): Player {
  return {
    ...player,
    wage: renewalWageDemand(player, division, stats),
    contractEnd: Math.max(contractEndOf(player, season), season + TUNING.contracts.renewalYears - 1),
  };
}

/** League finish the board expects from a club this season, based on tier and difficulty. */
export function getBoardTarget(
  club: Pick<Club, 'tier'>,
  difficulty: DifficultyId = 'normal',
  clubCount = 10,
): number {
  const base = TUNING.board.expectedPositionByTier[club.tier] ?? 6;
  const shift = getDifficulty(difficulty).targetShift;
  return clamp(base + shift, 1, clubCount);
}

/** Short text for a board target, e.g. "Win the league" or "Finish in the top 4". */
export function boardTargetLabel(position: number): string {
  return position <= 1 ? 'Win the league' : `Finish in the top ${position}`;
}

/** True when a final league position (1 = champion) meets the board target. */
export function isBoardTargetMet(position: number, targetPosition: number): boolean {
  return position <= targetPosition;
}

/** Maximum number of players of one gender in a squad (also the store limit). */
export const MAX_SQUAD_PER_GENDER = 10;

/** Facility level of a club (1 when the field is missing). */
export function facilityLevel(club: Pick<Club, 'facilityLevel'>): number {
  return club.facilityLevel ?? 1;
}

/** Cost of the next hall level, or null at the cap of the hall tenure. */
export function facilityUpgradeCost(club: Pick<Club, 'facilityLevel' | 'venue'>): number | null {
  const level = facilityLevel(club);
  if (level >= Math.min(TUNING.economy.facilityMaxLevel, HALL_LEVEL_CAP[venueOf(club).hallTenure])) return null;
  return TUNING.economy.facilityUpgradeCostBase * level;
}

/** Home attendance demand: strength tier, hall level and a cup bonus. Not yet capped by seats. */
export function expectedAttendance(
  club: Pick<Club, 'tier' | 'facilityLevel'>,
  options: { cup?: boolean; derby?: boolean } = {},
): number {
  const eco = TUNING.economy;
  const rival = TUNING.rivalries;
  const base = eco.attendanceBaseByTier[club.tier] ?? 900;
  const facilityMul = 1 + eco.attendanceFacilityBonus * (facilityLevel(club) - 1);
  // Derby and cup/continental bonuses stack only up to the cup bonus cap.
  const specialBonus = Math.min(
    rival.maxSpecialAttendanceBonus,
    (options.cup ? eco.attendanceCupBonus : 0) + (options.derby ? rival.attendanceBonus : 0),
  );
  return Math.round(base * facilityMul * (1 + specialBonus));
}

/** Crowd at a home match: demand with ticket price and venue comfort, capped by hall capacity. */
export function homeCrowd(
  club: Pick<Club, 'tier' | 'facilityLevel' | 'venue' | 'ticketPriceId' | 'fans'>,
  options: { cup?: boolean; derby?: boolean } = {},
): number {
  const venue = venueEffects(club);
  const moodFactor = club.fans ? 1 + (club.fans.mood - 55) / 500 : 1;
  // A comfortable hall takes some of the sting out of expensive tickets.
  let price = ticketDemandFactor(club);
  if (price < 1) {
    const comfort = Math.min(1, Math.max(0, (venue.demand - 1) / TUNING.venue.caps.demand));
    price = 1 - (1 - price) * (1 - comfort * TUNING.venue.comfortPriceRelief);
  }
  const demand = expectedAttendance(club, options) * price * venue.demand * moodFactor;
  return Math.min(venue.capacity, Math.round(demand));
}

/** Sponsor income per round for a club (thousands of euros). */
export function sponsorIncome(club: Pick<Club, 'tier' | 'division'>): number {
  const eco = TUNING.economy;
  const base = eco.sponsorBaseByDivision[club.division] ?? eco.sponsorBaseByDivision[1] ?? 1;
  return roundMoney(base + club.tier * eco.sponsorTierBonus);
}

export interface RoundEconomyResult {
  /** Wages paid this round by each club (thousands of euros). */
  wagesByClub: Record<string, number>;
  /** Total income this round: match income, gate income and sponsor income. */
  incomeByClub: Record<string, number>;
  /** Home attendance for each club that played at home (0 when no home match). */
  attendanceByClub: Record<string, number>;
  /** Ticket income from home matches (thousands of euros). */
  gateByClub: Record<string, number>;
  /** Sponsor income for each club (thousands of euros). */
  sponsorByClub: Record<string, number>;
  /** Match income per club, without ticket gate income (thousands of euros). */
  matchIncomeByClub: Record<string, number>;
  /** Facility upkeep per club (thousands of euros). */
  upkeepByClub: Record<string, number>;
  /** Staff wages per club (thousands of euros). */
  staffWagesByClub: Record<string, number>;
  /** Hospitality income minus hall hire fees per home club (thousands of euros). */
  venueByClub: Record<string, number>;
  /** Merchandise income per club (thousands of euros). */
  merchByClub: Record<string, number>;
}

/**
 * Adds match income, gate income and sponsor income, and subtracts one round of
 * wages for every club. Budgets never go below zero. Set chargeWages to false
 * for a second set of matches in the same league round (cup and league in one
 * week): income is added, but wages are charged once per round. Pass
 * cupHomeClubIds to give cup home matches a bigger crowd.
 */
export function applyRoundEconomy(
  world: LeagueWorld,
  results: readonly MatchResult[],
  rng: SeededRng,
  options: { chargeWages?: boolean; cupHomeClubIds?: readonly string[] } = {},
): RoundEconomyResult {
  const eco = TUNING.economy;
  const chargeWages = options.chargeWages ?? true;
  const cupHome = new Set(options.cupHomeClubIds ?? []);
  const clubById = new Map(world.clubs.map((c) => [c.id, c]));
  // Clubs in lower divisions earn less match income; better facilities add home income.
  const incomeFactor = (clubId: string) =>
    (clubById.get(clubId)?.division ?? 1) > 1 ? eco.secondDivisionIncomeFactor : 1;
  const homeFactor = (clubId: string) =>
    1 + eco.facilityIncomeBonus * (facilityLevel(clubById.get(clubId) ?? {}) - 1);
  const income = new Map<string, number>();
  const matchIncomeByClub: Record<string, number> = {};
  const gateByClub: Record<string, number> = {};
  const attendanceByClub: Record<string, number> = {};
  const venueByClub: Record<string, number> = {};
  const weather = currentWeather(world);
  for (const res of results) {
    const homeIncome = Math.round(
      rng.int(eco.homeMatchIncomeMin, eco.homeMatchIncomeMax) *
        incomeFactor(res.homeClubId) *
        homeFactor(res.homeClubId),
    );
    const awayIncome = Math.round(eco.awayMatchIncome * incomeFactor(res.awayClubId));
    const homeClub = clubById.get(res.homeClubId);
    const awayClub = clubById.get(res.awayClubId);
    const derby = isDerbyClubs(homeClub, awayClub);
    let gate = 0;
    if (homeClub) {
      // Ticket pricing changes demand: cheaper tickets fill more seats.
      const attendance = homeCrowd(homeClub, { cup: cupHome.has(homeClub.id), derby });
      attendanceByClub[homeClub.id] = (attendanceByClub[homeClub.id] ?? 0) + attendance;
      const gateMul = derby
        ? 1 + Math.min(TUNING.rivalries.gateBonus, TUNING.rivalries.maxSpecialGateBonus)
        : 1;
      gate = roundMoney(
        attendance * eco.ticketPrice * ticketPriceMultiplier(homeClub) * incomeFactor(homeClub.id) * gateMul,
      );
      gateByClub[homeClub.id] = roundMoney((gateByClub[homeClub.id] ?? 0) + gate);
    }
    matchIncomeByClub[res.homeClubId] = roundMoney(
      (matchIncomeByClub[res.homeClubId] ?? 0) + homeIncome,
    );
    matchIncomeByClub[res.awayClubId] = roundMoney(
      (matchIncomeByClub[res.awayClubId] ?? 0) + awayIncome,
    );
    // Hospitality income, minus the fee for hiring a bigger hall when the own hall is below the minimum.
    let venueNet = 0;
    if (homeClub) {
      const hosted = venueEffects(homeClub).homeIncome;
      const fee = hireFeeFor(homeClub, cupHome.has(homeClub.id) ? 'cup' : 'league');
      venueNet = roundMoney(hosted - fee);
      venueByClub[homeClub.id] = roundMoney((venueByClub[homeClub.id] ?? 0) + venueNet);
    }
    income.set(res.homeClubId, (income.get(res.homeClubId) ?? 0) + homeIncome + gate + venueNet);
    income.set(res.awayClubId, (income.get(res.awayClubId) ?? 0) + awayIncome);
  }
  const wagesByClub: Record<string, number> = {};
  const incomeByClub: Record<string, number> = {};
  const sponsorByClub: Record<string, number> = {};
  const upkeepByClub: Record<string, number> = {};
  const staffWagesByClub: Record<string, number> = {};
  const merchByClub: Record<string, number> = {};
  for (const club of world.clubs) {
    const budget = club.budget ?? defaultBudgetForTier(club.tier);
    // Sponsor income = base league deal plus any signed sponsor deals for this season.
    // Paid once per round, like wages, even when a club plays twice.
    const sponsor = chargeWages
      ? roundMoney(sponsorIncome(club) + sponsorDealIncome(club, world.seasonNumber))
      : 0;
    const merch = chargeWages ? merchandiseIncome(club) : 0;
    merchByClub[club.id] = merch;
    const totalIncome = roundMoney((income.get(club.id) ?? 0) + sponsor + merch);
    sponsorByClub[club.id] = sponsor;
    incomeByClub[club.id] = totalIncome;
    if (!chargeWages) {
      wagesByClub[club.id] = 0;
      upkeepByClub[club.id] = 0;
      staffWagesByClub[club.id] = 0;
      club.budget = roundMoney(budget + totalIncome);
      continue;
    }
    const bill = roundMoney(clubWageBill(club));
    const scouting = scoutingCost(club);
    const upkeep = roundMoney(facilityUpkeep(club) + venueEffects(club).upkeep + payVenueLoan(club));
    wearVenue(club, attendanceByClub[club.id] !== undefined, weather);
    const staffWages = staffWageBill(club);
    wagesByClub[club.id] = bill;
    upkeepByClub[club.id] = upkeep;
    staffWagesByClub[club.id] = roundMoney(staffWages + scouting);
    club.budget = Math.max(0, roundMoney(budget + totalIncome - bill - upkeep - staffWages - scouting));
  }
  return {
    wagesByClub,
    incomeByClub,
    attendanceByClub,
    gateByClub,
    sponsorByClub,
    matchIncomeByClub,
    upkeepByClub,
    staffWagesByClub,
    venueByClub,
    merchByClub,
  };
}

/** Board confidence after a season: rises when targets are met, falls when they are missed. */
export function nextBoardConfidence(
  current: number,
  result: { leagueTargetMet?: boolean; cupTargetMet?: boolean },
): number {
  const eco = TUNING.economy;
  let next = current;
  if (result.leagueTargetMet === true) next += eco.confidenceLeagueMet;
  else if (result.leagueTargetMet === false) next += eco.confidenceLeagueMissed;
  if (result.cupTargetMet === true) next += eco.confidenceCupMet;
  else if (result.cupTargetMet === false) next += eco.confidenceCupMissed;
  return clamp(next, 0, 100);
}

/** True when the board confidence is low enough for a warning. */
export function isBoardWarning(confidence: number): boolean {
  return confidence <= TUNING.economy.confidenceWarning;
}

/** True when the board confidence is zero: the manager is sacked. */
export function isSackedByBoard(confidence: number): boolean {
  return confidence <= 0;
}

/**
 * League prize money for one final position (0 = champion position).
 * Lower divisions get a scaled prize (TUNING.economy.secondDivisionPrizeFactor).
 */
export function leaguePrizeForPosition(positionIndex: number, division = 1): number {
  const eco = TUNING.economy;
  const base = eco.prizeByPosition[positionIndex] ?? eco.defaultPrize;
  return division <= 1 ? base : roundMoney(base * eco.secondDivisionPrizeFactor);
}

/**
 * Pays end-of-season prize money to every club by final league position in one
 * division. Returns the prize amount for each club (thousands of euros).
 */
export function applySeasonPrizeMoney(
  world: LeagueWorld,
  standings: readonly StandingRow[],
  division = 1,
): Record<string, number> {
  const prizeByClub: Record<string, number> = {};
  standings.forEach((row, idx) => {
    prizeByClub[row.clubId] = leaguePrizeForPosition(idx, division);
  });
  // Only clubs of this division get a prize. Clubs in other divisions stay unchanged.
  world.clubs = world.clubs.map((c) =>
    prizeByClub[c.id] === undefined
      ? c
      : { ...c, budget: roundMoney((c.budget ?? defaultBudgetForTier(c.tier)) + prizeByClub[c.id]!) },
  );
  return prizeByClub;
}

/**
 * Pays the board bonus (or applies the cut) for the league target result.
 * Returns the money change (thousands of euros). Budgets never go below zero.
 */
export function applyBoardBonus(world: LeagueWorld, clubId: string, met: boolean): number {
  const eco = TUNING.economy;
  const amount = met ? eco.boardBonusMet : eco.boardBonusMissed;
  world.clubs = world.clubs.map((club) => {
    if (club.id !== clubId) return club;
    const budget = club.budget ?? defaultBudgetForTier(club.tier);
    return { ...club, budget: roundMoney(Math.max(0, budget + amount)) };
  });
  return amount;
}

/** Cup round the board expects a club of this strength tier to reach. */
export function getBoardCupTarget(club: Pick<Club, 'tier'>): number {
  return TUNING.board.cupTargetRoundByTier[club.tier] ?? 2;
}

/** Board cup target text for a club tier, for a cup with the given number of clubs. */
export function boardCupTargetLabel(tier: number, clubCount = 20): string {
  const rounds = Math.max(1, Math.ceil(Math.log2(Math.max(2, clubCount))));
  return cupTargetLabel(getBoardCupTarget({ tier }), rounds, 2 ** rounds !== clubCount);
}

/**
 * Sets every club's strength tier from its squad strength inside its own
 * division: the strongest clubs get tier 5, the weakest get tier 1.
 */
export function assignDivisionTiers(clubs: Club[]): void {
  const byDivision = new Map<number, Club[]>();
  for (const club of clubs) {
    const list = byDivision.get(club.division) ?? [];
    list.push(club);
    byDivision.set(club.division, list);
  }
  const strength = (club: Club) => {
    const top = club.roster.map(getOverallRating).sort((a, b) => b - a).slice(0, 8);
    return top.reduce((sum, rating) => sum + rating, 0) / Math.max(1, top.length);
  };
  for (const list of byDivision.values()) {
    [...list]
      .sort((a, b) => strength(b) - strength(a))
      .forEach((club, rank) => {
        club.tier = clamp(5 - Math.floor((rank * 5) / list.length), 1, 5);
      });
  }
}

/** Adds a fit copy of a player to a club roster. An optional contract end is assigned to the copy. */
export function addPlayerToClub(club: Club, player: Player, contractEnd?: number): void {
  const added = { ...structuredClone(player), fitness: 100, injuryMatches: 0 };
  if (contractEnd !== undefined) added.contractEnd = contractEnd;
  club.roster.push(added);
}

function hasGenderRoom(club: Club, gender: Gender): boolean {
  return club.roster.filter((p) => p.gender === gender).length < MAX_SQUAD_PER_GENDER;
}

/** Overall rating of the weakest player of one gender in a club (0 when there is none). */
function weakestOfGender(club: Club, gender: Gender): number {
  const ratings = club.roster.filter((p) => p.gender === gender).map(getOverallRating);
  return ratings.length === 0 ? 0 : Math.min(...ratings);
}

/**
 * Finds an AI club that can buy a player for the given fee. It prefers the club
 * with the weakest group of that gender, so the transfer helps the buyer.
 */
export function findAiBuyer(
  world: LeagueWorld,
  player: Player,
  fee: number,
  excludeClubId?: string,
): Club | undefined {
  return world.clubs
    .filter(
      (club) =>
        club.id !== excludeClubId &&
        (club.budget ?? defaultBudgetForTier(club.tier)) >= fee &&
        hasGenderRoom(club, player.gender),
    )
    .sort(
      (a, b) =>
        weakestOfGender(a, player.gender) - weakestOfGender(b, player.gender) ||
        (a.id < b.id ? -1 : 1),
    )[0];
}

/**
 * AI clubs shop on the free agent market at the start of each season. A club
 * signs a player when it can pay the fee and still keep its signing buffer,
 * and the player is clearly better than the weakest player of that gender in
 * the squad. When the squad is full for that gender, the weakest player is
 * released to make room. The managed club (excludeClubId) never signs here.
 * Some listings are left alone, so the manager can still sign them.
 * Returns the listings that are still on the market.
 */
export function runAiFreeAgentSignings(
  world: LeagueWorld,
  listings: readonly TransferListing[],
  rng: SeededRng,
  excludeClubId?: string,
): TransferListing[] {
  const e = TUNING.economy;
  const open = new Set<TransferListing>(listings);
  // Players who joined this season (retiree youth, youth intake, earlier AI signings)
  // are not released by another signing in the same off-season.
  const newcomerTag = `-s${world.seasonNumber}-`;
  const isNewcomer = (p: Player) => p.id.includes(newcomerTag);
  const weakestReleasable = (club: Club, gender: Gender): number => {
    const ratings = club.roster
      .filter((p) => p.gender === gender && !isNewcomer(p))
      .map(getOverallRating);
    return ratings.length === 0 ? 0 : Math.min(...ratings);
  };
  for (const listing of rng.shuffle([...listings])) {
    if (!rng.chance(e.aiFreeAgentSigningChance)) continue;
    const { player } = listing;
    const fee = Math.min(listing.price, e.aiFreeAgentMaxFee);
    const rating = getOverallRating(player);
    const buyer = world.clubs
      .filter((club) => {
        if (club.id === excludeClubId) return false;
        const budget = club.budget ?? defaultBudgetForTier(club.tier);
        if (budget - fee < e.aiFreeAgentBuffer) return false;
        const count = club.roster.filter((p) => p.gender === player.gender).length;
        const weakest = weakestReleasable(club, player.gender);
        if (count >= LEAGUE_DEFAULTS.SQUAD_MAX_PER_GENDER && weakest === 0) return false;
        return rating - weakest >= e.aiFreeAgentMinImprovement;
      })
      .sort(
        (a, b) =>
          weakestReleasable(a, player.gender) - weakestReleasable(b, player.gender) ||
          (a.id < b.id ? -1 : 1),
      )[0];
    if (!buyer) continue;
    buyer.budget = roundMoney((buyer.budget ?? defaultBudgetForTier(buyer.tier)) - fee);
    const sameGender = buyer.roster.filter((p) => p.gender === player.gender).length;
    if (sameGender >= LEAGUE_DEFAULTS.SQUAD_MAX_PER_GENDER) {
      // AI squads stay at 8 per gender: release the weakest established player of that gender.
      const weakest = buyer.roster
        .filter((p) => p.gender === player.gender && !isNewcomer(p))
        .sort((a, b) => getOverallRating(a) - getOverallRating(b))[0];
      if (weakest) buyer.roster = buyer.roster.filter((p) => p.id !== weakest.id);
    }
    addPlayerToClub(buyer, player, world.seasonNumber + TUNING.contracts.renewalYears - 1);
    open.delete(listing);
  }
  return listings.filter((l) => open.has(l));
}

export interface TrainingGain {
  playerId: string;
  clubId: string;
  attribute: keyof PlayerAttributes;
  /** Positive = attribute went up, negative = attribute went down. */
  amount: number;
}

export interface InjuryReport {
  playerId: string;
  clubId: string;
  matches: number;
}

export interface ConditionReport {
  injuries: InjuryReport[];
  trainingGains: TrainingGain[];
  /** Reserve match of this round per club. */
  reserves?: Record<string, ReserveReport>;
}

/** Weather of the current league round (from the number of played rounds). */
export function currentWeather(world: LeagueWorld): Weather {
  const league = getLeagueCompetitions(world)[0];
  const round = Math.max(0, ...(league?.schedule.fixtures.filter((f) => f.played).map((f) => f.round) ?? []));
  return weatherFor(world.seed, world.seasonNumber, round);
}

/** Weekly training progress for one club (called after every round). */
export function applyWeeklyTraining(
  club: Club,
  rng: SeededRng,
  report?: ConditionReport,
  venueFactor = 1,
): void {
  const squadFocus = club.trainingFocus ?? 'balanced';
  const g = TUNING.growth;
  for (const p of club.roster) {
    if (p.injuryMatches > 0) continue;
    // A personal training plan overrides the club focus for this player.
    const focus = p.trainingFocus ?? squadFocus;
    const ageFactor =
      p.age <= 23
        ? g.weeklyAgeFactorNarrow
        : p.age <= 28
          ? g.weeklyAgeFactorPrime
          : p.age <= 31
            ? g.weeklyAgeFactorVeteran
            : 0;
    if (ageFactor > 0) {
      const ovr = getOverallRating(p);
      if (ovr < p.potential) {
        const moraleFactor =
          p.morale < TUNING.morale.lowThreshold ? TUNING.morale.lowTrainingMultiplier : 1;
        const mentorFactor = mentorDevelopmentMultiplier(club, p);
        const staffFactor = assistantTrainingMultiplier(club);
        const chance =
          g.weeklyTrainChance *
          focusGrowthMultiplier(focus, p.age) *
          ageFactor *
          moraleFactor *
          mentorFactor *
          staffFactor *
          venueFactor;
        if (rng.chance(chance)) {
          const keys = focusKeys(focus);
          const key = rng.pick(keys);
          if (p.attributes[key] < 96) {
            p.attributes[key] += 1;
            report?.trainingGains.push({ playerId: p.id, clubId: club.id, attribute: key, amount: 1 });
          }
        }
      }
    }
    // Older players slowly lose physical attributes.
    if (p.age >= g.weeklyDeclineFromAge && rng.chance(g.weeklyDeclineChance)) {
      const key = rng.pick(['pace', 'stamina'] as const);
      if (p.attributes[key] > 25) {
        p.attributes[key] -= 1;
        report?.trainingGains.push({ playerId: p.id, clubId: club.id, attribute: key, amount: -1 });
      }
    }
  }
}

/**
 * Applies post-match condition changes for the whole league:
 * fitness load and recovery, injuries, form, morale and weekly training.
 * Pass a report object to collect injuries and training changes.
 * Set fullRound to false for a second set of matches in the same round (cup
 * and league in one week): only the players who played get match load, form,
 * morale and injuries. Recovery, injury countdown and training run once per round.
 */
export function applyPostMatchConditions(
  world: LeagueWorld,
  resultsInput: MatchResult | MatchResult[],
  rng: SeededRng,
  report?: ConditionReport,
  fullRound = true,
): void {
  const results = Array.isArray(resultsInput) ? resultsInput : [resultsInput];
  const inj = TUNING.injuries;
  const moraleCfg = TUNING.morale;
  // Map every player who played this round to their match result and team side.
  const allClubs = new Map(
    [...world.clubs, ...(world.internationalClubs ?? [])].map((c) => [c.id, c]),
  );
  const played = new Map<string, { result: MatchResult; side: 'home' | 'away' }>();
  for (const result of results) {
    for (const [playerId, ps] of Object.entries(result.playerStats)) {
      if (ps.secondsPlayed > 0) played.set(playerId, { result, side: ps.team });
    }
  }
  // Track consecutive losses per club: a losing run drags team morale down.
  const clubById = new Map(world.clubs.map((c) => [c.id, c]));
  const recordOutcome = (clubId: string, outcome: 'win' | 'draw' | 'loss') => {
    const team = clubById.get(clubId);
    if (!team) return;
    team.lossStreak = outcome === 'loss' ? (team.lossStreak ?? 0) + 1 : 0;
  };
  for (const result of results) {
    const home = clubById.get(result.homeClubId);
    const away = clubById.get(result.awayClubId);
    const derby = isDerbyClubs(home, away);
    const margin = result.homeGoals - result.awayGoals;
    if (home) applyFanResult(home, margin > 0 ? 'win' : margin < 0 ? 'loss' : 'draw', derby);
    if (away) applyFanResult(away, margin < 0 ? 'win' : margin > 0 ? 'loss' : 'draw', derby);
    if (result.homeGoals > result.awayGoals) {
      recordOutcome(result.homeClubId, 'win');
      recordOutcome(result.awayClubId, 'loss');
    } else if (result.awayGoals > result.homeGoals) {
      recordOutcome(result.homeClubId, 'loss');
      recordOutcome(result.awayClubId, 'win');
    } else {
      recordOutcome(result.homeClubId, 'draw');
      recordOutcome(result.awayClubId, 'draw');
    }
  }

  // International guests train and recover like domestic clubs so they stay match-fit
  // and tired domestic clubs are not punished twice in the Continental Cup.
  const weather = currentWeather(world);
  for (const club of [...world.clubs, ...(world.internationalClubs ?? [])]) {
    if (results.some((r) => r.homeClubId === club.id || r.awayClubId === club.id)) {
      practiseTactics(club, club.defaultTactics, TUNING.familiarity.matchGain);
      if (preparationOf(club) === 'set_pieces') {
        practisePlays(club, club.defaultTactics, TUNING.playbook.drillGain);
      }
    }
    const venue = venueEffects(club);
    const sky = weatherEffects(club, weather);
    const squadFocus = club.trainingFocus ?? 'balanced';
    // International guest clubs play their own domestic league too, so they do not
    // get a free rest week between Continental Cup rounds.
    const isGuestClub = club.division === 0;

    for (const p of club.roster) {
      const focus = p.trainingFocus ?? squadFocus;
      // Recovery between rounds (once per round).
      if (fullRound) {
        const physioBonus = isGuestClub ? 0 : physioRecoveryBonus(club);
        p.fitness = clamp(
          p.fitness +
            (isGuestClub ? 0 : focus === 'fitness' ? inj.fitnessFocusRecovery : inj.restRecovery) +
            physioBonus +
            venue.recovery +
            preparationRecovery(club),
          0,
          100,
        );

        if (p.injuryMatches > 0) {
          p.injuryMatches = Math.max(0, p.injuryMatches - 1);
          p.fitness = clamp(p.fitness + 4, 0, 100);
          p.form = Math.round(clamp(p.form + (p.form < 50 ? 2 : -1), 20, 95));
          continue;
        }
      } else if (p.injuryMatches > 0) {
        continue;
      }

      const entry = played.get(p.id);
      if (entry) {
        const { result, side } = entry;
        const ps = result.playerStats[p.id]!;
        const minutes = ps.secondsPlayed / 60;
        const load = Math.round(minutes * 0.4 + 2);
        p.fitness = clamp(p.fitness - load, 25, 100);

        const ratingDelta = Math.round(clamp((ps.matchRating - 6.5) * 5, -8, 8));
        p.form = Math.round(clamp(p.form + ratingDelta, 20, 95));
        const teamGoals = side === 'home' ? result.homeGoals : result.awayGoals;
        const opponentGoals = side === 'home' ? result.awayGoals : result.homeGoals;
        const won = teamGoals > opponentGoals;
        const drew = teamGoals === opponentGoals;
        let moraleDelta = won ? moraleCfg.winGain : drew ? moraleCfg.drawGain : -moraleCfg.lossDrop;
        if (minutes >= moraleCfg.playingTimeMinutes) moraleDelta += moraleCfg.playingTimeBonus;
        if (!won && !drew && (club.lossStreak ?? 0) >= moraleCfg.lossStreakThreshold) {
          moraleDelta -= moraleCfg.lossStreakExtraDrop;
        }
        const opponentId = side === 'home' ? result.awayClubId : result.homeClubId;
        const opponentClub = allClubs.get(opponentId);
        if (opponentClub && isDerbyClubs(club, opponentClub)) {
          if (won) moraleDelta += TUNING.rivalries.moraleWinBonus;
          else if (!drew) moraleDelta -= TUNING.rivalries.moraleLossDrop;
        }
        p.morale = Math.round(clamp(p.morale + moraleDelta + ratingDelta * 0.4, moraleCfg.min, moraleCfg.max));
        if (p.morale < moraleCfg.lowThreshold) {
          p.form = Math.round(clamp(p.form - moraleCfg.lowFormPenalty, 20, 95));
        }

        const risk =
          p.fitness < inj.lowFitnessBelow
            ? inj.riskLowFitness
            : p.fitness < inj.midFitnessBelow
              ? inj.riskMidFitness
              : inj.riskOkFitness;
        const injuryRoll =
          risk *
          (focus === 'fitness' ? inj.fitnessFocusMultiplier : 1) *
          injuryRiskMultiplier(p) *
          physioInjuryMultiplier(club) *
          venue.injuryMultiplier *
          sky.injuryMultiplier *
          preparationInjuryMultiplier(club);
        if (rng.chance(injuryRoll)) {
          p.injuryMatches = rng.int(inj.minMatches, inj.maxMatches);
          p.morale = Math.round(clamp(p.morale - 8, moraleCfg.min, moraleCfg.max));
          report?.injuries.push({ playerId: p.id, clubId: club.id, matches: p.injuryMatches });
        }
      } else if (fullRound) {
        // Bench players and other clubs drift toward neutral form.
        p.form = Math.round(clamp(p.form + (50 - p.form) * 0.15, 20, 95));
        // Good players do not like sitting on the bench; other bench players stay calm.
        const goodPlayer = getOverallRating(p) >= moraleCfg.benchGoodRating;
        p.morale = Math.round(
          clamp(p.morale + (goodPlayer ? -moraleCfg.benchGoodDrop : moraleCfg.benchRecovery), moraleCfg.min, moraleCfg.max),
        );
        if (p.morale < moraleCfg.lowThreshold) {
          p.form = Math.round(clamp(p.form - moraleCfg.lowFormPenalty, 20, 95));
        }
      }
    }

    if (fullRound) {
      const moraleBoost = leaderMoraleBonus(club);
      if (moraleBoost > 0) {
        const moraleCfg = TUNING.morale;
        for (const p of club.roster) {
          // The leader only lifts team-mates who played this round; bench players keep their bench effect.
          if (!played.has(p.id) || p.injuryMatches > 0) continue;
          p.morale = Math.round(clamp(p.morale + moraleBoost, moraleCfg.min, moraleCfg.max));
        }
      }
      if (preparationOf(club) !== 'rest') {
        applyWeeklyTraining(club, rng, report, venue.trainingMultiplier * sky.trainingMultiplier * coachingTraining(club));
      }
      if (!isGuestClub) {
        const reserve = playReserveRound(club, new Set(played.keys()), rng);
        if (report && reserve) (report.reserves ??= {})[club.id] = reserve;
      }
    }
  }
}

/** Creates a deterministic transfer market of free agents for the season. */
export function generateTransferMarket(
  world: LeagueWorld,
  rng: SeededRng,
  count = 12,
): TransferListing[] {
  const roles: readonly PlayerRole[] = ['shooter', 'rebounder', 'playmaker', 'allrounder'];
  const listings: TransferListing[] = [];
  for (let i = 0; i < count; i++) {
    const gender: Gender = i % 2 === 0 ? 'M' : 'F';
    const role = rng.pick(roles);
    const qualityTier = rng.int(1, 5);
    const ageRange: [number, number] = i % 3 === 0 ? [19, 22] : [23, 31];
    // Free agents take the home culture of a league club, spread across the league.
    const homeCulture = world.clubs.length > 0 ? world.clubs[i % world.clubs.length]?.culture : undefined;
    const player = generatePlayer(
      rng,
      `fa-s${world.seasonNumber}-${i + 1}`,
      gender,
      role,
      qualityTier,
      false,
      ageRange,
      homeCulture,
    );
    player.fitness = 100;
    player.injuryMatches = 0;
    listings.push({ player, price: playerValue(player) });
  }
  return listings.sort((a, b) => b.price - a.price);
}

export interface MiniSeasonStats {
  playerId: string;
  clubId: string;
  matches: number;
  goals: number;
  assists: number;
  rebounds: number;
  steals: number;
  turnovers: number;
  ratingSum: number;
}

/** Computes season awards from the season player totals. */
export function computeSeasonAwards(
  world: LeagueWorld,
  stats: Record<string, MiniSeasonStats>,
): SeasonAward[] {
  const lookup = new Map<string, { player: Player; club: Club }>();
  for (const club of world.clubs) {
    for (const p of club.roster) lookup.set(p.id, { player: p, club });
  }
  const entries = Object.values(stats).filter((st) => st.matches > 0 && lookup.has(st.playerId));
  if (entries.length === 0) return [];

  const awards: SeasonAward[] = [];
  const nameOf = (id: string) => {
    const e = lookup.get(id)!;
    return `${e.player.firstName} ${e.player.lastName}`;
  };

  const byRating = [...entries].sort(
    (a, b) => b.ratingSum / b.matches - a.ratingSum / a.matches,
  );
  const mvp = byRating[0]!;
  awards.push({
    key: 'mvp',
    label: 'Most Valuable Player',
    playerId: mvp.playerId,
    clubId: lookup.get(mvp.playerId)!.club.id,
    playerName: nameOf(mvp.playerId),
    clubName: lookup.get(mvp.playerId)!.club.name,
    detail: `${(mvp.ratingSum / mvp.matches).toFixed(2)} average rating · ${mvp.goals} goals`,
  });

  const topScorer = (gender: Gender) => {
    const list = entries
      .filter((st) => lookup.get(st.playerId)!.player.gender === gender)
      .sort((a, b) => b.goals - a.goals || b.assists - a.assists);
    return list[0];
  };
  const topM = topScorer('M');
  if (topM) {
    awards.push({
      key: 'top_scorer_m',
      label: 'Top Scorer (Male)',
      playerId: topM.playerId,
      clubId: lookup.get(topM.playerId)!.club.id,
      playerName: nameOf(topM.playerId),
      clubName: lookup.get(topM.playerId)!.club.name,
      detail: `${topM.goals} goals · ${nameOf(topM.playerId)}`,
    });
  }
  const topF = topScorer('F');
  if (topF) {
    awards.push({
      key: 'top_scorer_f',
      label: 'Top Scorer (Female)',
      playerId: topF.playerId,
      clubId: lookup.get(topF.playerId)!.club.id,
      playerName: nameOf(topF.playerId),
      clubName: lookup.get(topF.playerId)!.club.name,
      detail: `${topF.goals} goals · ${nameOf(topF.playerId)}`,
    });
  }

  const byDefense = [...entries].sort(
    (a, b) => b.steals + b.rebounds - (a.steals + a.rebounds),
  );
  const defender = byDefense[0]!;
  awards.push({
    key: 'best_defender',
    label: 'Best Defender',
    playerId: defender.playerId,
    clubId: lookup.get(defender.playerId)!.club.id,
    playerName: nameOf(defender.playerId),
    clubName: lookup.get(defender.playerId)!.club.name,
    detail: `${defender.steals} steals · ${defender.rebounds} rebounds`,
  });

  const young = entries
    .filter((st) => lookup.get(st.playerId)!.player.age <= 23)
    .sort((a, b) => b.ratingSum / b.matches - a.ratingSum / a.matches || b.goals - a.goals);
  const bestYoung = young[0];
  if (bestYoung) {
    const info = lookup.get(bestYoung.playerId)!;
    awards.push({
      key: 'best_young',
      label: 'Best Young Player (U23)',
      playerId: bestYoung.playerId,
      clubId: info.club.id,
      playerName: nameOf(bestYoung.playerId),
      clubName: info.club.name,
      detail: `${(bestYoung.ratingSum / bestYoung.matches).toFixed(2)} average rating · ${bestYoung.goals} goals · age ${info.player.age}`,
    });
  }

  return awards;
}

function developForNewSeason(
  player: Player,
  focus: TrainingFocus,
  rng: SeededRng,
  mentorMultiplier = 1,
): Player {
  const next: Player = structuredClone(player);
  const g = TUNING.growth;
  next.age += 1;
  next.injuryMatches = 0;
  next.fitness = rng.int(90, 100);
  next.form = rng.int(47, 55);
  next.morale = rng.int(55, 72);

  if (next.age >= 33) {
    // Physical decline for older players.
    for (const key of ['pace', 'stamina', 'shooting'] as const) {
      if (rng.chance(0.6)) {
        next.attributes[key] = Math.max(25, next.attributes[key] - rng.int(1, 2));
      }
    }
    return next;
  }

  const ovr = getOverallRating(next);
  const ageFactor =
    next.age <= 23 ? g.seasonAgeFactorYoung : next.age <= 28 ? g.seasonAgeFactorPrime : g.seasonAgeFactorVeteran;
  if (ovr < next.potential && ageFactor > 0) {
    const points = Math.max(
      1,
      Math.round(
        (next.potential - ovr) *
          g.seasonDevelopRate *
          ageFactor *
          focusGrowthMultiplier(focus, next.age) *
          mentorMultiplier,
      ),
    );
    const keys = focusKeys(focus);
    for (let i = 0; i < points; i++) {
      const key = rng.pick(keys);
      if (next.attributes[key] < 97) next.attributes[key] += 1;
    }
  }
  return next;
}

export interface NextSeasonResult {
  world: LeagueWorld;
  /** Free agents still on the market for the new season, after AI clubs signed. */
  transferMarket: TransferListing[];
}

/**
 * Builds the next season: clubs move between divisions by promotion and
 * relegation (including the promotion play-off result), players age and
 * develop, veterans retire and are replaced by youth prospects, every club
 * gets a youth intake from its facility, AI clubs upgrade facilities and sign
 * free agents from the new season market (releasing their weakest player when
 * the squad is full), every club gets the season baseline money, and new
 * league and cup schedules are generated. Pass excludeClubId for the managed
 * club: it keeps its facility as it is and does not sign on the AI market.
 * Returns the new world and the free agent listings left for the manager.
 */
export function advanceWorldToNextSeason(
  world: LeagueWorld,
  rng: SeededRng,
  options: { excludeClubId?: string } = {},
): NextSeasonResult {
  const nextSeason = world.seasonNumber + 1;
  const e = TUNING.economy;
  const g = TUNING.growth;

  // Final division tables decide promotion and relegation before the new season.
  const leagueComps = getLeagueCompetitions(world);
  const compByDivision = new Map(leagueComps.map((c) => [c.division, c]));
  const standingsByDivision = new Map<number, StandingRow[]>();
  for (const comp of leagueComps) {
    const ids = world.clubs.filter((c) => c.division === comp.division).map((c) => c.id);
    standingsByDivision.set(comp.division, computeStandings(ids, comp.schedule.fixtures));
  }
  const nextDivision = new Map(world.clubs.map((c) => [c.id, c.division]));
  const relegated = new Set<string>();
  const spots = TUNING.competition.promotionSpots;
  const finished = (comp: LeagueCompetition) => comp.schedule.fixtures.every((f) => f.played);
  for (const [division, upper] of standingsByDivision) {
    const lower = standingsByDivision.get(division + 1);
    const upperComp = compByDivision.get(division)!;
    const lowerComp = compByDivision.get(division + 1);
    if (!lower || !lowerComp) continue;
    // Only swap clubs when both divisions finished their regular season (old saves
    // that were migrated late may have an unplayed lower division).
    if (!finished(upperComp) || !finished(lowerComp)) continue;
    const count = Math.min(spots, upper.length, lower.length);
    // Bottom clubs of the upper division go down, top clubs of the lower division come up.
    for (const row of upper.slice(upper.length - count)) {
      nextDivision.set(row.clubId, division + 1);
      relegated.add(row.clubId);
    }
    for (const row of lower.slice(0, count)) nextDivision.set(row.clubId, division);
  }

  // Promotion play-off: when the lower-division club wins, it swaps with the
  // higher-division club. Without a played play-off, the automatic swaps stand.
  const playoffComp = world.competitions.find(
    (c): c is PromotionPlayoffCompetition => c.kind === 'promotion_playoff',
  );
  const playoffResult = playoffComp?.fixture.played ? playoffComp.fixture.result : undefined;
  if (playoffComp && playoffResult) {
    const pf = playoffComp.fixture;
    const homeClub = world.clubs.find((c) => c.id === pf.homeClubId);
    const awayClub = world.clubs.find((c) => c.id === pf.awayClubId);
    if (homeClub && awayClub && nextDivision.has(homeClub.id) && nextDivision.has(awayClub.id)) {
      const upperComp = compByDivision.get(homeClub.division);
      const lowerComp = compByDivision.get(awayClub.division);
      const bothFinished =
        upperComp && lowerComp && finished(upperComp) && finished(lowerComp);
      if (bothFinished && playoffResult.awayGoals > playoffResult.homeGoals) {
        nextDivision.set(awayClub.id, homeClub.division);
        nextDivision.set(homeClub.id, awayClub.division);
        relegated.add(homeClub.id);
      }
    }
  }

  const intakeRoles: readonly PlayerRole[] = ['shooter', 'rebounder', 'playmaker', 'allrounder'];
  const contractsCfg = TUNING.contracts;
  const releasedListings: TransferListing[] = [];
  const clubs: Club[] = world.clubs.map((club) => {
    const focus = club.trainingFocus ?? 'balanced';
    const roster: Player[] = [];
    club.roster.forEach((p, idx) => {
      const aged = developForNewSeason(
        p,
        p.trainingFocus ?? focus,
        rng,
        mentorDevelopmentMultiplier(club, p),
      );
      if (aged.age >= g.retireAge) {
        // Veteran retires and a youth prospect takes the squad slot.
        const youth = generatePlayer(
          rng,
          `${club.id}-youth-s${nextSeason}-${idx + 1}`,
          p.gender,
          p.preferredRole,
          Math.max(1, club.tier - 1),
          false,
          [18, 19],
          club.culture,
        );
        youth.contractEnd = nextSeason + contractsCfg.renewalYears - 1;
        roster.push(youth);
      } else {
        roster.push(aged);
      }
    });

    // Contracts that end after the season just played: the managed club loses the
    // player for free, while AI clubs renew or release the player.
    const nextClubDivision = nextDivision.get(club.id) ?? club.division;
    const groupRemaining: Record<Gender, number> = {
      F: roster.filter((p) => p.gender === 'F').length,
      M: roster.filter((p) => p.gender === 'M').length,
    };
    const keptRoster: Player[] = [];
    for (const p of roster) {
      if (!isContractExpired(p, world.seasonNumber)) {
        keptRoster.push(p);
        continue;
      }
      if (club.id === options.excludeClubId) {
        // The managed club can lose expired players for free, but stays at 5 per gender
        // so it can always field two vaks. When the group is small, the player stays on a new deal.
        if (groupRemaining[p.gender] > 5) {
          releasedListings.push({ player: p, price: playerValue(p) });
          groupRemaining[p.gender] -= 1;
          continue;
        }
        p.contractEnd = nextSeason + contractsCfg.renewalYears - 1;
        p.wage = renewalWageDemand(p, nextClubDivision);
        keptRoster.push(p);
        continue;
      }
      const canRelease = groupRemaining[p.gender] > contractsCfg.aiReleaseMinSquadPerGender;
      if (!canRelease || rng.chance(contractsCfg.aiRenewChance)) {
        p.contractEnd = nextSeason + contractsCfg.renewalYears - 1;
        p.wage = renewalWageDemand(p, nextClubDivision);
        keptRoster.push(p);
      } else {
        releasedListings.push({ player: p, price: playerValue(p) });
        groupRemaining[p.gender] -= 1;
      }
    }

    const acadLevel = academyLevel(club);
    let budget = roundMoney(
      (club.budget ?? defaultBudgetForTier(club.tier)) +
        e.defaultPrize +
        e.seasonBonus +
        (relegated.has(club.id) ? e.relegationPayment : 0) -
        academySeasonCost(acadLevel) +
        seasonTicketIncome(club),
    );
    // Construction ordered last season is finished before the new season starts.
    const built = completeConstruction(club);
    let level = facilityLevel(club);
    // AI clubs spend spare money on their facility. The managed club upgrades its own.
    if (club.id !== options.excludeClubId) {
      const cost = facilityUpgradeCost(built);
      if (cost !== null && budget - cost >= e.aiFacilityUpgradeBuffer && rng.chance(e.aiFacilityUpgradeChance)) {
        level += 1;
        budget = roundMoney(budget - cost);
      }
    }
    let rebuilt: Club = {
      ...built,
      division: nextClubDivision,
      roster: keptRoster,
      facilityLevel: level,
      budget,
      venue: {
        ...venueOf(built),
        invested: venueOf(built).invested + (level > facilityLevel(club) ? facilityUpgradeCost(built)! : 0),
      },
    };
    if (club.id !== options.excludeClubId) rebuilt = aiVenueInvest(rebuilt, (p) => rng.chance(p));
    // Youth intake: every club gets young players each season. A better facility
    // gives a second player and raises their quality.
    // At academy level 1 the current annual intake is unchanged.
    const intakeCount =
      (level >= e.youthIntakeFacilityTwoFromLevel ? 2 : 1) + academyIntakeBonus(acadLevel);
    const facilityQuality =
      level >= e.youthIntakeQualityUpFromLevel
        ? 1
        : level < e.youthIntakeQualityDownBelowLevel
          ? -1
          : 0;
    const qualityBoost =
      facilityQuality + academyQualityBoost(acadLevel) + youthTrainerQualityBoost(club);
    for (let i = 0; i < intakeCount; i++) {
      const gender: Gender = rng.chance(0.5) ? 'F' : 'M';
      const role = rng.pick(intakeRoles);
      const youth = generatePlayer(
        rng,
        `${club.id}-intake-s${nextSeason}-${i + 1}`,
        gender,
        role,
        clamp(club.tier + qualityBoost, 1, 5),
        false,
        [16, 18],
        club.culture,
      );
      youth.contractEnd = nextSeason + contractsCfg.renewalYears - 1;
      const sameGender = rebuilt.roster.filter((p) => p.gender === gender);
      if (sameGender.length < 8) {
        rebuilt.roster.push(youth);
      } else {
        // Squads stay at 8 players per gender: the new youth replaces the weakest player.
        const weakest = [...sameGender].sort((a, b) => getOverallRating(a) - getOverallRating(b))[0];
        const idx = weakest ? rebuilt.roster.findIndex((p) => p.id === weakest.id) : -1;
        if (idx >= 0) rebuilt.roster[idx] = youth;
      }
    }
    return rebuilt;
  });
  // New season free agent market. AI clubs sign players from it first; the
  // listings that are left are on the market for the manager.
  const nextWorld: LeagueWorld = { ...world, seasonNumber: nextSeason, clubs };
  const marketRng = new SeededRng((world.seed ^ (nextSeason * 104729)) >>> 0);
  // Released players join the new season market for the manager (and AI clubs).
  const marketListings = [...generateTransferMarket(nextWorld, marketRng), ...releasedListings];
  const transferMarket = runAiFreeAgentSignings(
    nextWorld,
    marketListings,
    marketRng,
    options.excludeClubId,
  );
  // Build tactics again, because AI signings can change a roster.
  for (const club of clubs) club.defaultTactics = buildDefaultTactics(club.roster, club.defaultTactics);
  // Strength tier follows the squad strength inside the new division.
  assignDivisionTiers(clubs);

  // Continental Cup qualifiers come from the season that just finished.
  const continentalParticipants = selectContinentalParticipants(world);

  // New round-robin schedule for every division, built from the new division members.
  const competitions: Competition[] = [];
  let leagueRounds = 18;
  for (const template of leagueComps) {
    const ids = clubs.filter((c) => c.division === template.division).map((c) => c.id);
    if (ids.length < 2) continue;
    const schedule = generateDoubleRoundRobin(ids, nextSeason, leagueFixturePrefix(template.division));
    leagueRounds = schedule.totalRegularRounds;
    competitions.push({ ...template, seasonNumber: nextSeason, schedule });
  }

  // Every season gets a fresh cup draw and bracket with all clubs.
  competitions.push(
    generateCup(clubs, nextSeason, leagueRounds, new SeededRng((world.seed ^ (nextSeason * 32452843)) >>> 0)),
  );

  // Season opener: last season's top-division champion against the cup winner.
  const leagueChampionId =
    leagueComps[0]?.schedule.playoffs?.championClubId ?? standingsByDivision.get(1)?.[0]?.clubId;
  const oldCup = world.competitions.find((c) => c.kind === 'cup');
  const cupWinnerId = oldCup?.kind === 'cup' ? oldCup.cup.winnerClubId : undefined;
  const superCup = createSuperCup(leagueChampionId, cupWinnerId, nextSeason);
  if (superCup) competitions.push(superCup);

  // New Continental Cup draw for the best domestic clubs and international guests.
  const internationalClubs =
    world.internationalClubs && world.internationalClubs.length >= 2
      ? world.internationalClubs
      : generateInternationalClubs(world.seed);
  competitions.push(
    generateContinentalCup(
      continentalParticipants,
      internationalClubs.map((c) => c.id),
      nextSeason,
      leagueRounds,
      new SeededRng((world.seed ^ (nextSeason * 49979687)) >>> 0),
    ),
  );

  return {
    world: {
      ...world,
      seasonNumber: nextSeason,
      clubs,
      internationalClubs,
      competitions,
    },
    transferMarket,
  };
}

/** The numbers the Venue screen compares before and after an upgrade. */
export interface VenueSnapshot {
  capacity: number;
  attendance: number;
  /** Gate plus venue income per home match (thousands of euros). */
  matchDayIncome: number;
  recovery: number;
  /** Injury risk as a percentage of the base risk. */
  injuryRisk: number;
  /** Training quality as a percentage of the base quality. */
  training: number;
  /** Upkeep per round including the loan (thousands of euros). */
  upkeep: number;
}

export function venueSnapshot(club: Club): VenueSnapshot {
  const effects = venueEffects(club);
  const attendance = homeCrowd(club);
  const incomeFactor = club.division > 1 ? TUNING.economy.secondDivisionIncomeFactor : 1;
  return {
    capacity: effects.capacity,
    attendance,
    matchDayIncome: roundMoney(
      attendance * TUNING.economy.ticketPrice * ticketPriceMultiplier(club) * incomeFactor +
        effects.homeIncome -
        hireFeeFor(club, 'league'),
    ),
    recovery: effects.recovery,
    injuryRisk: Math.round(effects.injuryMultiplier * 100),
    training: Math.round(effects.trainingMultiplier * 100),
    upkeep: roundMoney(facilityUpkeep(club) + effects.upkeep + (venueOf(club).loan?.payment ?? 0)),
  };
}

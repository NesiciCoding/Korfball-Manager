import { TUNING } from '../tuning';
import type { Club, VenuePartId, VenueState, VenueTenure, MaintenanceLevel, Weather } from '../types';

export type VenueArea = 'hall' | 'field' | 'campus';

const TENURE_RANK: Record<VenueTenure, number> = { rental: 0, lease: 1, owned: 2 };

export interface VenuePartDef {
  id: VenuePartId;
  area: VenueArea;
  label: string;
  icon: string;
  maxTier: number;
  /** Cost of tier n (1-based) in thousands of euros = cost * n. */
  cost: number;
  /** Lowest tenure that allows this part (hall tenure, or field tenure for field parts). */
  minTenure: VenueTenure;
  /** Building works can only be done in the off-season; equipment at any time. */
  works: boolean;
  /** Upkeep per round per tier (thousands of euros). */
  upkeep: number;
  effect: string;
  /** Per-tier effects. All totals are capped in venueEffects. */
  capacity?: number;
  demand?: number;
  recovery?: number;
  injury?: number;
  training?: number;
  income?: number;
  familiarity?: number;
}

export const VENUE_PARTS: readonly VenuePartDef[] = [
  // Hall
  { id: 'stands', area: 'hall', label: 'Stands', icon: '🪑', maxTier: 3, cost: 30, minTenure: 'lease', works: true, upkeep: 0.1, effect: 'More seats', capacity: 200 },
  { id: 'roof', area: 'hall', label: 'Roof & heating', icon: '🏠', maxTier: 3, cost: 25, minTenure: 'lease', works: true, upkeep: 0.05, effect: 'Warmer hall, more fans', demand: 0.03 },
  { id: 'lights', area: 'hall', label: 'Lights', icon: '💡', maxTier: 3, cost: 12, minTenure: 'rental', works: false, upkeep: 0.05, effect: 'Better atmosphere', demand: 0.02, familiarity: 0.001 },
  { id: 'scoreboard', area: 'hall', label: 'Scoreboard', icon: '📟', maxTier: 3, cost: 10, minTenure: 'rental', works: false, upkeep: 0.02, effect: 'Fans enjoy the match more', demand: 0.02 },
  { id: 'floor', area: 'hall', label: 'Court floor', icon: '🟦', maxTier: 3, cost: 18, minTenure: 'rental', works: true, upkeep: 0.03, effect: 'Fewer injuries', injury: 0.03, familiarity: 0.001 },
  { id: 'recovery', area: 'hall', label: 'Recovery room', icon: '🧊', maxTier: 3, cost: 15, minTenure: 'rental', works: false, upkeep: 0.05, effect: 'Faster weekly recovery', recovery: 1, injury: 0.01 },
  { id: 'gym', area: 'hall', label: 'Gym', icon: '🏋️', maxTier: 3, cost: 15, minTenure: 'rental', works: false, upkeep: 0.05, effect: 'Better training', training: 0.025 },
  { id: 'hospitality', area: 'hall', label: 'Hospitality', icon: '🥂', maxTier: 3, cost: 22, minTenure: 'lease', works: true, upkeep: 0.05, effect: 'Extra income per home match', income: 0.6, demand: 0.01 },
  { id: 'changingRooms', area: 'hall', label: 'Changing rooms', icon: '🚿', maxTier: 3, cost: 10, minTenure: 'rental', works: true, upkeep: 0.03, effect: 'Warm showers, fewer injuries', injury: 0.008, demand: 0.003 },
  { id: 'access', area: 'hall', label: 'Access & transport', icon: '♿', maxTier: 3, cost: 14, minTenure: 'rental', works: true, upkeep: 0.03, effect: 'Accessible seats, toilets and parking bring more fans', demand: 0.025 },
  // Field
  { id: 'surface', area: 'field', label: 'Playing surface', icon: '🌱', maxTier: 3, cost: 14, minTenure: 'owned', works: true, upkeep: 0.04, effect: 'Better training, fewer injuries', training: 0.02, injury: 0.02 },
  { id: 'drainage', area: 'field', label: 'Drainage', icon: '💧', maxTier: 3, cost: 10, minTenure: 'owned', works: true, upkeep: 0.02, effect: 'Rain matters less' },
  { id: 'floodlights', area: 'field', label: 'Floodlights', icon: '🔦', maxTier: 3, cost: 10, minTenure: 'owned', works: false, upkeep: 0.03, effect: 'Better evening sessions', training: 0.015 },
  { id: 'korfs', area: 'field', label: 'Korfs', icon: '🧺', maxTier: 3, cost: 4, minTenure: 'rental', works: false, upkeep: 0, effect: 'Sharper shooting practice', training: 0.01 },
  { id: 'fieldStand', area: 'field', label: 'Small stand', icon: '🏟️', maxTier: 2, cost: 12, minTenure: 'owned', works: true, upkeep: 0.02, effect: 'Fans watch training days', demand: 0.015 },
  { id: 'fieldChanging', area: 'field', label: 'Changing rooms', icon: '🚿', maxTier: 2, cost: 8, minTenure: 'rental', works: true, upkeep: 0.02, effect: 'Fewer injuries after outdoor sessions', injury: 0.01 },
  { id: 'storage', area: 'field', label: 'Storage & upkeep shed', icon: '🧰', maxTier: 2, cost: 5, minTenure: 'rental', works: false, upkeep: 0.01, effect: 'The field wears less' },
  // Campus (owned hall only)
  { id: 'trainingHall', area: 'campus', label: 'Training hall', icon: '🏫', maxTier: 2, cost: 90, minTenure: 'owned', works: true, upkeep: 0.25, effect: 'Training and school rental income', training: 0.03, income: 0.8 },
  { id: 'extraFields', area: 'campus', label: 'Extra fields', icon: '🥅', maxTier: 2, cost: 40, minTenure: 'owned', works: true, upkeep: 0.1, effect: 'Room for youth and reserves', training: 0.015 },
  { id: 'physioCentre', area: 'campus', label: 'Fitness & physio centre', icon: '🩺', maxTier: 2, cost: 70, minTenure: 'owned', works: true, upkeep: 0.2, effect: 'Recovery and injury care', recovery: 1, injury: 0.02 },
  { id: 'skyboxes', area: 'campus', label: 'Skyboxes', icon: '🪟', maxTier: 2, cost: 60, minTenure: 'owned', works: true, upkeep: 0.1, effect: 'Premium match-day income', income: 1, capacity: 60 },
  { id: 'mediaLab', area: 'campus', label: 'Media & data lab', icon: '🎥', maxTier: 2, cost: 45, minTenure: 'owned', works: false, upkeep: 0.1, effect: 'Stream and data partners', demand: 0.02, income: 0.4 },
  { id: 'solar', area: 'campus', label: 'Solar roof & battery', icon: '☀️', maxTier: 2, cost: 40, minTenure: 'owned', works: true, upkeep: -0.25, effect: 'Cuts energy costs' },
];

export const HALL_LEVEL_CAP: Record<VenueTenure, number> = { rental: 3, lease: 4, owned: 5 };

export const TENURE_LABELS: Record<VenueTenure, string> = {
  rental: 'Municipal rental',
  lease: 'Club-managed lease',
  owned: 'Club-owned',
};

export function createVenue(): VenueState {
  return {
    hallTenure: 'rental',
    fieldTenure: 'rental',
    hallCondition: 90,
    fieldCondition: 80,
    parts: {},
    maintenance: 'normal',
    invested: 0,
  };
}

export function venueOf(club: Pick<Club, 'venue'>): VenueState {
  return club.venue ?? createVenue();
}

export function partTier(club: Pick<Club, 'venue'>, id: VenuePartId): number {
  return venueOf(club).parts[id] ?? 0;
}

export function partDef(id: VenuePartId): VenuePartDef {
  return VENUE_PARTS.find((p) => p.id === id)!;
}

const hallLevel = (club: Pick<Club, 'facilityLevel'>) => club.facilityLevel ?? 1;

export interface VenueEffects {
  /** Hard cap on home attendance. */
  capacity: number;
  /** Multiplier on ticket demand (1 = none). */
  demand: number;
  /** Extra fitness points recovered per round. */
  recovery: number;
  injuryMultiplier: number;
  trainingMultiplier: number;
  /** Hospitality and other venue income per home match (thousands of euros). */
  homeIncome: number;
  /** Small addition to the home advantage multiplier. */
  homeAdvantage: number;
  /** Rent, part upkeep and maintenance per round (thousands of euros). Excludes the loan. */
  upkeep: number;
}

/** All venue effects of a club, capped so no build can run away. */
export function venueEffects(club: Pick<Club, 'venue' | 'facilityLevel'>): VenueEffects {
  const v = venueOf(club);
  const cfg = TUNING.venue;
  const level = hallLevel(club);
  let capacity = cfg.capacityByLevel[level - 1] ?? cfg.capacityByLevel[0]!;
  let demand = 0;
  let recovery = 0;
  let injury = 0;
  let training = 0;
  let income = 0;
  let familiarity = 0;
  let upkeep = 0;
  for (const def of VENUE_PARTS) {
    const tier = v.parts[def.id] ?? 0;
    if (tier === 0) continue;
    // Worn venues give a little less.
    const condition = def.area === 'field' ? v.fieldCondition : v.hallCondition;
    const worn = condition < cfg.wornBelow ? 0.5 : 1;
    capacity += (def.capacity ?? 0) * tier;
    demand += (def.demand ?? 0) * tier * worn;
    recovery += (def.recovery ?? 0) * tier * worn;
    injury += (def.injury ?? 0) * tier * worn;
    training += (def.training ?? 0) * tier * worn;
    income += (def.income ?? 0) * tier;
    familiarity += (def.familiarity ?? 0) * tier;
    upkeep += def.upkeep * tier;
  }
  if (v.fieldTenure === 'owned') upkeep += cfg.ownedFieldUpkeep;
  if (v.fieldTenure === 'shared') upkeep += cfg.sharedFieldUpkeep;
  upkeep += cfg.tenureUpkeep[v.hallTenure];
  upkeep += cfg.maintenance[v.maintenance].cost;
  const worstFloor = v.hallCondition < cfg.wornBelow ? 0.04 : 0;
  return {
    capacity,
    demand: (1 + Math.min(cfg.caps.demand, demand)) * (v.hallCondition < cfg.wornBelow ? 1 - cfg.runDownDemand : 1),
    recovery: Math.min(cfg.caps.recovery, Math.round(recovery)),
    injuryMultiplier: 1 - Math.min(cfg.caps.injury, injury) + worstFloor,
    trainingMultiplier: 1 + Math.min(cfg.caps.training, training),
    homeIncome: Math.round(Math.min(cfg.caps.homeIncome, income) * 10) / 10,
    homeAdvantage: Math.min(cfg.caps.homeAdvantage, familiarity),
    upkeep: Math.round(Math.max(0, upkeep) * 10) / 10,
  };
}

/** Weather on the outdoor field, fixed per world, season and round. Winter rounds are wetter and colder. */
export function weatherFor(seed: number, season: number, round: number): Weather {
  let h = (seed ^ Math.imul(season + 11, 2654435761) ^ Math.imul(round + 7, 40503)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  const roll = (h % 100) / 100;
  const winter = round >= 6 && round <= 13;
  if (roll < (winter ? 0.35 : 0.6)) return 'dry';
  return roll < (winter ? 0.7 : 0.85) ? 'rain' : 'cold';
}

export const WEATHER_LABELS: Record<Weather, string> = { dry: '☀️ Dry', rain: '🌧️ Rain', cold: '🌬️ Cold wind' };

/** Effect of the weather on field training. Drainage softens rain. */
export function weatherEffects(
  club: Pick<Club, 'venue'>,
  weather: Weather,
): { trainingMultiplier: number; injuryMultiplier: number } {
  if (weather === 'dry') return { trainingMultiplier: 1, injuryMultiplier: 1 };
  if (weather === 'cold') return { trainingMultiplier: 0.95, injuryMultiplier: 1.05 };
  const drain = partTier(club, 'drainage') / 3;
  return { trainingMultiplier: 0.9 + 0.1 * drain, injuryMultiplier: 1.1 - 0.1 * drain };
}

/** One round of wear and maintenance. Condition moves slowly and never drops below the floor. */
export function wearVenue(club: Club, hostedMatch: boolean, weather: Weather): void {
  const cfg = TUNING.venue;
  const v = venueOf(club);
  const care = cfg.maintenance[v.maintenance].repair;
  const clamp = (n: number) => Math.round(Math.min(100, Math.max(cfg.conditionFloor, n)) * 10) / 10;
  const hallWear = 0.6 + (hostedMatch ? 0.8 : 0);
  const fieldWear =
    (0.9 + (weather === 'dry' ? 0 : 0.8 * (1 - partTier(club, 'drainage') / 3))) *
    (1 - cfg.storageCare * partTier(club, 'storage'));
  club.venue = {
    ...v,
    hallCondition: clamp(v.hallCondition - hallWear + care),
    fieldCondition: clamp(v.fieldCondition - fieldWear + care),
  };
}

export type VenueActionId =
  | { kind: 'part'; part: VenuePartId }
  | { kind: 'level' }
  | { kind: 'field' }
  | { kind: 'shareField' }
  | { kind: 'lease' }
  | { kind: 'ownHall' };

export interface VenueActionCheck {
  /** Cash needed now (thousands of euros). */
  cost: number;
  /** Set when the action cannot be done now. */
  blocked?: string;
  label: string;
}

/** Whether a venue action can be done, what it costs and why not. */
export function checkVenueAction(club: Club, action: VenueActionId, offSeason: boolean): VenueActionCheck {
  const cfg = TUNING.venue;
  const v = venueOf(club);
  const budget = club.budget ?? 0;
  let cost = 0;
  let label = '';
  let blocked: string | undefined;
  let works = true;
  if (action.kind === 'part') {
    const def = partDef(action.part);
    const tier = partTier(club, def.id);
    const tenure = def.area === 'field' ? v.fieldTenure : v.hallTenure;
    cost = def.cost * (tier + 1);
    label = `${def.label} tier ${Math.min(def.maxTier, tier + 1)}`;
    works = def.works;
    if (tier >= def.maxTier) blocked = 'Already at the highest tier.';
    else if (def.area === 'field' && def.minTenure === 'owned' && tenure === 'shared') {
      if (tier >= cfg.sharedFieldTier) blocked = 'A higher tier needs your own field.';
    } else if ((TENURE_RANK[tenure as VenueTenure] ?? 0) < TENURE_RANK[def.minTenure]) {
      blocked =
        def.area === 'field'
          ? 'Needs your own or a shared field.'
          : def.minTenure === 'owned'
            ? 'Needs your own hall.'
            : 'Not allowed in a rental hall. Needs a club-managed lease.';
    }
  } else if (action.kind === 'level') {
    const level = hallLevel(club);
    cost = TUNING.economy.facilityUpgradeCostBase * level;
    label = `Hall level ${level + 1}`;
    if (level >= TUNING.economy.facilityMaxLevel) blocked = 'Already at the highest level.';
    else if (level >= HALL_LEVEL_CAP[v.hallTenure]) {
      blocked = `${TENURE_LABELS[v.hallTenure]} cap reached (level ${HALL_LEVEL_CAP[v.hallTenure]}).`;
    }
  } else if (action.kind === 'field') {
    cost = cfg.fieldPrice - (v.fieldTenure === 'shared' ? cfg.sharedFieldPrice : 0);
    label = 'Buy your own field';
    if (v.fieldTenure === 'owned') blocked = 'You already own your field.';
  } else if (action.kind === 'shareField') {
    cost = cfg.sharedFieldPrice;
    label = 'Share a ground with a neighbouring club';
    if (v.fieldTenure !== 'rental') blocked = v.fieldTenure === 'owned' ? 'You already own your field.' : 'You already share a ground.';
  } else if (action.kind === 'lease') {
    cost = cfg.leaseFee;
    label = 'Sign a club-managed lease';
    if (v.hallTenure !== 'rental') blocked = 'You already manage your hall.';
    else if (hallLevel(club) < 2) blocked = 'The city asks for hall level 2 first.';
  } else {
    cost = ownHallDeal().downPayment;
    label = 'Build your own hall';
    if (v.hallTenure === 'owned') blocked = 'You already own your hall.';
    else if (v.building) blocked = 'The new hall is being built. It opens next season.';
    else if (v.hallTenure !== 'lease') blocked = 'The board wants a club-managed lease first.';
    else if (hallLevel(club) < 3) blocked = 'Needs hall level 3 first.';
  }
  if (!blocked && works && !offSeason) blocked = 'Building work only happens in the off-season or before round 1.';
  if (!blocked && budget < cost) blocked = `Not enough budget. Need €${cost}k, have €${budget}k.`;
  return { cost, blocked, label };
}

export interface OwnHallDeal {
  total: number;
  grant: number;
  downPayment: number;
  loan: number;
  payment: number;
  rounds: number;
}

/** Price, city grant and loan of building an own hall. */
export function ownHallDeal(): OwnHallDeal {
  const c = TUNING.venue.ownHall;
  const grant = Math.round(c.price * c.grantShare);
  const loan = c.price - grant - c.downPayment;
  return { total: c.price, grant, downPayment: c.downPayment, loan, rounds: c.loanRounds, payment: Math.round((loan / c.loanRounds) * 10) / 10 };
}

/** Returns a copy of the club with the action done. The caller checks first. */
export function applyVenueAction(club: Club, action: VenueActionId, offSeason: boolean): Club {
  const { cost, blocked } = checkVenueAction(club, action, offSeason);
  if (blocked) return club;
  const v = venueOf(club);
  const venue: VenueState = { ...v, parts: { ...v.parts }, invested: Math.round((v.invested + cost) * 10) / 10 };
  const next: Club = { ...club, budget: Math.round(((club.budget ?? 0) - cost) * 10) / 10, venue };
  if (action.kind === 'part') venue.parts[action.part] = partTier(club, action.part) + 1;
  else if (action.kind === 'level') {
    next.facilityLevel = hallLevel(club) + 1;
    venue.hallCondition = 100;
  } else if (action.kind === 'field') {
    venue.fieldTenure = 'owned';
    venue.fieldCondition = 100;
  } else if (action.kind === 'shareField') {
    venue.fieldTenure = 'shared';
    venue.fieldCondition = 90;
  } else if (action.kind === 'lease') venue.hallTenure = 'lease';
  else venue.building = 'ownHall';
  return next;
}

/** Finishes construction at the start of a new season: the own hall opens and its loan starts. */
export function completeConstruction(club: Club): Club {
  const v = venueOf(club);
  if (v.building !== 'ownHall') return club;
  const deal = ownHallDeal();
  const { building: _done, ...rest } = v;
  return {
    ...club,
    venue: { ...rest, hallTenure: 'owned', hallCondition: 100, loan: { payment: deal.payment, roundsLeft: deal.rounds } },
  };
}

/** Takes one loan payment (thousands of euros) and returns the amount. */
export function payVenueLoan(club: Club): number {
  const v = club.venue;
  if (!v?.loan) return 0;
  const { payment, roundsLeft } = v.loan;
  const { loan: _old, ...rest } = v;
  club.venue = roundsLeft > 1 ? { ...rest, loan: { payment, roundsLeft: roundsLeft - 1 } } : rest;
  return payment;
}

export interface HallRequirement {
  competition: string;
  minLevel: number;
  /** Fee for hiring a qualifying hall for one home match (thousands of euros). */
  hireFee: number;
}

/** Minimum hall level per competition. A club below it hires a bigger hall: no block, only a fee. */
export function hallRequirements(): readonly HallRequirement[] {
  return TUNING.venue.requirements;
}

export function hireFeeFor(
  club: Pick<Club, 'facilityLevel' | 'division'>,
  competition: 'league' | 'cup' | 'continental',
): number {
  const [top, cup, continental] = TUNING.venue.requirements;
  const rule = competition === 'continental' ? continental! : competition === 'cup' ? cup! : club.division === 1 ? top! : undefined;
  return rule && hallLevel(club) < rule.minLevel ? rule.hireFee : 0;
}

export function setMaintenance(club: Club, maintenance: MaintenanceLevel): Club {
  return { ...club, venue: { ...venueOf(club), maintenance } };
}

/** AI clubs invest spare money: field, lease, own hall, then one part. Always keeps a safe buffer. */
export function aiVenueInvest(club: Club, chance: (p: number) => boolean): Club {
  const buffer = TUNING.venue.aiBuffer;
  const affordable = (c: Club, action: VenueActionId) => {
    const check = checkVenueAction(c, action, true);
    return !check.blocked && (c.budget ?? 0) - check.cost >= buffer;
  };
  let next = club;
  for (const kind of ['ownHall', 'lease', 'field', 'shareField'] as const) {
    if (affordable(next, { kind }) && chance(0.35)) return applyVenueAction(next, { kind }, true);
  }
  const options = VENUE_PARTS.filter((p) => affordable(next, { kind: 'part', part: p.id })).sort(
    (a, b) => a.cost * (partTier(next, a.id) + 1) - b.cost * (partTier(next, b.id) + 1),
  );
  if (options[0] && chance(0.4)) next = applyVenueAction(next, { kind: 'part', part: options[0].id }, true);
  return next;
}

/** Hall name on screen: a naming rights sponsor renames it for the season. */
export function venueName(club: Pick<Club, 'sponsorDeals' | 'identity'>): string {
  const deal = club.sponsorDeals?.find((d) => d.slot === 'naming');
  return deal ? `${deal.sponsorName} Arena` : club.identity.arena;
}

export interface RoundConditions {
  weather: Weather;
  /** Extra fitness recovered thanks to the venue. */
  recovery: number;
  /** Training quality and injury risk as a percentage of the base value. */
  training: number;
  injuryRisk: number;
}

/** What the venue and field weather do to the squad in one round. */
export function roundConditions(club: Club, weather: Weather): RoundConditions {
  const venue = venueEffects(club);
  const sky = weatherEffects(club, weather);
  return {
    weather,
    recovery: venue.recovery,
    training: Math.round(venue.trainingMultiplier * sky.trainingMultiplier * 100),
    injuryRisk: Math.round(venue.injuryMultiplier * sky.injuryMultiplier * 100),
  };
}

/** Small home advantage from a full hall; an empty hall takes it away. */
export function atmosphere(fill: number): number {
  const c = TUNING.venue;
  const share = (fill - c.atmosphereNeutralFill) / (1 - c.atmosphereNeutralFill);
  return Math.min(1, Math.max(-1, share)) * c.atmosphere;
}

/** Shot chance multiplier of the home court, the same for both teams. */
export function courtShooting(club: Pick<Club, 'venue'>): number {
  const c = TUNING.venue.courtShooting;
  const worn = venueOf(club).hallCondition < TUNING.venue.wornBelow ? c.worn : 0;
  return 1 + partTier(club, 'lights') * c.lights + partTier(club, 'floor') * c.floor - worn;
}

/** How rain and cold change a match on the outdoor field. Drainage softens rain. */
export function outdoorEffects(
  club: Pick<Club, 'venue'>,
  weather: Weather,
): { shooting: number; interception: number; stamina: number } {
  if (weather === 'dry') return { shooting: 1, interception: 1, stamina: 1 };
  const base = TUNING.outdoor[weather];
  const soften = weather === 'rain' ? 1 - (0.5 * partTier(club, 'drainage')) / 3 : 1;
  return {
    shooting: 1 + (base.shooting - 1) * soften,
    interception: 1 + (base.interception - 1) * soften,
    stamina: 1 + (base.stamina - 1) * soften,
  };
}

/** The youth academy needs its own training ground to grow. */
export function academyFieldBlock(club: Pick<Club, 'venue'>, nextLevel: number): string | undefined {
  if (nextLevel >= 2 && venueOf(club).fieldTenure === 'rental') {
    return 'The academy needs a field of its own or a shared ground first (Venue & Fans).';
  }
  if (nextLevel >= 3 && partTier(club, 'surface') < 1) {
    return 'Academy level 3 needs a better playing surface first (Venue & Fans).';
  }
  return undefined;
}

import { LEAGUE_DEFAULTS } from '../constants';
import { TUNING } from '../tuning';
import { clamp, SeededRng } from '../rng';
import { buildDefaultTactics } from '../season/aiManager';
import { generateDoubleRoundRobin, leagueFixturePrefix } from '../season/scheduler';
import { generateCup } from '../season/cup';
import { generateContinentalCup, selectContinentalParticipants } from '../season/continentalCup';
import { generatePlayerTraits } from '../traits';
import { assignRivalries } from '../season/rivalries';
import { SECOND_DIVISION_NAME, divisionCompetitionId } from '../season/competitions';
import type {
  Club,
  Competition,
  Gender,
  LeagueWorld,
  Player,
  PlayerAttributes,
  PlayerRole,
} from '../types';
import { CLUB_TEMPLATES, pickNameCulture, type NameCultureId } from './names';

const ROLES: readonly PlayerRole[] = ['shooter', 'rebounder', 'playmaker', 'allrounder'];

function makeAttr(rng: SeededRng, mean: number, spread = 9): PlayerAttributes {
  const roll = (offset = 0) => Math.round(clamp(rng.gaussian(mean + offset, spread), 28, 96));
  return {
    shooting: roll(),
    composure: roll(),
    cutting: roll(),
    passing: roll(),
    marking: roll(),
    stealing: roll(),
    rebounding: roll(),
    stamina: roll(3),
    pace: roll(),
    teamwork: roll(2),
  };
}

function applyRoleProfile(attrs: PlayerAttributes, role: PlayerRole): PlayerAttributes {
  const boost = (v: number, d: number) => Math.round(clamp(v + d, 28, 98));
  switch (role) {
    case 'shooter':
      return {
        ...attrs,
        shooting: boost(attrs.shooting, 11),
        composure: boost(attrs.composure, 7),
        cutting: boost(attrs.cutting, 5),
        rebounding: boost(attrs.rebounding, -5),
      };
    case 'rebounder':
      return {
        ...attrs,
        rebounding: boost(attrs.rebounding, 13),
        marking: boost(attrs.marking, 5),
        teamwork: boost(attrs.teamwork, 4),
        shooting: boost(attrs.shooting, -6),
      };
    case 'playmaker':
      return {
        ...attrs,
        passing: boost(attrs.passing, 12),
        teamwork: boost(attrs.teamwork, 8),
        stealing: boost(attrs.stealing, 5),
        composure: boost(attrs.composure, 4),
      };
    case 'allrounder':
      return {
        ...attrs,
        stamina: boost(attrs.stamina, 6),
        marking: boost(attrs.marking, 4),
        cutting: boost(attrs.cutting, 4),
        pace: boost(attrs.pace, 4),
      };
  }
}

export function generatePlayer(
  rng: SeededRng,
  id: string,
  gender: Gender,
  preferredRole: PlayerRole,
  clubTier: number,
  isStarterSlot: boolean,
  ageRange?: [number, number],
  homeCulture?: NameCultureId,
): Player {
  const culture = pickNameCulture(homeCulture, `${id}:${gender}`);
  const firstPool = gender === 'M' ? culture.maleFirstNames : culture.femaleFirstNames;
  const firstName = rng.pick(firstPool);
  const lastName = rng.pick(culture.lastNames);

  // Tier 1 ≈ avg 53, Tier 5 ≈ avg 71 (starters slightly stronger than bench depth).
  const baseMean = 49 + clubTier * 4.5 + (isStarterSlot ? 3.5 : -4.5);
  const attrs = applyRoleProfile(makeAttr(rng, baseMean, 7.5), preferredRole);

  const age = ageRange
    ? rng.int(ageRange[0], ageRange[1])
    : isStarterSlot
      ? rng.int(20, 31)
      : rng.int(17, 29);
  const baseHeight = gender === 'M' ? 186 : 173;
  const roleHeightBonus = preferredRole === 'rebounder' ? 5 : 0;
  const heightCm = Math.round(clamp(rng.gaussian(baseHeight + roleHeightBonus, 5.5), 160, 208));

  const growthHeadroom = Math.max(0, 27 - age) * 1.9;
  const potential = Math.round(clamp(baseMean + growthHeadroom + rng.range(2, 16), 45, 98));

  return {
    id,
    firstName,
    lastName,
    gender,
    age,
    heightCm,
    preferredRole,
    attributes: attrs,
    potential,
    fitness: rng.int(88, 100),
    form: rng.int(44, 58),
    morale: rng.int(55, 76),
    injuryMatches: 0,
    traits: generatePlayerTraits(id),
  };
}

/**
 * Creates a balanced roster (7–8 players per gender) for a club of a given tier.
 * The first 4 players of each gender cover all 4 core roles cleanly.
 */
export function createClubRoster(
  rng: SeededRng,
  clubId: string,
  tier: number,
  culture?: NameCultureId,
): Player[] {
  const roster: Player[] = [];
  const perGender = rng.int(
    LEAGUE_DEFAULTS.SQUAD_MIN_PER_GENDER,
    LEAGUE_DEFAULTS.SQUAD_MAX_PER_GENDER,
  );
  for (const gender of ['F', 'M'] as Gender[]) {
    for (let i = 0; i < perGender; i++) {
      const role: PlayerRole = i < 4 ? ROLES[i]! : rng.pick(ROLES);
      const isStarter = i < 4;
      roster.push(
        generatePlayer(rng, `${clubId}-${gender.toLowerCase()}${i + 1}`, gender, role, tier, isStarter, undefined, culture),
      );
    }
  }
  return roster;
}

const INTERNATIONAL_TEMPLATES: ReadonlyArray<{
  name: string;
  country: string;
  city: string;
  arena: string;
  code: string;
  primaryColor: string;
  secondaryColor: string;
  founded: number;
  tier: number;
}> = [
  { name: 'Antwerp Korfbal', country: 'Belgium', city: 'Antwerp', arena: 'Lotto Arena', code: 'ANT', primaryColor: '#c8102e', secondaryColor: '#ffffff', founded: 1954, tier: 4 },
  { name: 'Keulen Korfball', country: 'Germany', city: 'Cologne', arena: 'Lanxess Halle', code: 'KEU', primaryColor: '#1f3a93', secondaryColor: '#f4d03f', founded: 1961, tier: 4 },
  { name: 'Lille Korf Club', country: 'France', city: 'Lille', arena: 'Palais Saint-Sauveur', code: 'LIL', primaryColor: '#e63946', secondaryColor: '#1d3557', founded: 1968, tier: 3 },
  { name: 'Londen Korfball', country: 'England', city: 'London', arena: 'Copper Box Arena', code: 'LON', primaryColor: '#00247d', secondaryColor: '#cf142b', founded: 1972, tier: 4 },
  { name: 'Kopenhagen KC', country: 'Denmark', city: 'Copenhagen', arena: 'Royal Arena', code: 'KOB', primaryColor: '#a8192e', secondaryColor: '#ffffff', founded: 1948, tier: 3 },
  { name: 'Wenen Korfball', country: 'Austria', city: 'Vienna', arena: 'Wiener Stadthalle', code: 'WEN', primaryColor: '#d90429', secondaryColor: '#edf2f4', founded: 1959, tier: 2 },
  { name: 'Barcelona Korf', country: 'Spain', city: 'Barcelona', arena: 'Palau Blaugrana', code: 'BAR', primaryColor: '#a50044', secondaryColor: '#004d98', founded: 1976, tier: 4 },
  { name: 'Malmö Korfball', country: 'Sweden', city: 'Malmö', arena: 'Malmö Arena', code: 'MAL', primaryColor: '#006aa7', secondaryColor: '#fecc00', founded: 1966, tier: 3 },
];

/** Creates the 8 international guest clubs that enter the Continental Cup. */
export function generateInternationalClubs(seed: number): Club[] {
  const rng = new SeededRng((seed ^ 0x1e71e) >>> 0);
  return INTERNATIONAL_TEMPLATES.map((tpl, idx) => {
    const id = `intl-${idx + 1}`;
    const roster = createClubRoster(rng, id, tpl.tier);
    const contractSpan = TUNING.contracts.initialMaxYears - TUNING.contracts.initialMinYears + 1;
    roster.forEach((player, playerIdx) => {
      player.contractEnd = TUNING.contracts.initialMinYears + (playerIdx % contractSpan);
    });
    return {
      id,
      name: tpl.name,
      identity: {
        primaryColor: tpl.primaryColor,
        secondaryColor: tpl.secondaryColor,
        city: tpl.city,
        arena: tpl.arena,
        founded: tpl.founded,
        code: tpl.code,
      },
      tier: tpl.tier,
      division: 0,
      country: tpl.country,
      roster,
      defaultTactics: buildDefaultTactics(roster),
      budget: TUNING.economy.budgetBase + tpl.tier * TUNING.economy.budgetPerTier,
      trainingFocus: 'balanced',
      facilityLevel: 1,
    };
  });
}

/**
 * Generates a Dutch/Belgian-inspired fictional indoor korfball world with two
 * divisions of 10 clubs each and a national cup. Uses the first
 * `clubCount * 2` entries of CLUB_TEMPLATES (default 10 per division, 20 clubs).
 * The top 10 templates form Division 1, the next 10 form Division 2.
 * Each club receives 7–8 male and 7–8 female players with complementary roles, plus
 * validated default 2M+2F tactics for both vaks.
 */
export function generateLeagueWorld(
  seed = 20261220,
  name = 'Lowlands Premier League',
  clubCount = LEAGUE_DEFAULTS.CLUB_COUNT,
): LeagueWorld {
  const rng = new SeededRng(seed);
  const clubs: Club[] = [];
  const perDivision = Math.max(2, Math.min(clubCount, Math.floor(CLUB_TEMPLATES.length / 2)));
  const divisionCount = 2;
  const selectedTemplates = CLUB_TEMPLATES.slice(0, Math.min(perDivision * divisionCount, CLUB_TEMPLATES.length));

  selectedTemplates.forEach((tpl, clubIdx) => {
    const clubId = `club-${clubIdx + 1}`;
    const division = Math.floor(clubIdx / perDivision) + 1;
    const roster = createClubRoster(rng, clubId, tpl.tier, tpl.culture);
    // Spread initial contract lengths so not every player expires in the same season.
    const contractSpan = TUNING.contracts.initialMaxYears - TUNING.contracts.initialMinYears + 1;
    roster.forEach((player, idx) => {
      player.contractEnd = TUNING.contracts.initialMinYears + (idx % contractSpan);
    });
    const club: Club = {
      id: clubId,
      name: tpl.name,
      identity: { ...tpl.identity },
      tier: tpl.tier,
      division,
      roster,
      defaultTactics: buildDefaultTactics(roster),
      budget: TUNING.economy.budgetBase + tpl.tier * TUNING.economy.budgetPerTier,
      trainingFocus: 'balanced',
      facilityLevel: 1,
      culture: tpl.culture,
    };
    clubs.push(club);
  });
  assignRivalries(clubs);

  const competitions: Competition[] = [];
  const divisionNames: Record<number, string> = { 1: name, 2: SECOND_DIVISION_NAME };
  let leagueRounds = 18;
  for (let division = 1; division <= divisionCount; division++) {
    const ids = clubs.filter((c) => c.division === division).map((c) => c.id);
    if (ids.length < 2) continue;
    const schedule = generateDoubleRoundRobin(ids, 1, leagueFixturePrefix(division));
    leagueRounds = schedule.totalRegularRounds;
    competitions.push({
      id: divisionCompetitionId(division),
      name: divisionNames[division] ?? `${name} Division ${division}`,
      kind: 'league',
      division,
      seasonNumber: 1,
      schedule,
    });
  }

  competitions.push(
    generateCup(clubs, 1, leagueRounds, new SeededRng((seed ^ 0x51f15e) >>> 0)),
  );

  const internationalClubs = generateInternationalClubs(seed);
  const world: LeagueWorld = {
    name,
    seasonNumber: 1,
    seed,
    clubs,
    internationalClubs,
    competitions,
  };
  competitions.push(
    generateContinentalCup(
      selectContinentalParticipants(world),
      internationalClubs.map((c) => c.id),
      1,
      leagueRounds,
      new SeededRng((seed ^ 0xc0a7) >>> 0),
    ),
  );
  return world;
}

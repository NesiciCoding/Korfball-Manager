import type { DifficultyId } from './types';

/**
 * Single place for balance numbers: money, board targets, growth and injuries.
 * Change a value here to tune the game. Features read from this object, so new
 * difficulty levels or modes only need new values, not new code.
 */
export const TUNING = {
  economy: {
    /** Starting budget (thousands of euros) = base + tier * perTier. */
    budgetBase: 90,
    budgetPerTier: 30,
    /** Extra budget every club gets when a new season starts. */
    seasonBonus: 8,
    /** Prize money (thousands of euros) by final league position (0 = champion). */
    prizeByPosition: [65, 45, 32, 24, 15] as readonly number[],
    /** Prize money for every lower league position. */
    defaultPrize: 12,
    /** League prize money as a share of the Korfbal League prizes, by team level. */
    prizeFactorByDivision: { 1: 1, 2: 0.4, 3: 0.2, 4: 0.12, 5: 0.08, 6: 0.05, 7: 0.04, 8: 0.02 } as Record<number, number>,
    /** National Cup prize money (thousands of euros): winner and runner-up. */
    cupWinnerPrize: 30,
    cupRunnerUpPrize: 12,
    /** Prize for winning a cup tie by round (play-in, Round of 16, Quarter-final, Semi-final). */
    cupRoundPrizes: [1, 2, 4, 8] as readonly number[],
    /** Continental Cup prize money (thousands of euros): round wins, winner and runner-up. */
    continentalCup: {
      roundPrizes: [12, 20, 35] as readonly number[],
      winnerPrize: 120,
      runnerUpPrize: 60,
    },
    /** Base match income (thousands of euros) per match after each round. */
    homeMatchIncomeMin: 1,
    homeMatchIncomeMax: 2,
    awayMatchIncome: 1,
    /** Home attendance by club strength tier (fans per home match). */
    attendanceBaseByTier: { 1: 600, 2: 800, 3: 1000, 4: 1200, 5: 1400 } as Record<number, number>,
    /** Extra home attendance for each facility level above 1 (0.08 = +8%). */
    attendanceFacilityBonus: 0.08,
    /** Extra attendance for a cup home match (0.25 = +25%). */
    attendanceCupBonus: 0.25,
    /** Ticket income (thousands of euros) per fan at a home match. */
    ticketPrice: 0.003,
    /** Sponsor income (thousands of euros) per round: base by division plus a bonus by tier. */
    sponsorBaseByDivision: { 1: 4.3, 2: 1.5, 3: 0.9, 4: 0.7, 5: 0.55, 6: 0.45, 7: 0.4, 8: 0.35 } as Record<number, number>,
    sponsorTierBonus: 0.15,
    /** Sponsor bonus (thousands of euros) when the club meets its board cup target. */
    sponsorCupBonus: 10,
    /**
     * Match income of lower levels is scaled by incomeFactorByDivision.
     * This keeps lower-division budgets from growing faster than top-division budgets.
     */
    /** Match and gate income as a share of the Korfbal League, by team level. */
    incomeFactorByDivision: { 1: 1, 2: 0.9, 3: 0.5, 4: 0.35, 5: 0.25, 6: 0.18, 7: 0.12, 8: 0.05 } as Record<number, number>,
    /** Player wage (thousands of euros per round) = (overall - offset) * rate * division factor. */
    wageOffset: 35,
    wageRate: 0.012,
    /** Minimum wage in Division 1 (thousands of euros per round). It scales with the division factor. */
    wageMin: 0.1,
    /** Wage factor by division: lower divisions pay smaller wages, including the minimum wage. */
    wageDivisionFactor: { 1: 1, 2: 0.75, 3: 0.4, 4: 0.25, 5: 0.15, 6: 0.1, 7: 0.05, 8: 0 } as Record<number, number>,
    /** Extra home match income for each facility level above 1 (0.05 = +5%). */
    facilityIncomeBonus: 0.05,
    /** Cost to upgrade a facility from level L to L+1 = base * L. */
    facilityUpgradeCostBase: 40,
    facilityMaxLevel: 5,
    /** Board bonus or cut (thousands of euros) when the league target is met or missed. */
    boardBonusMet: 15,
    boardBonusMissed: -10,
    /** Payment to a club in the season after it is relegated (thousands of euros). */
    relegationPayment: 25,
    /** AI clubs upgrade their facility when the cost leaves this much budget (thousands of euros). */
    aiFacilityUpgradeBuffer: 90,
    /** Chance per season that an AI club with enough money upgrades its facility. */
    aiFacilityUpgradeChance: 0.6,
    /** AI clubs sign a free agent only when this much budget is left after the fee. */
    aiFreeAgentBuffer: 100,
    /** Highest signing fee (thousands of euros) an AI club pays for a free agent. */
    aiFreeAgentMaxFee: 40,
    /** Chance that an AI club tries to sign one free agent listing (keeps some open for the manager). */
    aiFreeAgentSigningChance: 0.35,
    /** An AI club signs a free agent only when the player is this much better than its weakest player of that gender. */
    aiFreeAgentMinImprovement: 2,
    /** Board confidence starts here (0-100). */
    confidenceStart: 50,
    /** Board confidence changes when the league target is met or missed. */
    confidenceLeagueMet: 12,
    confidenceLeagueMissed: -12,
    /** Board confidence changes when the cup target is met or missed. */
    confidenceCupMet: 6,
    confidenceCupMissed: -6,
    /** At or below this confidence the board gives a warning. */
    confidenceWarning: 25,
    /** Confidence at a new club after a sacking. */
    confidenceAfterNewJob: 50,
    /** Youth intake: a higher facility gives more and better young players. */
    youthIntakeFacilityTwoFromLevel: 3,
    youthIntakeQualityUpFromLevel: 5,
    youthIntakeQualityDownBelowLevel: 2,
  },
  venue: {
    /** Seats by hall level 1-5. */
    capacityByLevel: [1600, 1850, 2100, 2350, 2600] as readonly number[],
    caps: { demand: 0.2, recovery: 5, injury: 0.18, training: 0.15, homeIncome: 5, homeAdvantage: 0.006 },
    /** Below this condition, part effects are halved. */
    wornBelow: 55,
    conditionFloor: 40,
    /** Cost and condition repair per round. */
    maintenance: {
      low: { cost: 0, repair: 0.4 },
      normal: { cost: 0, repair: 1.2 },
      high: { cost: 0.4, repair: 2.2 },
    },
    tenureUpkeep: { rental: 0, lease: 0.4, owned: 0.3 },
    ownedFieldUpkeep: 0.15,
    fieldPrice: 45,
    /** Buying into a shared ground; counts towards the price of an own field later. */
    sharedFieldPrice: 18,
    sharedFieldUpkeep: 0.08,
    /** Highest tier of own-field parts on a shared ground. */
    sharedFieldTier: 1,
    /** Share of demand lost by a run-down hall. */
    runDownDemand: 0.08,
    /** Home advantage from a full hall, lost by an empty one. */
    atmosphere: 0.006,
    atmosphereNeutralFill: 0.7,
    /** Shot chance per tier for both teams, and what a run-down hall costs. */
    courtShooting: { lights: 0.003, floor: 0.002, worn: 0.02 },
    /** Share of the price penalty a fully comfortable hall takes away. */
    comfortPriceRelief: 0.5,
    /** Field wear taken away per tier of storage. */
    storageCare: 0.25,
    leaseFee: 25,
    ownHall: { price: 320, grantShare: 0.2, downPayment: 100, loanRounds: 90 },
    /** Order: top division, National Cup, Continental Cup. */
    requirements: [
      { competition: 'Premier League', minLevel: 2, hireFee: 0.4 },
      { competition: 'National Cup hosting', minLevel: 2, hireFee: 0.4 },
      { competition: 'Continental Cup', minLevel: 3, hireFee: 0.8 },
    ],
    /** AI clubs keep this much budget after a venue purchase. */
    aiBuffer: 130,
  },
  fans: {
    /** Thousands of euros per member per season. */
    seasonTicketPrice: 0.012,
    merchPerMember: 0.0004,
    shopBonus: 0.35,
    shopMaxLevel: 3,
    shopCost: 8,
    minMembers: 80,
    eventCooldownRounds: 3,
  },
  reserves: { prospectAge: 23, femaleProspectAge: 25, growthChance: 0.04, minPlayers: 4 },
  squad: {
    /** Fitness below this counts as tired. */
    tiredBelow: 70,
  },
  familiarity: {
    /** Value of a style that was never practised. */
    neutral: 60,
    /** Lowest value an unused style can fade to. */
    floor: 40,
    /** Lost per match by styles that are not used. */
    decay: 1,
    matchGain: 2,
    friendlyGain: 8,
    /** Largest match multiplier above or below 1. */
    maxEdge: 0.02,
  },
  preparation: {
    scoutingCost: 1,
    setPieceEdge: 0.06,
    setPieceRecoveryCost: 4,
    restRecovery: 6,
    restInjuryMultiplier: 0.75,
  },
  coaching: {
    edge: 0.015,
    cost: 0.01,
    youthTraining: 1.1,
    /** Familiarity of the starting styles at a new career. */
    startFamiliarity: 72,
    mediaEveryRounds: 4,
    /** A retiring player needs this many matches or goals to become a legend. */
    legendMatches: 60,
    legendGoals: 120,
  },
  outdoor: {
    rain: { shooting: 0.9, interception: 1.2, stamina: 1.15 },
    cold: { shooting: 0.95, interception: 1.1, stamina: 1.05 },
  },
  playbook: {
    startFamiliarity: 40,
    matchGain: 2,
    friendlyGain: 8,
    drillGain: 4,
    /** Chance per attack and per point of weight that a play is run. */
    callChance: 0.15,
    maxCallChance: 0.7,
    /** Seconds after which a step moves on even if players are not on their spots. */
    maxStepSeconds: 4,
    /** Spread around a spot for a brand new play, in metres. */
    newPlaySpread: 1.4,
    /** Opponents get tighter after this many calls of one play in a match. */
    readAfter: 8,
    readPerCall: 0.02,
    readMax: 0.25,
    aiMinTier: 4,
  },
  calendar: {
    maxFriendlies: 3,
    friendlyIncome: 2,
    friendlyStandIncome: 0.5,
    friendlyWeatherGate: { dry: 1, cold: 0.75, rain: 0.5 },
    friendlyFitnessCost: 6,
    friendlyFormGain: 4,
    friendlyInjuryRisk: 0.02,
    winterRecovery: 20,
    campCost: 12,
    campGrowthChance: 0.35,
  },
  finance: {
    /** Facility upkeep per level above 1 (thousands of euros per round). */
    facilityUpkeepPerLevel: 0.15,
    /** Lower-division sponsor deals are scaled by this factor. */
    secondDivisionFactor: 0.7,
    /** Sponsor deal templates per slot. */
    slots: {
      main: { kind: 'league_position', basePerRoundMin: 0.4, basePerRoundMax: 0.8, bonusMin: 10, bonusMax: 16, penalty: 5 },
      shirt: { kind: 'cup_round', basePerRoundMin: 0.2, basePerRoundMax: 0.45, bonusMin: 6, bonusMax: 10, penalty: 3 },
      naming: { kind: 'league_position', basePerRoundMin: 0.25, basePerRoundMax: 0.55, bonusMin: 7, bonusMax: 12, penalty: 4 },
    } as Record<string, { kind: 'league_position' | 'cup_round'; basePerRoundMin: number; basePerRoundMax: number; bonusMin: number; bonusMax: number; penalty: number }>,
  },
  board: {
    /** League finish the board expects from a club of each strength tier (1 = underdog). */
    expectedPositionByTier: { 1: 9, 2: 7, 3: 5, 4: 3, 5: 1 } as Record<number, number>,
    /** Cup round the board expects a club of each tier to reach (5 rounds in a 20-club cup). */
    cupTargetRoundByTier: { 1: 2, 2: 2, 3: 3, 4: 3, 5: 4 } as Record<number, number>,
    /** Board requests and promises. */
    maxRequestsPerSeason: 2,
    /** Board confidence at or above this accepts a request without a condition. */
    requestConfidenceTrust: 45,
    /** Board confidence at or above this accepts a request with a harder target. */
    requestConfidenceCondition: 28,
    /** Budget grant for each request kind (thousands of euros). */
    requestGrant: {
      facility_funding: 30,
      wage_budget: 25,
      transfer_budget: 35,
      youth_investment: 20,
    } as Record<string, number>,
    /** Maximum active promises at the same time. */
    maxActivePromises: 2,
    /** Board confidence change for keeping or failing a promise. */
    promiseKeptConfidence: 5,
    promiseFailedConfidence: -8,
    /** Young-player promise: matches needed and maximum age counted as young. */
    promiseYoungMatches: 5,
    promiseYoungMaxAge: 23,
    /** Fan-growth promise: membership growth needed by the end of the season. */
    promiseFanGrowth: 0.1,
  },
  growth: {
    weeklyTrainChance: 0.16,
    weeklyAgeFactorNarrow: 1.5,
    weeklyAgeFactorPrime: 1,
    weeklyAgeFactorVeteran: 0.4,
    weeklyDeclineFromAge: 32,
    weeklyDeclineChance: 0.05,
    balancedFocusMultiplier: 1.1,
    youthFocusMultiplier: 2,
    youthFocusMaxAge: 23,
    seasonDevelopRate: 0.16,
    seasonAgeFactorYoung: 1.6,
    seasonAgeFactorPrime: 1,
    seasonAgeFactorVeteran: 0.45,
    retireAge: 36,
  },
  rivalries: {
    /** Extra home attendance for a derby (0.12 = +12%). */
    attendanceBonus: 0.12,
    /** Extra gate income for a derby (0.08 = +8%). */
    gateBonus: 0.08,
    /** Combined cup/continental + derby attendance bonus cap (same as the cup bonus). */
    maxSpecialAttendanceBonus: 0.25,
    /** Combined special gate bonus cap. */
    maxSpecialGateBonus: 0.1,
    /** Extra morale for the winning players in a derby. */
    moraleWinBonus: 1,
    /** Extra morale drop for the losing players in a derby. */
    moraleLossDrop: 1,
  },
  staff: {
    /** Weekly wage by rating (thousands of euros per round). */
    wageByRating: { 1: 1, 2: 2, 3: 3.5, 4: 5.5, 5: 8 } as Record<number, number>,
    /** Training chance bonus per assistant coach rating point. */
    assistantTrainingPerRating: 0.03,
    /** Extra fitness recovery per physio rating point. */
    physioRecoveryPerRating: 0.4,
    /** Injury risk reduction per physio rating point. */
    physioInjuryReductionPerRating: 0.04,
    /** Scouting accuracy points per scout rating point. */
    scoutAccuracyPerRating: 0.6,
  },
  transfers: {
    /** Pre-season window is open through this round. */
    preseasonThroughRound: 2,
    /** Number of rounds the mid-season window stays open. */
    midseasonWindowRounds: 2,
    /** AI ask price multiplier on player value. */
    askMultiplier: 1.25,
    /** Offers below this fraction of the ask price are declined instead of countered. */
    counterMinFractionOfAsk: 0.75,
    /** Sell-on percentage for the old club on a later sale. */
    sellOnPercent: 10,
    /** Number of AI-to-AI transfers per window. */
    aiTransfersPerWindow: 3,
    /** Budget AI clubs keep free before they buy. */
    aiBuyerBudgetBuffer: 40,
    /** Loan wage share options (percent paid by the borrower). */
    loanWageShareOptions: [50, 75, 100],
    loanMinWageShare: 50,
    loanMaxMinutes: 1200,
    /** Default minimum minutes promise for a new loan. */
    loanMinMinutes: 240,
    /** Compensation paid by the borrower when the minutes promise is missed. */
    loanBreachPenalty: 5,
    /** Maximum incoming loans at one club per season. */
    maxIncomingLoans: 2,
  },
  academy: {
    maxLevel: 5,
    /** Season cost per level above 1 (thousands of euros). */
    seasonCostPerLevel: 1.5,
    /** Cost to upgrade from level N to N+1 (thousands of euros). */
    upgradeCosts: { 1: 15, 2: 25, 3: 40, 4: 60 } as Record<number, number>,
    /** Cost of one scouting run (thousands of euros). */
    scoutCost: 1,
    /** Number of candidates in a scouting report. */
    scoutProspects: 3,
    /** Potential error range (+/-) by academy level (index 0 = level 1). */
    scoutUncertaintyByLevel: [12, 9, 6, 4, 2],
    youthMatchMaxAge: 23,
    youthMatchMinPlayers: 4,
    /** Chance per eligible player of an attribute gain from a youth match. */
    youthMatchTrainChance: 0.3,
    youthMatchLevelBonus: 0.06,
  },
  traits: {
    /** Chance a player gets a second trait. */
    secondTraitChance: 0.35,
    /** Relative weights for the rarity of each trait. */
    weights: {
      leader: 10,
      hothead: 16,
      set_piece_specialist: 13,
      injury_prone: 16,
      mentor: 11,
    } as Record<string, number>,
    /** Extra morale per round for every fit player in a club with a leader. */
    leaderMoraleBonus: 1,
    /** Renewal wage demand multiplier for a leader. */
    leaderWageMultiplier: 0.95,
    /** Extra foul risk for a hothead defender (0.35 = +35%). */
    hotheadFoulRisk: 0.35,
    /** Extra penalty/free-pass probability for a set-piece specialist. */
    setPieceBonus: 0.06,
    /** Extra injury risk for an injury-prone player (0.6 = +60%). */
    injuryProneRisk: 0.6,
    /** Extra training/development for young players with a mentor (0.3 = +30%). */
    mentorGrowthBonus: 0.3,
  },
  manager: {
    /** Starting reputation = base + club tier * perTier (0-100). */
    startReputationBase: 25,
    startReputationPerTier: 3,
    /** Reputation change for a match result. */
    reputationWin: 0.4,
    reputationDraw: 0.1,
    reputationLoss: -0.2,
    /** Reputation gain for meeting targets, trophies and promotion. */
    reputationLeagueTargetMet: 4,
    reputationCupTargetMet: 2,
    reputationLeagueTitle: 6,
    reputationCupWin: 4,
    reputationSuperCupWin: 2,
    reputationContinentalWin: 10,
    reputationPromotion: 3,
    /** Reputation needed for a job = base + career rank of the class * perRank. */
    offerReputationBase: 15,
    offerReputationPerRank: 7,
    maxJobOffers: 2,
  },
  morale: {
    /** Morale range (0-100, 50 = neutral). */
    min: 15,
    max: 98,
    /** Morale change for a win, a draw and a loss. */
    winGain: 3,
    drawGain: 1,
    lossDrop: 3,
    /** Playing this many minutes in a match adds morale. */
    playingTimeMinutes: 15,
    playingTimeBonus: 2,
    /** Good players (rating at or above this) lose morale when they sit on the bench. */
    benchGoodRating: 62,
    benchGoodDrop: 2,
    /** Other bench players recover a little morale each round. */
    benchRecovery: 1,
    /** After this many losses in a row, a loss costs extra morale. */
    lossStreakThreshold: 3,
    lossStreakExtraDrop: 2,
    /** Below this morale a player is unhappy: form and training drop, contract talks get harder. */
    lowThreshold: 35,
    lowFormPenalty: 1,
    lowTrainingMultiplier: 0.7,
    lowWageMultiplier: 1.15,
  },
  contracts: {
    /** Initial contract length in seasons for new players (min and max, inclusive). */
    initialMinYears: 2,
    initialMaxYears: 4,
    /** Contract length offered on renewal, in seasons. */
    renewalYears: 3,
    /** Wage multiplier a player asks for after a strong season. */
    strongSeasonWageMultiplier: 1.25,
    /** Wage multiplier a player asks for after a normal season. */
    normalWageMultiplier: 1.05,
    /** Chance an AI club renews an expiring player instead of releasing them. */
    aiRenewChance: 0.8,
    /** AI clubs never release an expiring player when the gender group is this small or smaller. */
    aiReleaseMinSquadPerGender: 7,
    /** Matches a player needs for a season to count as a strong season. */
    strongSeasonMinMatches: 8,
    /** Average match rating that counts as a strong season. */
    strongSeasonMinRating: 6.8,
    /** Goals that count as a strong season. */
    strongSeasonMinGoals: 10,
  },
  injuries: {
    riskLowFitness: 0.055,
    riskMidFitness: 0.022,
    riskOkFitness: 0.008,
    lowFitnessBelow: 55,
    midFitnessBelow: 70,
    fitnessFocusMultiplier: 0.6,
    restRecovery: 24,
    fitnessFocusRecovery: 30,
    minMatches: 1,
    maxMatches: 2,
  },
} as const;

export interface DifficultyOption {
  id: DifficultyId;
  label: string;
  description: string;
  /** Multiplies the starting budget of every club. */
  budgetMultiplier: number;
  /** Added to the board's expected finish. Positive = easier target. */
  targetShift: number;
}

export const DIFFICULTIES: readonly DifficultyOption[] = [
  {
    id: 'easy',
    label: 'Easy',
    description: 'More starting money. The board accepts a lower league finish.',
    budgetMultiplier: 1.25,
    targetShift: 2,
  },
  {
    id: 'normal',
    label: 'Normal',
    description: 'Standard starting money and board target.',
    budgetMultiplier: 1,
    targetShift: 0,
  },
  {
    id: 'hard',
    label: 'Hard',
    description: 'Less starting money. The board expects a higher league finish.',
    budgetMultiplier: 0.8,
    targetShift: -1,
  },
];

export function getDifficulty(id: DifficultyId | undefined): DifficultyOption {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1]!;
}

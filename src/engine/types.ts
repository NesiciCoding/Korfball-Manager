import type { ClassId } from './season/pyramid/structure';
import type { TieSpec } from './season/pyramid/playoffs';
import type { PyramidTeam } from './season/pyramid/transitions';
import type { NameCultureId } from './generator/names/types';

export type Gender = 'F' | 'M';

export type DifficultyId = 'easy' | 'normal' | 'hard';

export type VakId = 'vak1' | 'vak2';

export type ZoneSide = 'left' | 'right';

export type PlayerRole = 'shooter' | 'rebounder' | 'playmaker' | 'allrounder';

export type AttackStyle = 'static' | 'dynamic' | 'one_sided';

export type DefenseStyle = 'standard' | 'front' | 'zone_switch';

export type TrainingFocus = 'balanced' | 'attack' | 'defense' | 'fitness' | 'youth';

export type FreePassPlay =
  | 'fake_and_shoot'
  | 'backdoor_split'
  | 'screen_pop'
  | 'corner_overload';

export type MatchPhase =
  | 'open_play'
  | 'transition'
  | 'free_pass'
  | 'penalty'
  | 'restart_center'
  | 'timeout'
  | 'halftime'
  | 'overtime'
  | 'finished';

export interface PlayerAttributes {
  /** Accuracy on mid- and long-range shots (1-100). */
  shooting: number;
  /** Calmness on penalties, free passes, and late-clock shots (1-100). */
  composure: number;
  /** Off-ball cutting, screening, and losing a marker (1-100). */
  cutting: number;
  /** Timing, weight, and accuracy of passes and feeds (1-100). */
  passing: number;
  /** Ability to stay close, contest shots, and prevent free shots (1-100). */
  marking: number;
  /** Anticipation for front-defense steals and pass interceptions (1-100). */
  stealing: number;
  /** Box-out, timing, height proxy, and aerial control under the korf (1-100). */
  rebounding: number;
  /** Physical endurance across 2x25m halves (1-100). */
  stamina: number;
  /** Sprint speed and recovery acceleration on transitions/cuts (1-100). */
  pace: number;
  /** Synergy, screen reading, and decision-making in a 4-player vak (1-100). */
  teamwork: number;
}

export type PlayerTrait =
  | 'leader'
  | 'hothead'
  | 'set_piece_specialist'
  | 'injury_prone'
  | 'mentor';

export interface Player {
  id: string;
  firstName: string;
  lastName: string;
  gender: Gender;
  age: number;
  /** Height in cm — modestly informs reach (defended shot / rebounding). */
  heightCm: number;
  preferredRole: PlayerRole;
  attributes: PlayerAttributes;
  /** Hidden or displayed development ceiling (1-100). */
  potential: number;
  /** Current match-readiness fitness (0-100). */
  fitness: number;
  /** Recent form modifier (0-100, 50 = neutral). */
  form: number;
  /** Morale (0-100, 50 = neutral). */
  morale: number;
  /** Remaining matches sidelined by injury (0 = healthy). */
  injuryMatches: number;
  /** Season number in which the contract ends (the player is free after that season). */
  contractEnd?: number;
  /** Agreed wage (thousands of euros per round). Overrides the wage formula when set. */
  wage?: number;
  /** Personal training focus. When unset, the player follows the club focus. */
  trainingFocus?: TrainingFocus;
  /** Personality traits (one or two per player). */
  traits?: PlayerTrait[];
  /** Sell-on clauses from earlier sales: old clubs get a cut of the next fee. */
  sellOnClauses?: SellOnClause[];
}

export interface YouthProspect {
  player: Player;
  /** Low end of the scouted potential range. */
  potentialMin: number;
  /** High end of the scouted potential range. */
  potentialMax: number;
}

export interface SellOnClause {
  /** Club that receives a percentage of the next sale. */
  clubId: string;
  /** Percentage of the transfer fee (0-50). */
  percent: number;
}

export type TransferWindowId = 'preseason' | 'midseason' | 'closed';

export interface TransferWindowState {
  id: TransferWindowId;
  label: string;
  open: boolean;
  description: string;
  closesAfterRound?: number;
}

export interface TransferNegotiation {
  id: string;
  playerId: string;
  playerName: string;
  fromClubId: string;
  toClubId: string;
  offerFee: number;
  counterFee?: number;
  status: 'pending' | 'countered' | 'accepted' | 'declined';
  seasonNumber: number;
  round: number;
  message: string;
}

export interface LoanDeal {
  id: string;
  playerId: string;
  playerName: string;
  ownerClubId: string;
  borrowerClubId: string;
  seasonNumber: number;
  /** Percentage of the player wage paid by the borrower. */
  wageSharePct: number;
  /** Minimum match minutes promised by the borrower. */
  minMinutes: number;
  /** Minutes played for the borrower so far. */
  minutesPlayed: number;
  /** Wage before the loan, restored when the player returns. */
  originalWage?: number;
}

export interface AiTransferRecord {
  playerId: string;
  playerName: string;
  fromClubId: string;
  toClubId: string;
  fee: number;
}

export type StaffRoleId = 'assistant' | 'physio' | 'scout' | 'youth_trainer';

export interface StaffMember {
  id: string;
  role: StaffRoleId;
  name: string;
  /** Rating 1-5. */
  rating: number;
  /** Wage in thousands of euros per round. */
  weeklyWage: number;
}

export interface StaffCandidate extends StaffMember {
  role: StaffRoleId;
}

export interface ClubIdentity {
  primaryColor: string;
  secondaryColor: string;
  city: string;
  arena: string;
  founded: number;
  /** Short 3-letter scoreboard code. */
  code: string;
}

export type VenueTenure = 'rental' | 'lease' | 'owned';
export type MaintenanceLevel = 'low' | 'normal' | 'high';
export type Weather = 'dry' | 'rain' | 'cold';
export type VenuePartId =
  | 'stands' | 'roof' | 'lights' | 'scoreboard' | 'floor' | 'recovery' | 'gym' | 'hospitality' | 'changingRooms' | 'access'
  | 'surface' | 'drainage' | 'floodlights' | 'korfs' | 'fieldStand' | 'fieldChanging' | 'storage'
  | 'trainingHall' | 'extraFields' | 'physioCentre' | 'skyboxes' | 'mediaLab' | 'solar';

/** Hall and field of a club. The hall level itself is Club.facilityLevel. */
export interface VenueState {
  hallTenure: VenueTenure;
  /** 'shared' is a ground used together with a neighbouring club. */
  fieldTenure: 'rental' | 'shared' | 'owned';
  /** 0-100. */
  hallCondition: number;
  fieldCondition: number;
  /** Upgrade tier per part (missing = 0). */
  parts: Partial<Record<VenuePartId, number>>;
  maintenance: MaintenanceLevel;
  /** Set while the own hall is being built. It opens next season. */
  building?: 'ownHall';
  loan?: { payment: number; roundsLeft: number };
  /** Total money spent on venue upgrades (thousands of euros). */
  invested: number;
}

export interface FanState {
  members: number;
  /** 0-100, 50 = neutral. */
  mood: number;
  shopLevel: number;
  lastEvent?: { season: number; round: number };
}

export type MatchPreparation = 'normal' | 'scouting' | 'set_pieces' | 'rest';

export type CoachingStyleId = 'balanced' | 'youth' | 'attack' | 'defense';

export interface Club {
  id: string;
  name: string;
  identity: ClubIdentity;
  /** Club strength tier used by worldGen (1 = underdog .. 5 = title contender). */
  tier: number;
  /**
   * Level of the team for money matters: 1 = Korfbal League, 2 = Korfbal League 2,
   * up to 7 = 3e klasse, and 8 = reserve and youth teams.
   */
  division: number;
  /** Pyramid class the team plays in this season (not set for international guests). */
  classId?: ClassId;
  roster: Player[];
  defaultTactics: TeamTactics;
  /** Club funds in thousands of euros (used for transfers). */
  budget?: number;
  /** Current weekly training focus. */
  /** Academy level (1-5). Higher levels cost money each season and improve youth intake. */
  academyLevel?: number;
  /** Non-playing staff members (one per role). */
  staff?: StaffMember[];
  /** Local rival club id for derby matches. */
  rivalClubId?: string;
  trainingFocus?: TrainingFocus;
  /** Facility level (1-5). Higher levels add home match income. */
  facilityLevel?: number;
  /** Hall and field upgrades and ownership. */
  venue?: VenueState;
  /** Practised attack and defense styles, 0-100 per style. */
  familiarity?: Record<string, number>;
  /** Weekly match preparation; stays until changed. */
  preparation?: MatchPreparation;
  /** Coaching style of the manager, set on the club they manage. */
  coachingStyle?: CoachingStyleId;
  /** Members and fan mood. */
  fans?: FanState;
  /** Home country of an international guest club (domestic clubs leave this unset). */
  country?: string;
  /** Consecutive losses in the current run (reset by a win or draw). */
  lossStreak?: number;
  /** Home name culture for players generated for this club. */
  culture?: NameCultureId;
  /** Ticket price setting for home matches. */
  ticketPriceId?: 'low' | 'standard' | 'high';
  /** Sponsor deals signed by the club for the current season. */
  sponsorDeals?: Array<{
    seasonNumber: number;
    slot: 'main' | 'shirt' | 'naming';
    sponsorName: string;
    basePerRound: number;
    target: { kind: 'league_position' | 'cup_round'; value: number; label: string };
    bonus: number;
    penalty: number;
  }>;
}

export interface VakLineup {
  playerIds: [string, string, string, string];
  roles: Record<string, PlayerRole>;
}

export interface TacticalSliders {
  /** 0 = patient full-clock possessions, 100 = rapid early shots. */
  tempo: number;
  /** 0 = only high-percentage free shots, 100 = willing to take tight looks. */
  shootingAggression: number;
  /** 0 = passive conserve-energy defense, 100 = aggressive ball pressure. */
  pressIntensity: number;
  /** 0 = conservative ball security, 100 = ambitious tight-window feeds. */
  riskTolerance: number;
}

export interface VakTactics {
  attackStyle: AttackStyle;
  defenseStyle: DefenseStyle;
  preferredFreePass: FreePassPlay;
  /** Designed plays this vak runs, at most three. */
  plays?: Array<{ id: string; weight: number }>;
}

/** A position relative to the korf: metres towards the centre line, and sideways. */
export interface PlaySpot {
  towards: number;
  side: number;
}

export interface PlayStep {
  spots: [PlaySpot, PlaySpot, PlaySpot, PlaySpot];
  /** Slot of the ball carrier. */
  ball: number;
}

export interface Play {
  id: string;
  name: string;
  steps: PlayStep[];
}

export interface PlayMatchStats {
  id: string;
  name: string;
  called: number;
  freeShots: number;
  goals: number;
}

export interface TeamTactics {
  vak1: VakLineup;
  vak2: VakLineup;
  vakTactics: Record<VakId, VakTactics>;
  sliders: TacticalSliders;
  /**
   * Optional explicit individual defensive matchups: defenderId -> opponentAttackerId.
   * Same-gender & matching vak enforced by validation; simulator falls back automatically
   * for any unassigned defender.
   */
  matchups: Record<string, string>;
  /** Designed plays. Missing in older saves. */
  playbook?: Play[];
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface SpatialPlayerState {
  playerId: string;
  team: 'home' | 'away';
  vak: VakId;
  gender: Gender;
  role: PlayerRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Remaining in-match energy (0-100). */
  stamina: number;
  onCourt: boolean;
}

export interface BallFlight {
  type: 'pass' | 'shot' | 'rebound_bounce';
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number; // 0..1
  duration: number; // seconds
}

export interface BallState {
  x: number;
  y: number;
  holderId: string | null;
  possessionTeam: 'home' | 'away';
  shotClock: number;
  flight: BallFlight | null;
}

export interface MatchFrame {
  second: number;
  half: 1 | 2 | 3; // 3 = golden-goal overtime
  phase: MatchPhase;
  homeGoals: number;
  awayGoals: number;
  homeAttackVak: VakId;
  awayAttackVak: VakId;
  attackingTeam: 'home' | 'away';
  activeZone: ZoneSide;
  shotClock: number;
  /** Remaining seconds of a 1-minute timeout stoppage (0 when not in timeout). */
  timeoutRemaining: number;
  ball: { x: number; y: number; holderId: string | null; flight: BallFlight | null };
  players: Array<{
    id: string;
    team: 'home' | 'away';
    vak: VakId;
    x: number;
    y: number;
    stamina: number;
  }>;
}

export type MatchEventType =
  | 'throw_off'
  | 'goal'
  | 'shot_missed'
  | 'defended_shot'
  | 'shot_clock_violation'
  | 'pass'
  | 'steal'
  | 'turnover'
  | 'offensive_rebound'
  | 'defensive_rebound'
  | 'foul'
  | 'free_pass'
  | 'free_pass_play'
  | 'penalty_awarded'
  | 'penalty_scored'
  | 'penalty_missed'
  | 'vak_swap'
  | 'substitution'
  | 'timeout'
  | 'timeout_end'
  | 'halftime'
  | 'overtime_start'
  | 'fulltime';

export interface MatchEvent {
  second: number;
  half: 1 | 2 | 3;
  type: MatchEventType;
  team?: 'home' | 'away';
  playerId?: string;
  secondaryPlayerId?: string;
  vak?: VakId;
  location?: Vec2;
  shotDistance?: number;
  wasFreeShot?: boolean;
  freePassPlay?: FreePassPlay;
  homeGoals: number;
  awayGoals: number;
  text: string;
}

export interface PlayerMatchStats {
  playerId: string;
  team: 'home' | 'away';
  gender: Gender;
  startingVak: VakId;
  secondsPlayed: number;
  goals: number;
  shotsAttempted: number;
  shotsOnTarget: number;
  freeShotsAttempted: number;
  freeShotsScored: number;
  penaltiesAttempted: number;
  penaltiesScored: number;
  freePassGoals: number;
  assists: number;
  passesCompleted: number;
  passesAttempted: number;
  offensiveRebounds: number;
  defensiveRebounds: number;
  turnovers: number;
  steals: number;
  forcedDefendedShots: number;
  foulsCommitted: number;
  foulsWon: number;
  matchRating: number; // 1.0 - 10.0
}

export interface TeamMatchStats {
  goals: number;
  shotsAttempted: number;
  freeShotsAttempted: number;
  freeShotsScored: number;
  contestedShotsAttempted: number;
  contestedShotsScored: number;
  penaltiesAwarded: number;
  penaltiesScored: number;
  freePassesAwarded: number;
  freePassGoals: number;
  defendedShotViolations: number;
  shotClockViolations: number;
  passesAttempted: number;
  passesCompleted: number;
  offensiveRebounds: number;
  defensiveRebounds: number;
  turnovers: number;
  steals: number;
  foulsCommitted: number;
  substitutionsUsed: number;
  timeoutsUsed: number;
  possessionSeconds: number;
  vakAttackGoals: Record<VakId, number>;
  vakDefenseConceded: Record<VakId, number>;
}

export interface SubstitutionRequest {
  team: 'home' | 'away';
  vak: VakId;
  outPlayerId: string;
  inPlayerId: string;
  role?: PlayerRole;
}

export interface MatchOptions {
  seed: number;
  /** Knockout match: tied score at 50:00 triggers golden-goal overtime. */
  allowDraw?: boolean;
  /** Store second-by-second spatial frames for 2D Canvas playback. */
  recordFrames?: boolean;
  /** Emit detailed pass events in the event log (off by default to keep logs crisp). */
  logPasses?: boolean;
  /** Optional home-court advantage multiplier (default from constants). */
  homeAdvantage?: number;
  /** Enable automatic fatigue/tactical substitutions by team AI (default true). */
  autoSubsHome?: boolean;
  autoSubsAway?: boolean;
  /** Play testing: opponents do not learn to read a repeated play. */
  testingPlays?: boolean;
  /** Set for a match on the outdoor field; hall matches leave it out. */
  weather?: Weather;
}

export interface MatchResult {
  seed: number;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  wentToOvertime: boolean;
  durationSeconds: number;
  vakSwaps: number;
  teamStats: {
    home: TeamMatchStats;
    away: TeamMatchStats;
  };
  playerStats: Record<string, PlayerMatchStats>;
  playStats?: { home: PlayMatchStats[]; away: PlayMatchStats[] };
  events: MatchEvent[];
  frames: MatchFrame[];
}

export type CompetitionStage =
  | 'regular'
  | 'playoff_semi'
  | 'playoff_final'
  | 'cup'
  | 'continental_cup'
  | 'supercup'
  | 'promotion_playoff';

export interface Fixture {
  id: string;
  round: number;
  stage: CompetitionStage;
  homeClubId: string;
  awayClubId: string;
  /** Optional leg number for multi-leg playoffs or bracket slot label. */
  label?: string;
  played: boolean;
  result?: {
    homeGoals: number;
    awayGoals: number;
    wentToOvertime: boolean;
    seed: number;
  };
}

export interface StandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: Array<'W' | 'D' | 'L'>;
}


export interface SeasonSchedule {
  seasonNumber: number;
  totalRegularRounds: number;
  fixtures: Fixture[];
}

export type CompetitionKind = 'league' | 'cup';

/**
 * The league competition: a double round-robin season with Top-4 playoffs.
 * All league fixtures live inside this competition's schedule.
 */
export interface LeagueCompetition {
  id: string;
  name: string;
  kind: 'league';
  /** Money level of the class, see Club.division. */
  division: number;
  /** Pyramid class and poule index of this competition. */
  classId: ClassId;
  poule: number;
  seasonNumber: number;
  schedule: SeasonSchedule;
}

/** One knockout round of a cup. */
export interface CupRound {
  /** Cup round number, starting at 1. */
  round: number;
  /** Display name, for example "Quarter-final" or "Final". */
  name: string;
  /** League round in which this cup round is played. */
  leagueRound: number;
  fixtures: Fixture[];
}

export interface CupStage {
  /** Total number of cup rounds in the bracket. */
  totalRounds: number;
  /** Rounds that are already drawn. A new round is added when the round before ends. */
  rounds: CupRound[];
  /** Clubs that skip the first cup round (byes). */
  byes: string[];
  /** True when round 1 is a play-in round (the club count is not a power of two). */
  playInRound?: boolean;
  /** Rounds whose winner prize money has already been paid. */
  paidRounds?: number[];
  winnerClubId?: string;
  /** True once the cup prize money has been paid to the finalists. */
  winnerPrizePaid?: boolean;
}

/**
 * A knockout cup competition. Each cup round is played inside a league round,
 * so the league calendar does not change.
 */
export interface CupCompetition {
  id: string;
  name: string;
  kind: 'cup';
  seasonNumber: number;
  cup: CupStage;
}

/**
 * The Continental Cup: a knockout cup for the best domestic clubs and guest
 * clubs from other countries. Each round is played inside a league round.
 */
export interface ContinentalCupCompetition {
  id: string;
  name: string;
  kind: 'continental_cup';
  seasonNumber: number;
  cup: CupStage;
}

/**
 * The season opener between the league champion and the cup winner.
 * It is played before league round 1.
 */
export interface SuperCupCompetition {
  id: string;
  name: string;
  kind: 'supercup';
  seasonNumber: number;
  fixture: Fixture;
}

/**
 * The season-ending promotion play-off between the third-last club of the
 * higher division (home) and the highest club below the automatic promotion
 * spots of the lower division (away). The away club goes up when it wins.
 */
export interface PlayoffTie {
  spec: TieSpec;
  highId?: string;
  lowId?: string;
  /** Matches of the series, added one at a time. */
  fixtures: Fixture[];
  winnerId?: string;
}

/** Title and promotion play-offs of the managed team's class. */
export interface PlayoffsCompetition {
  id: string;
  name: string;
  kind: 'playoffs';
  seasonNumber: number;
  ties: PlayoffTie[];
}

/** One competition in the world (league, cup, continental cup, super cup or promotion play-off). */
export type Competition =
  | LeagueCompetition
  | CupCompetition
  | ContinentalCupCompetition
  | SuperCupCompetition
  | PlayoffsCompetition;

export interface LeagueWorld {
  name: string;
  seasonNumber: number;
  seed: number;
  clubs: Club[];
  /** Guest clubs from other countries that play in the Continental Cup. */
  internationalClubs?: Club[];
  competitions: Competition[];
  /** Every team of the indoor pyramid. Only the teams in `clubs` have a squad. */
  pyramid: PyramidWorld;
  /** Full squads of the other teams of the managed team's club. */
  affiliates?: Club[];
}

export interface PyramidWorld {
  season: number;
  teams: PyramidTeam[];
  /** Team ids per class and poule. */
  poules: Record<ClassId, string[][]>;
}

export interface SeasonAward {
  key: string;
  label: string;
  playerId: string;
  clubId: string;
  detail: string;
  /** Player and club names at the time of the award, kept for history. */
  playerName?: string;
  clubName?: string;
}

export interface SeasonHistoryEntry {
  seasonNumber: number;
  championClubId: string;
  runnerUpClubId?: string;
  awards: SeasonAward[];
  standings: Array<{ clubId: string; position: number; points: number }>;
  /** Board target for the managed club that season (league finish position). */
  boardTargetPosition?: number;
  /** True when the managed club finished at or above its board target. */
  boardTargetMet?: boolean;
  /** Final league position of the managed club that season. */
  managedPosition?: number;
  /** Prize money (thousands of euros) paid to the managed club. */
  managedPrize?: number;
  /** Winner of the national cup that season. */
  cupWinnerClubId?: string;
  /** Runner-up of the national cup that season. */
  cupRunnerUpClubId?: string;
  /** Winner of the Super Cup that opened that season. */
  superCupWinnerClubId?: string;
  /** Winner of the Continental Cup that season. */
  continentalCupWinnerClubId?: string;
  /** Runner-up of the Continental Cup that season. */
  continentalCupRunnerUpClubId?: string;
  /** Top scorers of that season (goals in all competitions), kept for records. */
  topScorers?: Array<{ playerId: string; playerName: string; clubName: string; goals: number }>;
  /** Board confidence of the managed club after that season (0-100). */
  boardConfidence?: number;
  /** Sponsor bonus (thousands of euros) paid to the managed club for its cup target. */
  managedSponsorBonus?: number;
  /** Champion and runner-up of every division that season. */
  divisionResults?: Array<{ division: number; championClubId: string; runnerUpClubId?: string }>;
  /** Final tables of every division that season. */
  tables?: Array<{ division: number; standings: Array<{ clubId: string; position: number; points: number }> }>;
  /** Clubs promoted at the end of that season. */
  promotedClubIds?: string[];
  /** Clubs relegated at the end of that season. */
  relegatedClubIds?: string[];
  /** Cup round the board expected the managed club to reach. */
  boardCupTargetRound?: number;
  /** True when the managed club reached the board cup target. */
  boardCupTargetMet?: boolean;
  /** Board bonus (negative = cut) paid to the managed club after the season. */
  managedBoardBonus?: number;
  /** Division the managed club played in that season. */
  managedDivision?: number;
  /** Club managed in that season (for club history after a job move). */
  managedClubId?: string;
  /** League points of the managed club that season. */
  managedPoints?: number;
  /** Top league scorer of the managed club that season. */
  managedTopScorer?: { playerId: string; playerName: string; goals: number };
  /** True when the managed club won promotion that season. */
  managedPromoted?: boolean;
  /** True when the managed club was relegated that season. */
  managedRelegated?: boolean;
  /** Sponsor deal target results for the managed club that season. */
  managedSponsorDeals?: Array<{
    slot: string;
    sponsorName: string;
    label: string;
    met: boolean;
    amount: number;
  }>;
  /** Net sponsor deal bonus (bonuses minus cuts) paid to the managed club. */
  managedSponsorDealNet?: number;
}

export interface TransferListing {
  player: Player;
  price: number;
}

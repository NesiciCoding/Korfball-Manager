import type {
  BoardPromise,
  BoardRequestRecord,
  Competition,
  DifficultyId,
  InjuryReport,
  JobOffer,
  LeagueWorld,
  ManagerCareerRecord,
  MatchEvent,
  PlayerAttributes,
  PlayerMatchStats,
  SeasonHistoryEntry,
  SeasonSchedule,
  TeamMatchStats,
  TrainingGain,
  TransferListing,
  YouthProspect,
  ReserveReport,
  LoanDeal,
  TransferNegotiation,
} from '../engine';
import type { RoundConditions } from '../engine';
import type { ClubLegend, CoachingStyleId, PlayerLegacy } from '../engine';
import type { PlayerRole, SquadViewId } from '../engine';
import {
  buildDefaultTactics,
  CLUB_TEMPLATES,
  computeRivalPairs,
  createFans,
  createVenue,
  TUNING,
  createClubRoster,
  createManagerCareer,
  defaultBudgetForTier,
  divisionCompetitionId,
  generateContinentalCup,
  generateCup,
  generateInternationalClubs,
  generateDoubleRoundRobin,
  generateTransferMarket,
  getBoardCupTarget,
  getLeagueCompetitions,
  leagueFixturePrefix,
  LEAGUE_DEFAULTS,
  listCompetitionFixtures,
  payCupPrize,
  SECOND_DIVISION_NAME,
  SeededRng,
  selectContinentalParticipants,
} from '../engine';

export const SAVE_VERSION = 18;

/** First-week guide progress for a new career. */
export interface OnboardingState {
  squadViewed: boolean;
  tacticsSaved: boolean;
  firstMatchPlayed: boolean;
}

/** Short summary of the last completed round, shown on the Dashboard. */
export interface RoundReview {
  seasonNumber: number;
  round: number;
  /** True when the round contains league playoff fixtures. */
  isPlayoff: boolean;
  /** Name of the cup round when the last match was a cup match. */
  cupRound?: string;
  /** True when the last match was the Super Cup. */
  isSuperCup?: boolean;
  /** Cup prize money won by the managed club in this round (thousands of euros). */
  cupPrizeWon?: number;
  results: Array<{ homeClubId: string; awayClubId: string; homeGoals: number; awayGoals: number }>;
  /** New injuries at the managed club. */
  injuries: InjuryReport[];
  /** Attribute changes at the managed club. */
  trainingGains: TrainingGain[];
  /** Wages paid by the managed club for this round (thousands of euros). */
  wagesPaid: number;
  budgetAfter: number;
  boardTargetPosition: number;
  /** Home attendance at the managed club's home match this round (0 when away). */
  attendance?: number;
  /** Ticket income from the managed club's home match (thousands of euros). */
  gateIncome?: number;
  /** Sponsor income for the managed club this round (thousands of euros). */
  sponsorIncome?: number;
  /** Board promise results when the last round decided the season. */
  promiseResults?: string[];
  /** Match income (home/away) for the managed club this round (thousands of euros). */
  matchIncome?: number;
  /** Facility upkeep paid by the managed club this round (thousands of euros). */
  upkeep?: number;
  /** What the venue and the weather did to the squad this round. */
  conditions?: RoundConditions;
  /** Sponsor deal target results when the last round decided the season. */
  sponsorDealResults?: Array<{
    slot: string;
    sponsorName: string;
    label: string;
    met: boolean;
    amount: number;
  }>;
  /** Net sponsor deal bonus (bonuses minus cuts) for the managed club. */
  sponsorDealNet?: number;
  /** Hospitality income minus hall hire fees this round (thousands of euros). */
  venueIncome?: number;
  /** Merchandise income this round (thousands of euros). */
  merchIncome?: number;
  /** Staff wages paid by the managed club for this round (thousands of euros). */
  staffWages?: number;
  /** True when the managed club played a derby this round. */
  isDerby?: boolean;
}

/**
 * Adds the second match of a round (league after a cup tie) to the report of the first,
 * so money, results and injuries of the whole round stay visible.
 */
export function mergeRoundReview(previous: RoundReview | undefined, next: RoundReview): RoundReview {
  if (!previous || previous.seasonNumber !== next.seasonNumber || previous.round !== next.round) return next;
  const sum = (a?: number, b?: number) =>
    a === undefined && b === undefined ? undefined : Math.round(((a ?? 0) + (b ?? 0)) * 10) / 10;
  const seen = new Set(next.results.map((r) => `${r.homeClubId}:${r.awayClubId}`));
  return {
    ...next,
    cupRound: next.cupRound ?? previous.cupRound,
    cupPrizeWon: sum(previous.cupPrizeWon, next.cupPrizeWon),
    results: [...previous.results.filter((r) => !seen.has(`${r.homeClubId}:${r.awayClubId}`)), ...next.results],
    injuries: [...previous.injuries, ...next.injuries],
    trainingGains: [...previous.trainingGains, ...next.trainingGains],
    wagesPaid: sum(previous.wagesPaid, next.wagesPaid) ?? 0,
    attendance: next.attendance ?? previous.attendance,
    gateIncome: sum(previous.gateIncome, next.gateIncome),
    sponsorIncome: sum(previous.sponsorIncome, next.sponsorIncome),
    matchIncome: sum(previous.matchIncome, next.matchIncome),
    upkeep: sum(previous.upkeep, next.upkeep),
    conditions: next.conditions ?? previous.conditions,
    venueIncome: sum(previous.venueIncome, next.venueIncome),
    merchIncome: sum(previous.merchIncome, next.merchIncome),
    staffWages: sum(previous.staffWages, next.staffWages),
  };
}

export type ThemeId = 'arena' | 'tactical' | 'editorial';
export type DensityMode = 'compact' | 'comfortable';

export interface DashboardWidgets {
  nextFixture: boolean;
  standingsMini: boolean;
  clubForm: boolean;
  topScorers: boolean;
  tacticsSnapshot: boolean;
  recentResults: boolean;
}

/** A named filter set of the Squad screen. */
export interface SquadSavedView {
  name: string;
  view: SquadViewId;
  search: string;
  gender: 'ALL' | 'F' | 'M';
  role: 'ALL' | PlayerRole;
}

export interface UserSettings {
  squadViews?: SquadSavedView[];
  /** 3D venue detail; low helps older devices. */
  venueQuality?: 'high' | 'low';
  /** How the live match is drawn; 2D unless chosen otherwise. */
  matchView?: '2d' | '3d';
  theme: ThemeId;
  density: DensityMode;
  showGenderSymbols: boolean;
  dashboardWidgets: DashboardWidgets;
}

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'arena',
  density: 'compact',
  showGenderSymbols: true,
  dashboardWidgets: {
    nextFixture: true,
    standingsMini: true,
    clubForm: true,
    topScorers: true,
    tacticsSnapshot: true,
    recentResults: true,
  },
};

export interface PlayerSeasonTotals {
  playerId: string;
  clubId: string;
  matches: number;
  goals: number;
  assists: number;
  rebounds: number;
  steals: number;
  turnovers: number;
  penaltiesScored: number;
  penaltiesAttempted: number;
  ratingSum: number;
}

export interface SavedMatchSummary {
  fixtureId: string;
  round: number;
  stage?: string;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  wentToOvertime: boolean;
  vakSwaps: number;
  playerStats: Record<string, PlayerMatchStats>;
  /** Key match events used for the post-match report timeline. */
  events?: MatchEvent[];
  teamStats?: { home: TeamMatchStats; away: TeamMatchStats };
}

/** Preseason friendlies, winter break and training camp of one season. */
export interface SeasonCalendarState {
  season: number;
  friendlies: Array<{ opponentId: string; goalsFor: number; goalsAgainst: number; injured: string[] }>;
  winterBreakDone?: boolean;
  campDone?: boolean;
}

export interface SaveGameData {
  /** Calendar events of the current season. */
  calendar?: SeasonCalendarState;
  /** Reserve match of the last round for the managed club. */
  reserveReport?: ReserveReport & { season: number; round: number };
  id: string;
  name: string;
  managerName: string;
  managedClubId: string;
  currentRound: number;
  updatedAt: string;
  version: number;
  world: LeagueWorld;
  /** Manager profile. Older saves coach as all-rounders. */
  coachingStyle?: CoachingStyleId;
  /** Keys of press questions already answered. */
  answeredMedia?: string[];
  playerCareers?: Record<string, PlayerLegacy>;
  clubLegends?: ClubLegend[];
  seasonPlayerStats: Record<string, PlayerSeasonTotals>;
  matchSummaries: Record<string, SavedMatchSummary>;
  /** Completed season history (champion, awards, final table, board target). */
  seasonHistory?: SeasonHistoryEntry[];
  /** Current transfer market listings (free agents). */
  transferMarket?: TransferListing[];
  /** Career difficulty chosen at the start screen. */
  difficulty?: DifficultyId;
  /** League finish the board expects from the managed club this season. */
  boardTargetPosition?: number;
  /** Cup round the board expects the managed club to reach this season. */
  boardCupTargetRound?: number;
  /** Board confidence of the managed club (0-100). Low confidence can lead to a sacking. */
  boardConfidence?: number;
  /** True when the board has sacked the manager at the end of a season. */
  sacked?: boolean;
  /** Player attributes at the start of the season, used to show growth. */
  seasonStartAttributes?: Record<string, PlayerAttributes>;
  /** Guide steps for a new career. Old saves have all steps done. */
  onboarding?: OnboardingState;
  /** Summary of the last completed round. */
  roundReview?: RoundReview;
  /** Manager career record and reputation score. */
  managerCareer?: ManagerCareerRecord;
  /** Job offers from bigger clubs at the end of the season. */
  jobOffers?: JobOffer[];
  /** Board support requests made by the manager, with their outcomes. */
  boardRequests?: BoardRequestRecord[];
  /** Promises made to the board and fans. */
  boardPromises?: BoardPromise[];
  /** Season in which the request counter applies. */
  boardRequestsSeason?: number;
  /** Requests used in the current season. */
  boardRequestsUsed?: number;
  /** Scouted youth prospects available to sign. */
  youthProspects?: YouthProspect[];
  /** Season in which the manager last scouted youth prospects. */
  youthScoutSeason?: number;
  /** Key `<season>:<round>` of the last youth match played. */
  youthLastMatchKey?: string;
  /** Transfer negotiations with other clubs. */
  transferNegotiations?: TransferNegotiation[];
  /** Active loan deals. */
  loanDeals?: LoanDeal[];
  /** Key of the last round where AI transfer business was run. */
  lastAiTransferKey?: string;
}

export interface SaveSlotMeta {
  id: string;
  name: string;
  managerName: string;
  managedClubId: string;
  managedClubName: string;
  currentRound: number;
  seasonNumber: number;
  updatedAt: string;
}

const DB_NAME = 'korfball-manager-db';
const DB_VERSION = 1;
const STORE_SAVES = 'saves';
const STORE_SETTINGS = 'settings';
const SETTINGS_KEY = 'user-settings';

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SAVES)) {
        db.createObjectStore(STORE_SAVES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadSettingsFromDb(): Promise<UserSettings> {
  if (!hasIndexedDb()) return { ...DEFAULT_SETTINGS };
  try {
    const db = await openDb();
    return await new Promise<UserSettings>((resolve) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get(SETTINGS_KEY);
      req.onsuccess = () => {
        const stored = req.result as Partial<UserSettings> | undefined;
        resolve({
          ...DEFAULT_SETTINGS,
          ...stored,
          dashboardWidgets: {
            ...DEFAULT_SETTINGS.dashboardWidgets,
            ...(stored?.dashboardWidgets ?? {}),
          },
        });
      };
      req.onerror = () => resolve({ ...DEFAULT_SETTINGS });
    });
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettingsToDb(settings: UserSettings): Promise<void> {
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readwrite');
      tx.objectStore(STORE_SETTINGS).put(settings, SETTINGS_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save settings'));
    });
  } catch {
    // Gracefully ignore storage errors in restricted environments.
  }
}

export async function putSaveGame(save: SaveGameData): Promise<void> {
  if (!hasIndexedDb()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SAVES, 'readwrite');
    tx.objectStore(STORE_SAVES).put(save);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to write save game'));
  });
}

export async function getSaveGame(id: string): Promise<SaveGameData | null> {
  if (!hasIndexedDb()) return null;
  const db = await openDb();
  return new Promise<SaveGameData | null>((resolve, reject) => {
    const tx = db.transaction(STORE_SAVES, 'readonly');
    const req = tx.objectStore(STORE_SAVES).get(id);
    req.onsuccess = () => {
      const raw = (req.result as SaveGameData | undefined) ?? null;
      resolve(raw ? migrateSave(raw) : null);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read save game'));
  });
}

type LegacyWorld = LeagueWorld & { schedule?: SeasonSchedule };

/** Fills in new fields on older saves so they keep loading after updates. */
export function migrateSave(save: SaveGameData): SaveGameData {
  const rawWorld = save.world as LegacyWorld;
  // Save v4 moved the league schedule into a list of competitions.
  const rawCompetitions: Competition[] = Array.isArray(rawWorld.competitions)
    ? rawWorld.competitions
    : rawWorld.schedule
      ? [
          {
            id: 'league',
            name: rawWorld.name,
            kind: 'league',
            division: 1,
            seasonNumber: rawWorld.seasonNumber,
            schedule: rawWorld.schedule,
          },
        ]
      : [];
  // Save v6 added divisions: every league competition knows its division level.
  // Save v7: only the top division has playoffs, so lower divisions drop theirs.
  const competitions: Competition[] = rawCompetitions.map((c) => {
    if (c.kind !== 'league') return c;
    const division = c.division ?? 1;
    if (division <= 1) return { ...c, division };
    const { playoffs: _playoffs, ...schedule } = c.schedule;
    return { ...c, division, schedule };
  });
  const { schedule: _legacySchedule, ...worldWithoutLegacy } = rawWorld;

  // Save v9 added player contracts. Older saves get varied end seasons from the current season.
  const currentSeason = rawWorld.seasonNumber ?? 1;
  const clubs = rawWorld.clubs.map((club, clubIdx) => ({
    ...club,
    budget: club.budget ?? defaultBudgetForTier(club.tier),
    trainingFocus: club.trainingFocus ?? 'balanced',
    facilityLevel: club.facilityLevel ?? 1,
    // Save v18 added venues and fans. The old facility level stays the rental hall level.
    venue: club.venue ?? createVenue(),
    fans: club.fans ?? createFans(club.tier),
    division: club.division ?? 1,
    culture: club.culture ?? CLUB_TEMPLATES.find((t) => t.name === club.name)?.culture,
    ticketPriceId: club.ticketPriceId ?? 'standard',
    sponsorDeals: club.sponsorDeals ?? [],
    academyLevel: club.academyLevel ?? 1,
    staff: club.staff ?? [],
    rivalClubId: club.rivalClubId,
    roster: club.roster.map((player, playerIdx) => ({
      ...player,
      contractEnd:
        player.contractEnd ??
        currentSeason + TUNING.contracts.initialMinYears - 1 + ((clubIdx + playerIdx) % Math.max(1, TUNING.contracts.initialMaxYears - TUNING.contracts.initialMinYears + 1)),
    })),
  }));

  const world: LeagueWorld = {
    ...worldWithoutLegacy,
    competitions,
    clubs,
  };

  // Save v6 added Division 2. Older saves get 10 new clubs and a Division 2 schedule.
  if (!world.competitions.some((c) => c.kind === 'league' && c.division === 2)) {
    let division2Clubs = world.clubs.filter((c) => c.division === 2);
    if (division2Clubs.length === 0) {
      // Old saves only had Division 1 clubs: add clubs from the unused templates.
      const existingNames = new Set(world.clubs.map((c) => c.name));
      const pool = CLUB_TEMPLATES.filter((t) => !existingNames.has(t.name)).slice(0, LEAGUE_DEFAULTS.CLUB_COUNT);
      const rng = new SeededRng((world.seed ^ (world.seasonNumber * 2246822519) ^ 0xd1f2) >>> 0);
      const existingIds = new Set(world.clubs.map((c) => c.id));
      let nextNumber = world.clubs.length + 1;
      for (const tpl of pool) {
        let clubId = `club-${nextNumber++}`;
        while (existingIds.has(clubId)) clubId = `club-${nextNumber++}`;
        existingIds.add(clubId);
        const roster = createClubRoster(rng, clubId, tpl.tier, tpl.culture);
        world.clubs.push({
          id: clubId,
          name: tpl.name,
          identity: { ...tpl.identity },
          tier: tpl.tier,
          division: 2,
          roster,
          defaultTactics: buildDefaultTactics(roster),
          budget: defaultBudgetForTier(tpl.tier),
          trainingFocus: 'balanced',
          culture: tpl.culture,
        });
      }
      division2Clubs = world.clubs.filter((c) => c.division === 2);
    }
    if (division2Clubs.length >= 2) {
      world.competitions.push({
        id: divisionCompetitionId(2),
        name: SECOND_DIVISION_NAME,
        kind: 'league',
        division: 2,
        seasonNumber: world.seasonNumber,
        schedule: generateDoubleRoundRobin(
          division2Clubs.map((c) => c.id),
          world.seasonNumber,
          leagueFixturePrefix(2),
        ),
      });
    }
  }

  // Saves before v17 did not store a local rival per club.
  const rivalPairs = computeRivalPairs(world.clubs);
  for (const club of world.clubs) {
    if (!club.rivalClubId || !world.clubs.some((c) => c.id === club.rivalClubId)) {
      club.rivalClubId = rivalPairs[club.id];
    }
  }

  // Saves without a cup, or an old cup that has not started yet, get a fresh draw
  // with all current clubs. A cup that is already underway is kept as it is.
  const cupComp = world.competitions.find((c) => c.kind === 'cup');
  const cupStarted =
    cupComp?.kind === 'cup' && cupComp.cup.rounds.some((r) => r.fixtures.some((f) => f.played));
  if (!cupComp || !cupStarted) {
    const leagueRounds = getLeagueCompetitions(world)[0]?.schedule.totalRegularRounds ?? 18;
    const freshCup = generateCup(
      world.clubs,
      world.seasonNumber,
      leagueRounds,
      new SeededRng((world.seed ^ (world.seasonNumber * 32452843) ^ 0xc0ffee) >>> 0),
    );
    world.competitions = cupComp
      ? world.competitions.map((c) => (c.id === cupComp.id ? freshCup : c))
      : [...world.competitions, freshCup];
  }
  // Cup round prizes: old saves did not pay rounds that are already complete,
  // so mark those rounds as paid to avoid a back payment.
  for (const comp of world.competitions) {
    if (comp.kind !== 'cup') continue;
    const stage = comp.cup;
    stage.playInRound = stage.playInRound ?? stage.rounds[0]?.name === 'Play-in';
    stage.paidRounds =
      stage.paidRounds ??
      stage.rounds
        .filter((r) => r.round < stage.totalRounds && r.fixtures.every((f) => f.played))
        .map((r) => r.round);
  }
  // Pay a cup prize that an older save did not pay yet (the cup is already decided).
  const decidedCup = world.competitions.find((c) => c.kind === 'cup');
  if (decidedCup) payCupPrize(world, decidedCup);

  // Save v11 added the Continental Cup and international guest clubs. Older saves
  // get the guest clubs and, before the first match of a season, a fresh draw.
  if (!world.internationalClubs || world.internationalClubs.length < 2) {
    world.internationalClubs = generateInternationalClubs(world.seed);
  }
  const seasonStarted =
    (save.currentRound ?? 1) > 1 || world.competitions.some((c) => listCompetitionFixtures(c).some((f) => f.played));
  if (!world.competitions.some((c) => c.kind === 'continental_cup') && !seasonStarted) {
    const leagueRounds = getLeagueCompetitions(world)[0]?.schedule.totalRegularRounds ?? 18;
    world.competitions.push(
      generateContinentalCup(
        selectContinentalParticipants(world),
        world.internationalClubs.map((c) => c.id),
        world.seasonNumber,
        leagueRounds,
        new SeededRng((world.seed ^ (world.seasonNumber * 49979687)) >>> 0),
      ),
    );
  }

  const managedClub = world.clubs.find((c) => c.id === save.managedClubId);
  const migrated: SaveGameData = {
    ...save,
    version: SAVE_VERSION,
    difficulty: save.difficulty ?? 'normal',
    boardCupTargetRound:
      save.boardCupTargetRound ?? (managedClub ? getBoardCupTarget(managedClub) : undefined),
    boardConfidence: save.boardConfidence ?? TUNING.economy.confidenceStart,
    sacked: save.sacked ?? false,
    onboarding: save.onboarding ?? { squadViewed: true, tacticsSaved: true, firstMatchPlayed: true },
    seasonStartAttributes: save.seasonStartAttributes ?? {},
    seasonHistory: (save.seasonHistory ?? []).map((entry) => ({ ...entry })),
    transferMarket: save.transferMarket ?? [],
    seasonPlayerStats: save.seasonPlayerStats ?? {},
    matchSummaries: save.matchSummaries ?? {},
    // Save v10 added the manager career record, reputation and job offers.
    managerCareer: save.managerCareer
      ? { ...save.managerCareer, continentalWins: save.managerCareer.continentalWins ?? 0 }
      : {
          ...createManagerCareer(managedClub?.tier ?? 1),
          seasons: (save.seasonHistory ?? []).length,
        },
    jobOffers: save.jobOffers ?? [],
    boardRequests: save.boardRequests ?? [],
    boardPromises: save.boardPromises ?? [],
    boardRequestsSeason: save.boardRequestsSeason ?? world.seasonNumber,
    boardRequestsUsed:
      save.boardRequestsUsed ??
      (save.boardRequests ?? []).filter((r) => r.seasonNumber === world.seasonNumber).length,
    youthProspects: save.youthProspects ?? [],
    youthScoutSeason: save.youthScoutSeason,
    youthLastMatchKey: save.youthLastMatchKey,
    transferNegotiations: save.transferNegotiations ?? [],
    loanDeals: save.loanDeals ?? [],
    lastAiTransferKey: save.lastAiTransferKey,
    world,
  };
  if (!migrated.transferMarket || migrated.transferMarket.length === 0) {
    migrated.transferMarket = generateTransferMarket(
      migrated.world,
      new SeededRng((migrated.world.seed ^ (migrated.world.seasonNumber * 104729)) >>> 0),
    );
  }
  return migrated;
}

export async function deleteSaveGame(id: string): Promise<void> {
  if (!hasIndexedDb()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SAVES, 'readwrite');
    tx.objectStore(STORE_SAVES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete save game'));
  });
}

export async function listSaveSlots(): Promise<SaveSlotMeta[]> {
  if (!hasIndexedDb()) return [];
  try {
    const db = await openDb();
    return await new Promise<SaveSlotMeta[]>((resolve) => {
      const tx = db.transaction(STORE_SAVES, 'readonly');
      const req = tx.objectStore(STORE_SAVES).getAll();
      req.onsuccess = () => {
        const list = (req.result as SaveGameData[]) ?? [];
        const metas = list
          .map((s) => {
            const club = s.world.clubs.find((c) => c.id === s.managedClubId);
            return {
              id: s.id,
              name: s.name,
              managerName: s.managerName,
              managedClubId: s.managedClubId,
              managedClubName: club?.name ?? 'Unknown Club',
              currentRound: s.currentRound,
              seasonNumber: s.world.seasonNumber,
              updatedAt: s.updatedAt,
            };
          })
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        resolve(metas);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export function exportSaveToJson(save: SaveGameData): string {
  return JSON.stringify({ ...save, version: SAVE_VERSION }, null, 2);
}

export function parseImportedSave(jsonText: string): { ok: true; data: SaveGameData } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText) as Partial<SaveGameData>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'File does not contain a valid JSON object.' };
    }
    if (!parsed.id || !parsed.managerName || !parsed.managedClubId || !parsed.world) {
      return { ok: false, error: 'Missing required save fields (id, managerName, managedClubId, world).' };
    }
    const rawWorld = parsed.world as LegacyWorld;
    if (!Array.isArray(rawWorld.clubs) || rawWorld.clubs.length < 4) {
      return { ok: false, error: 'Save world has an invalid club list.' };
    }
    // Old saves (v3 and below) have world.schedule; new saves have world.competitions.
    const hasLegacySchedule = Boolean(rawWorld.schedule && Array.isArray(rawWorld.schedule.fixtures));
    const hasCompetitions =
      Array.isArray(rawWorld.competitions) &&
      rawWorld.competitions.length > 0 &&
      rawWorld.competitions.some((c) => c && c.kind === 'league' && c.schedule && Array.isArray(c.schedule.fixtures)) &&
      rawWorld.competitions.every((c) => {
        if (!c) return false;
        if (c.kind === 'cup' || c.kind === 'continental_cup') return Boolean(c.cup && Array.isArray(c.cup.rounds));
        if (c.kind === 'supercup' || c.kind === 'promotion_playoff') return Boolean(c.fixture);
        return Boolean(c.schedule && Array.isArray(c.schedule.fixtures));
      });
    if (!hasLegacySchedule && !hasCompetitions) {
      return { ok: false, error: 'Save world is missing schedule fixtures.' };
    }
    if (rawWorld.clubs.some((c) => !Array.isArray(c.roster))) {
      return { ok: false, error: 'Save world has a club with an invalid roster.' };
    }
    const normalized: SaveGameData = migrateSave({
      id: parsed.id,
      name: parsed.name ?? `${parsed.managerName} Career`,
      managerName: parsed.managerName,
      managedClubId: parsed.managedClubId,
      currentRound: typeof parsed.currentRound === 'number' ? parsed.currentRound : 1,
      updatedAt: new Date().toISOString(),
      version: parsed.version ?? 1,
      world: parsed.world,
      coachingStyle: parsed.coachingStyle,
      answeredMedia: parsed.answeredMedia,
      playerCareers: parsed.playerCareers,
      clubLegends: parsed.clubLegends,
      seasonPlayerStats: parsed.seasonPlayerStats ?? {},
      matchSummaries: parsed.matchSummaries ?? {},
      seasonHistory: parsed.seasonHistory ?? [],
      transferMarket: parsed.transferMarket ?? [],
      difficulty: parsed.difficulty,
      boardTargetPosition: parsed.boardTargetPosition,
      boardCupTargetRound: parsed.boardCupTargetRound,
      boardConfidence: parsed.boardConfidence,
      sacked: parsed.sacked,
      seasonStartAttributes: parsed.seasonStartAttributes,
      onboarding: parsed.onboarding,
      roundReview: parsed.roundReview,
      managerCareer: parsed.managerCareer,
      jobOffers: parsed.jobOffers,
      boardRequests: parsed.boardRequests,
      boardPromises: parsed.boardPromises,
      boardRequestsSeason: parsed.boardRequestsSeason,
      boardRequestsUsed: parsed.boardRequestsUsed,
      youthProspects: parsed.youthProspects,
      youthScoutSeason: parsed.youthScoutSeason,
      youthLastMatchKey: parsed.youthLastMatchKey,
      transferNegotiations: parsed.transferNegotiations,
      loanDeals: parsed.loanDeals,
      lastAiTransferKey: parsed.lastAiTransferKey,
    });
    return { ok: true, data: normalized };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON file.',
    };
  }
}

export function triggerJsonDownload(filename: string, contents: string): void {
  const blob = new Blob([contents], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

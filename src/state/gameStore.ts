import type { CommunityEvent, MaintenanceLevel, VenueActionId } from '../engine';
import type { SeasonCalendarState } from './persistence';
import { create } from 'zustand';
import {
  academyLevel,
  academyUpgradeCost,
  activeBoardPromiseCount,
  addPlayerToClub,
  createLoanDeal,
  evaluateIncomingLoan,
  evaluateTransferOffer,
  executeTransfer,
  findAiLoanBorrower,
  getTransferWindow,
  loanWage,
  playerWage,
  resolveLoanReturns,
  runAiTransferWindow,
  splitSellOnProceeds,
  tickLoanMinutes,
  advancePlayoffsToFinal,
  advanceWorldToNextSeason,
  applyBoardBonus,
  applyManagerMatch,
  applyManagerSeason,
  applyPostMatchConditions,
  applyRoundEconomy,
  applySeasonPrizeMoney,
  buildDefaultTactics,
  swapLineup,
  newLineupErrors,
  canRequestBoardSupport,
  clamp,
  SPONSOR_SLOT_LABELS,
  createBoardPromise,
  cupReachedRound,
  evaluateBoardPromises,
  evaluateSponsorDeals,
  PREPARATION_OPTIONS,
  academyFieldBlock,
  giveAiPlays,
  READY_PLAYS,
  roundConditions,
  currentWeather,
  applyMediaAnswer,
  closeSeasonLegacy,
  openMediaQuestion,
  practiseTactics,
  fanGrowthTarget,
  generateSponsorOffers,
  hasActiveBoardPromise,
  resolveBoardRequest,
  STAFF_ROLES,
  TRAINING_OPTIONS,
  buildScoutReport,
  computeSeasonAwards,
  computeStandings,
  createManagerCareer,
  cupTargetMet,
  defaultBudgetForTier,
  ensureClubAvailable,
  ensurePromotionPlayoff,
  applyFriendly,
  applyTrainingCamp,
  applyVenueAction,
  applyWinterRest,
  canRunEvent,
  checkVenueAction,
  COMMUNITY_EVENTS,
  createFans,
  createVenue,
  fansOf,
  isOffSeason,
  isPreseason,
  runCommunityEvent,
  setMaintenance,
  shopUpgradeCost,
  winterBreakAfterRound,
  findAiBuyer,
  findClubById,
  generateJobOffers,
  generateLeagueWorld,
  generatePlayoffBracket,
  generateStaffCandidates,
  generateTransferMarket,
  generateYouthProspects,
  getBoardCupTarget,
  getBoardTarget,
  getContinentalCupCompetition,
  getCupCompetition,
  getDivisionCompetition,
  getLeagueCompetitions,
  getLeagueForClub,
  getPromotionPlayoffCompetition,
  getSuperCupCompetition,
  isBoardTargetMet,
  isContractExpired,
  isDerbyClubs,
  isSackedByBoard,
  leagueFixturePrefix,
  leaguePrizeForPosition,
  listAllFixtures,
  MAX_SQUAD_PER_GENDER,
  nextBoardConfidence,
  payContinentalPrize,
  payContinentalRoundPrizes,
  payCupPrize,
  payCupRoundPrizes,
  playYouthMatch as enginePlayYouthMatch,
  playerValue,
  progressContinentalCup,
  progressCup,
  renewPlayerContract as renewContractTerms,
  roundMoney,
  SeededRng,
  simulateMatch,
  startingBudgetForTier,
  TUNING,
  validateTeamTactics,
} from '../engine';
import type {
  BoardPromise,
  BoardPromiseKind,
  BoardRequestKind,
  TicketPriceId,
  Club,
  ConditionReport,
  DifficultyId,
  Fixture,
  JobOffer,
  LeagueCompetition,
  LeagueWorld,
  MatchResult,
  Player,
  PlayerAttributes,
  SeasonHistoryEntry,
  StandingRow,
  TeamTactics,
  TrainingFocus,
  MatchPreparation,
  CoachingStyleId,
} from '../engine';
import {
  DEFAULT_SETTINGS,
  SAVE_VERSION,
  deleteSaveGame,
  getSaveGame,
  listSaveSlots,
  loadSettingsFromDb,
  mergeRoundReview,
  parseImportedSave,
  putSaveGame,
  saveSettingsToDb,
} from './persistence';
import type {
  OnboardingState,
  PlayerSeasonTotals,
  RoundReview,
  SaveGameData,
  SavedMatchSummary,
  SaveSlotMeta,
  ThemeId,
  UserSettings,
} from './persistence';

export type NavTab =
  | 'dashboard'
  | 'squad'
  | 'tactics'
  | 'match'
  | 'transfers'
  | 'finances'
  | 'venue'
  | 'calendar'
  | 'academy'
  | 'staff'
  | 'league'
  | 'history'
  | 'help'
  | 'settings';

/** Calendar state of the current season (empty when a new season started). */
export function seasonCalendar(save: SaveGameData): SeasonCalendarState {
  const season = save.world.seasonNumber;
  return save.calendar?.season === season ? save.calendar : { season, friendlies: [] };
}

/** The training camp is open from the winter break until the next league match. */
export function isCampOpen(save: SaveGameData): boolean {
  const calendar = seasonCalendar(save);
  if (!calendar.winterBreakDone || calendar.campDone) return false;
  const schedule = getLeagueForClub(save.world, save.managedClubId).schedule;
  const half = winterBreakAfterRound(schedule.totalRegularRounds);
  return !schedule.fixtures.some((f) => f.played && f.round > half);
}

/** Saves a changed managed club. */
async function commitClub(
  set: (partial: { activeSave: SaveGameData; statusMessage: string }) => void,
  save: SaveGameData,
  club: Club,
  message: string,
): Promise<void> {
  const updated: SaveGameData = {
    ...save,
    world: { ...save.world, clubs: save.world.clubs.map((c) => (c.id === club.id ? club : c)) },
    updatedAt: new Date().toISOString(),
  };
  await putSaveGame(updated);
  set({ activeSave: updated, statusMessage: message });
}

function applyThemeAttributes(settings: UserSettings): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', settings.theme);
  document.documentElement.setAttribute('data-density', settings.density);
}

function accumulatePlayerStats(
  prev: Record<string, PlayerSeasonTotals>,
  world: LeagueWorld,
  result: MatchResult,
): Record<string, PlayerSeasonTotals> {
  const next = { ...prev };
  for (const [playerId, ps] of Object.entries(result.playerStats)) {
    if (ps.secondsPlayed === 0) continue;
    const clubId = ps.team === 'home' ? result.homeClubId : result.awayClubId;
    const clubExists = world.clubs.some((c) => c.id === clubId);
    if (!clubExists) continue;
    const existing = next[playerId] ?? {
      playerId,
      clubId,
      matches: 0,
      goals: 0,
      assists: 0,
      rebounds: 0,
      steals: 0,
      turnovers: 0,
      penaltiesScored: 0,
      penaltiesAttempted: 0,
      ratingSum: 0,
    };
    next[playerId] = {
      ...existing,
      matches: existing.matches + 1,
      goals: existing.goals + ps.goals,
      assists: existing.assists + ps.assists,
      rebounds: existing.rebounds + ps.offensiveRebounds + ps.defensiveRebounds,
      steals: existing.steals + ps.steals,
      turnovers: existing.turnovers + ps.turnovers,
      penaltiesScored: existing.penaltiesScored + ps.penaltiesScored,
      penaltiesAttempted: existing.penaltiesAttempted + ps.penaltiesAttempted,
      ratingSum: existing.ratingSum + ps.matchRating,
    };
  }
  return next;
}

/** Number of clubs in one division (used for board targets). */
function divisionSize(world: LeagueWorld, division: number): number {
  return Math.max(1, world.clubs.filter((c) => c.division === division).length);
}

/** Copies the current attributes of every player in a club (for growth tracking). */
function snapshotAttributes(club: Club): Record<string, PlayerAttributes> {
  const snapshot: Record<string, PlayerAttributes> = {};
  for (const p of club.roster) snapshot[p.id] = { ...p.attributes };
  return snapshot;
}

function buildNextFixtureSeed(worldSeed: number, fixture: Fixture): number {
  let hash = worldSeed ^ 0x9e3779b9;
  for (let i = 0; i < fixture.id.length; i++) {
    hash = Math.imul(hash ^ fixture.id.charCodeAt(i), 0x85ebca6b);
  }
  return (hash >>> 0) || 12345;
}

/** Event types kept in a saved match report for the timeline. */
const REPORT_EVENT_TYPES = new Set([
  'throw_off',
  'goal',
  'penalty_awarded',
  'penalty_scored',
  'penalty_missed',
  'free_pass_play',
  'vak_swap',
  'timeout',
  'timeout_end',
  'halftime',
  'overtime_start',
  'fulltime',
]);

function buildSummary(fixture: Fixture, result: MatchResult): SavedMatchSummary {
  return {
    fixtureId: fixture.id,
    round: fixture.round,
    stage: fixture.stage,
    homeClubId: fixture.homeClubId,
    awayClubId: fixture.awayClubId,
    homeGoals: result.homeGoals,
    awayGoals: result.awayGoals,
    wentToOvertime: result.wentToOvertime,
    vakSwaps: result.vakSwaps,
    playerStats: result.playerStats,
    events: result.events.filter((ev) => REPORT_EVENT_TYPES.has(ev.type)),
    teamStats: result.teamStats,
  };
}

/**
 * Updates the season history entry with the promotion play-off result once it
 * is known: the promoted and relegated lists and the managed club flags.
 */
function patchHistoryWithPlayoff(
  history: SeasonHistoryEntry[],
  world: LeagueWorld,
  seasonNumber: number,
  managedClubId: string,
): void {
  const playoff = getPromotionPlayoffCompetition(world);
  const fixture = playoff?.fixture;
  if (!fixture?.played || !fixture.result) return;
  const entry = history.find((h) => h.seasonNumber === seasonNumber);
  if (!entry?.tables) return;
  const spots = TUNING.competition.promotionSpots;
  const maxDivision = Math.max(...entry.tables.map((t) => t.division));
  const promoted = new Set<string>();
  const relegated = new Set<string>();
  for (const table of entry.tables) {
    const count = Math.min(spots, table.standings.length);
    if (table.division > 1) {
      for (const row of table.standings.slice(0, count)) promoted.add(row.clubId);
    }
    if (table.division < maxDivision) {
      for (const row of table.standings.slice(table.standings.length - count)) relegated.add(row.clubId);
    }
  }
  if (fixture.result.awayGoals > fixture.result.homeGoals) {
    promoted.add(fixture.awayClubId);
    relegated.add(fixture.homeClubId);
  }
  entry.promotedClubIds = [...promoted];
  entry.relegatedClubIds = [...relegated];
  if (entry.managedDivision !== undefined) {
    entry.managedPromoted = promoted.has(managedClubId);
    entry.managedRelegated = relegated.has(managedClubId);
  }
}

interface GameStoreState {
  hydrated: boolean;
  activeTab: NavTab;
  settings: UserSettings;
  saveSlots: SaveSlotMeta[];
  activeSave: SaveGameData | null;
  statusMessage: string | null;
  /** Currently active live match fixture (if the user launched Match Day). */
  liveFixtureId: string | null;

  hydrate: () => Promise<void>;
  setActiveTab: (tab: NavTab) => void;
  clearStatus: () => void;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  toggleDashboardWidget: (key: keyof UserSettings['dashboardWidgets']) => Promise<void>;
  setTheme: (theme: ThemeId) => Promise<void>;

  startNewCareer: (params: {
    managerName: string;
    clubId: string;
    saveName?: string;
    seed?: number;
    theme?: ThemeId;
    difficulty?: DifficultyId;
    coachingStyle?: CoachingStyleId;
  }) => Promise<void>;
  loadSave: (saveId: string) => Promise<void>;
  deleteSave: (saveId: string) => Promise<void>;
  importSaveJson: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  saveNow: (customName?: string) => Promise<void>;
  exitToMenu: () => void;

  updateManagedTactics: (nextTactics: TeamTactics) => Promise<{ ok: boolean; errors: string[] }>;
  swapPlayers: (playerAId: string, playerBId: string) => Promise<{ ok: boolean; message: string }>;
  setTrainingFocus: (focus: TrainingFocus) => Promise<void>;
  setPreparation: (preparation: MatchPreparation) => Promise<void>;
  answerMedia: (index: number) => Promise<void>;
  /** Gives one player a personal training focus, or null to follow the club focus again. */
  setPlayerTrainingFocus: (
    playerId: string,
    focus: TrainingFocus | null,
  ) => Promise<{ ok: boolean; message: string }>;
  /** Marks one step of the first-week guide as done. */
  markOnboardingStep: (step: keyof OnboardingState) => Promise<void>;
  /** Gives a managed player a new contract with the requested wage and end season. */
  renewPlayerContract: (playerId: string) => Promise<{ ok: boolean; message: string }>;
  /** League finish the board expects from the managed club this season. */
  getBoardTargetPosition: () => number;
  signFreeAgent: (playerId: string) => Promise<{ ok: boolean; message: string }>;
  sellPlayer: (playerId: string) => Promise<{ ok: boolean; message: string }>;
  /** Upgrades the club facility one level and pays the cost from the budget. */
  upgradeFacility: () => Promise<{ ok: boolean; message: string }>;
  venueAction: (action: VenueActionId) => Promise<{ ok: boolean; message: string }>;
  setVenueMaintenance: (level: MaintenanceLevel) => Promise<void>;
  upgradeShop: () => Promise<{ ok: boolean; message: string }>;
  holdCommunityEvent: (id: CommunityEvent['id']) => Promise<{ ok: boolean; message: string }>;
  playFriendly: (opponentId: string) => Promise<{ ok: boolean; message: string }>;
  holdTrainingCamp: () => Promise<{ ok: boolean; message: string }>;
  /** Upgrades the youth academy one level and pays the cost from the budget. */
  upgradeAcademy: () => Promise<{ ok: boolean; message: string }>;
  /** Scouts a new group of youth prospects for the season. */
  scoutYouthProspects: () => Promise<{ ok: boolean; message: string }>;
  /** Signs one scouted youth prospect into the first-team squad. */
  signYouthProspect: (prospectId: string) => Promise<{ ok: boolean; message: string }>;
  /** Plays a youth match for the U23 players without using a first-team round. */
  playYouthMatch: () => Promise<{ ok: boolean; message: string }>;
  /** Hires one of the season's staff candidates into their role. */
  hireStaff: (candidateId: string) => Promise<{ ok: boolean; message: string }>;
  /** Fires a staff member from the club. */
  fireStaff: (staffId: string) => Promise<{ ok: boolean; message: string }>;
  /** Makes a transfer offer for another club's player; the club can accept, counter or decline. */
  makeTransferOffer: (playerId: string, fee: number) => Promise<{ ok: boolean; message: string }>;
  /** Accepts an AI club's counter offer for a player. */
  acceptTransferCounter: (playerId: string) => Promise<{ ok: boolean; message: string }>;
  /** Takes another club's player on loan with a wage share and minutes promise. */
  loanInPlayer: (
    playerId: string,
    wageSharePct: number,
    minMinutes: number,
  ) => Promise<{ ok: boolean; message: string }>;
  /** Loans a managed player out to an AI club for the rest of the season. */
  loanOutPlayer: (
    playerId: string,
    wageSharePct: number,
    minMinutes: number,
  ) => Promise<{ ok: boolean; message: string }>;
  /** Asks the board for funding; the board can accept, attach a condition or decline. */
  requestBoardSupport: (kind: BoardRequestKind) => Promise<{ ok: boolean; message: string }>;
  /** Makes a promise to the board or fans for the current season. */
  makeBoardPromise: (
    kind: BoardPromiseKind,
    options?: { targetRound?: number; targetMatches?: number },
  ) => Promise<{ ok: boolean; message: string }>;
  /** Signs one sponsor offer into its slot for the current season. */
  chooseSponsorDeal: (offerId: string) => Promise<{ ok: boolean; message: string }>;
  /** Sets the home match ticket price setting. */
  setTicketPrice: (ticketPriceId: TicketPriceId) => Promise<{ ok: boolean; message: string }>;
  /** Takes a new job at a lower club after the board has sacked the manager. */
  takeJobAtClub: (clubId: string) => Promise<void>;
  /** Accepts an end-of-season job offer from a bigger club. */
  acceptJobOffer: (clubId: string) => Promise<{ ok: boolean; message: string }>;
  /** Stays at the current club and clears the end-of-season job offers. */
  dismissJobOffers: () => Promise<void>;
  startNextSeason: () => Promise<void>;
  getScoutReport: () => ReturnType<typeof buildScoutReport> | null;
  getSeasonAwards: () => ReturnType<typeof computeSeasonAwards>;
  getNextFixtureForManagedClub: () => Fixture | null;
  launchMatchDay: (fixtureId: string) => void;
  recordCompletedMatch: (fixtureId: string, result: MatchResult) => Promise<void>;
  simulateRestOfRound: (excludeFixtureId?: string) => Promise<void>;
  advanceNextRoundAiOnly: () => Promise<void>;

  getManagedClub: () => Club | null;
  /** Standings of one division (default: the division of the managed club). */
  getStandings: (division?: number) => StandingRow[];
}

/** Puts the manager's coaching style on the club they now manage, and removes it elsewhere. */
function coachClub(world: LeagueWorld, clubId: string, style: CoachingStyleId = 'balanced'): LeagueWorld {
  return {
    ...world,
    clubs: world.clubs.map((c) => ({ ...c, coachingStyle: c.id === clubId ? style : undefined })),
  };
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  hydrated: false,
  activeTab: 'dashboard',
  settings: DEFAULT_SETTINGS,
  saveSlots: [],
  activeSave: null,
  statusMessage: null,
  liveFixtureId: null,

  hydrate: async () => {
    const [settings, saveSlots] = await Promise.all([loadSettingsFromDb(), listSaveSlots()]);
    applyThemeAttributes(settings);
    set({ hydrated: true, settings, saveSlots });
  },

  setActiveTab: (tab) => set({ activeTab: tab }),
  clearStatus: () => set({ statusMessage: null }),

  updateSettings: async (patch) => {
    const next: UserSettings = {
      ...get().settings,
      ...patch,
      dashboardWidgets: {
        ...get().settings.dashboardWidgets,
        ...(patch.dashboardWidgets ?? {}),
      },
    };
    applyThemeAttributes(next);
    set({ settings: next });
    await saveSettingsToDb(next);
  },

  toggleDashboardWidget: async (key) => {
    const curr = get().settings.dashboardWidgets;
    await get().updateSettings({
      dashboardWidgets: {
        ...curr,
        [key]: !curr[key],
      },
    });
  },

  setTheme: async (theme) => {
    await get().updateSettings({ theme });
  },

  startNewCareer: async ({ managerName, clubId, saveName, seed, theme, difficulty: chosenDifficulty, coachingStyle }) => {
    if (theme) {
      await get().updateSettings({ theme });
    }
    const worldSeed = seed ?? Math.floor(Date.now() % 2147483647);
    const world = generateLeagueWorld(worldSeed);
    const difficulty: DifficultyId = chosenDifficulty ?? 'normal';
    // Difficulty changes the starting budget of every club.
    world.clubs = world.clubs.map((c) => ({
      ...c,
      budget: startingBudgetForTier(c.tier, difficulty),
      ticketPriceId: 'standard' as const,
      sponsorDeals: [],
      academyLevel: 1,
      venue: createVenue(),
      fans: createFans(c.tier),
    }));
    const chosenClub = world.clubs.find((c) => c.id === clubId) ?? world.clubs[0]!;
    const id = `save-${Date.now()}`;
    const save: SaveGameData = {
      id,
      name: saveName?.trim() || `${chosenClub.name} — ${managerName.trim() || 'Manager'}`,
      managerName: managerName.trim() || 'Head Coach',
      managedClubId: chosenClub.id,
      currentRound: 1,
      updatedAt: new Date().toISOString(),
      version: SAVE_VERSION,
      world,
      seasonPlayerStats: {},
      matchSummaries: {},
      seasonHistory: [],
      transferMarket: generateTransferMarket(world, new SeededRng((worldSeed ^ 0x51f15e) >>> 0)),
      difficulty,
      boardTargetPosition: getBoardTarget(chosenClub, difficulty, divisionSize(world, chosenClub.division)),
      boardCupTargetRound: getBoardCupTarget(chosenClub),
      boardConfidence: TUNING.economy.confidenceStart,
      sacked: false,
      seasonStartAttributes: snapshotAttributes(chosenClub),
      onboarding: { squadViewed: false, tacticsSaved: false, firstMatchPlayed: false },
      managerCareer: createManagerCareer(chosenClub.tier),
      coachingStyle: coachingStyle ?? 'balanced',
      jobOffers: [],
      boardRequests: [],
      boardPromises: [],
      boardRequestsSeason: 1,
      boardRequestsUsed: 0,
      youthProspects: [],
      youthScoutSeason: undefined,
      youthLastMatchKey: undefined,
      transferNegotiations: [],
      loanDeals: [],
      lastAiTransferKey: undefined,
    };
    save.world = giveAiPlays(save.world, save.managedClubId);
    const styled = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (styled) {
      styled.coachingStyle = coachingStyle ?? 'balanced';
      styled.defaultTactics = { ...styled.defaultTactics, playbook: structuredClone([...READY_PLAYS]) };
      practiseTactics(styled, styled.defaultTactics, TUNING.coaching.startFamiliarity - TUNING.familiarity.neutral);
    }
    await putSaveGame(save);
    const saveSlots = await listSaveSlots();
    set({
      activeSave: save,
      saveSlots,
      activeTab: 'dashboard',
      liveFixtureId: null,
      statusMessage: `Career started at ${chosenClub.name}. Welcome, ${save.managerName}!`,
    });
  },

  loadSave: async (saveId) => {
    const save = await getSaveGame(saveId);
    if (!save) {
      set({ statusMessage: 'Could not find that save slot in IndexedDB.' });
      return;
    }
    set({
      activeSave: save,
      activeTab: 'dashboard',
      liveFixtureId: null,
      statusMessage: `Loaded "${save.name}".`,
    });
  },

  deleteSave: async (saveId) => {
    await deleteSaveGame(saveId);
    const saveSlots = await listSaveSlots();
    const curr = get().activeSave;
    set({
      saveSlots,
      activeSave: curr?.id === saveId ? null : curr,
      statusMessage: 'Save deleted from IndexedDB.',
    });
  },

  importSaveJson: async (jsonText) => {
    const parsed = parseImportedSave(jsonText);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    await putSaveGame(parsed.data);
    const saveSlots = await listSaveSlots();
    set({
      activeSave: parsed.data,
      saveSlots,
      activeTab: 'dashboard',
      liveFixtureId: null,
      statusMessage: `Imported save "${parsed.data.name}".`,
    });
    return { ok: true };
  },

  saveNow: async (customName) => {
    const curr = get().activeSave;
    if (!curr) return;
    const updated: SaveGameData = {
      ...curr,
      name: customName?.trim() || curr.name,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updated);
    const saveSlots = await listSaveSlots();
    set({ activeSave: updated, saveSlots, statusMessage: `Saved "${updated.name}" to IndexedDB.` });
  },

  exitToMenu: () => set({ activeSave: null, liveFixtureId: null, activeTab: 'dashboard' }),

  answerMedia: async (index) => {
    const save = get().activeSave;
    const club = save?.world.clubs.find((c) => c.id === save.managedClubId);
    if (!save || !club) return;
    const open = openMediaQuestion(save.world.seasonNumber, save.currentRound, save.answeredMedia ?? []);
    const answer = open?.answers[index];
    if (!open || !answer) return;
    const confidence = save.boardConfidence ?? TUNING.economy.confidenceStart;
    await commitClub(
      set,
      {
        ...save,
        answeredMedia: [...(save.answeredMedia ?? []), open.key],
        boardConfidence: Math.min(100, Math.max(1, confidence + answer.confidence)),
      },
      applyMediaAnswer(club, answer),
      `You told the press: “${answer.label}”.`,
    );
  },

  setPreparation: async (preparation) => {
    const save = get().activeSave;
    const club = save?.world.clubs.find((c) => c.id === save.managedClubId);
    if (!save || !club) return;
    const label = PREPARATION_OPTIONS.find((o) => o.id === preparation)?.label ?? preparation;
    await commitClub(set, save, { ...club, preparation }, `Match preparation: ${label}.`);
  },

  setTrainingFocus: async (focus) => {
    const save = get().activeSave;
    if (!save) return;
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === save.managedClubId ? { ...c, trainingFocus: focus } : c,
        ),
      },
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    set({ activeSave: updatedSave, statusMessage: `Training focus set to ${focus}.` });
  },

  setPlayerTrainingFocus: async (playerId, focus) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const player = club.roster.find((p) => p.id === playerId);
    if (!player) return { ok: false, message: 'Player not found.' };
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id
            ? {
                ...c,
                roster: c.roster.map((p) => {
                  if (p.id !== playerId) return p;
                  const next = { ...p };
                  if (focus) next.trainingFocus = focus;
                  else delete next.trainingFocus;
                  return next;
                }),
              }
            : c,
        ),
      },
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const label = focus ? TRAINING_OPTIONS.find((o) => o.id === focus)?.label ?? focus : 'club focus';
    const message = `${player.firstName} ${player.lastName} now trains with the ${label} focus.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  markOnboardingStep: async (step) => {
    const save = get().activeSave;
    if (!save || !save.onboarding || save.onboarding[step]) return;
    const updatedSave: SaveGameData = {
      ...save,
      onboarding: { ...save.onboarding, [step]: true },
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    set({ activeSave: updatedSave });
  },

  renewPlayerContract: async (playerId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const player = club.roster.find((p) => p.id === playerId);
    if (!player) return { ok: false, message: 'Player not found.' };
    const season = save.world.seasonNumber;
    const renewed = renewContractTerms(player, club.division, season, save.seasonPlayerStats[playerId]);
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id
            ? { ...c, roster: c.roster.map((p) => (p.id === playerId ? renewed : p)) }
            : c,
        ),
      },
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `${renewed.firstName} ${renewed.lastName} signed a new contract until S${renewed.contractEnd} at €${renewed.wage}k per round.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  signFreeAgent: async (playerId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const listing = (save.transferMarket ?? []).find((l) => l.player.id === playerId);
    if (!listing) return { ok: false, message: 'Player is no longer on the market.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const budget = club.budget ?? defaultBudgetForTier(club.tier);
    if (budget < listing.price) {
      return { ok: false, message: `Not enough budget. Need ${listing.price}k, have ${budget}k.` };
    }
    const sameGender = club.roster.filter((p) => p.gender === listing.player.gender).length;
    if (sameGender >= MAX_SQUAD_PER_GENDER) {
      return { ok: false, message: `Squad limit reached (max ${MAX_SQUAD_PER_GENDER} per gender).` };
    }

    const signedPlayer = {
      ...structuredClone(listing.player),
      fitness: 100,
      injuryMatches: 0,
      contractEnd: save.world.seasonNumber + TUNING.contracts.renewalYears - 1,
    };
    const nextRoster = [...club.roster, signedPlayer];
    let nextTactics = club.defaultTactics;
    try {
      nextTactics = buildDefaultTactics(nextRoster, club.defaultTactics);
    } catch {
      return { ok: false, message: 'Could not build valid tactics for the new squad.' };
    }
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id
            ? { ...c, roster: nextRoster, budget: roundMoney(budget - listing.price), defaultTactics: nextTactics }
            : c,
        ),
      },
      transferMarket: (save.transferMarket ?? []).filter((l) => l.player.id !== playerId),
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    set({
      activeSave: updatedSave,
      statusMessage: `Signed ${signedPlayer.firstName} ${signedPlayer.lastName} for ${listing.price}k.`,
    });
    return { ok: true, message: `Signed ${signedPlayer.firstName} ${signedPlayer.lastName}.` };
  },

  sellPlayer: async (playerId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const player = club.roster.find((p) => p.id === playerId);
    if (!player) return { ok: false, message: 'Player not found.' };
    if ((save.loanDeals ?? []).some((l) => l.playerId === playerId && l.borrowerClubId === club.id)) {
      return { ok: false, message: 'A loaned player cannot be sold.' };
    }
    const sameGender = club.roster.filter((p) => p.gender === player.gender).length;
    if (sameGender <= 5) {
      return { ok: false, message: 'Keep at least 5 players of each gender.' };
    }
    const nextRoster = club.roster.filter((p) => p.id !== playerId);
    if (nextRoster.filter((p) => p.gender === 'M' && p.injuryMatches === 0).length < 4 ||
        nextRoster.filter((p) => p.gender === 'F' && p.injuryMatches === 0).length < 4) {
      return { ok: false, message: 'Need 4 healthy players per gender for two vaks.' };
    }
    const fee = playerValue(player);
    let nextTactics = club.defaultTactics;
    try {
      nextTactics = buildDefaultTactics(nextRoster, club.defaultTactics);
    } catch {
      return { ok: false, message: 'Could not build valid tactics for the new squad.' };
    }
    const budget = club.budget ?? defaultBudgetForTier(club.tier);
    const world = structuredClone(save.world);
    const seller = world.clubs.find((c) => c.id === club.id)!;
    const { net: sellerNet, payouts } = splitSellOnProceeds(player, fee);
    seller.roster = nextRoster;
    seller.defaultTactics = nextTactics;
    seller.budget = roundMoney(budget + sellerNet);
    for (const payout of payouts) {
      const oldClub = world.clubs.find((c) => c.id === payout.clubId);
      if (!oldClub || oldClub.id === seller.id) continue;
      oldClub.budget = roundMoney(
        (oldClub.budget ?? defaultBudgetForTier(oldClub.tier)) + payout.amount,
      );
    }
    // An AI club buys the player when one can afford the fee and has room.
    const buyer = findAiBuyer(world, player, fee, club.id);
    if (buyer) {
      buyer.budget = roundMoney((buyer.budget ?? defaultBudgetForTier(buyer.tier)) - fee);
      addPlayerToClub(buyer, player, save.world.seasonNumber + TUNING.contracts.renewalYears - 1);
      const added = buyer.roster[buyer.roster.length - 1];
      if (added) {
        added.sellOnClauses = [{ clubId: club.id, percent: TUNING.transfers.sellOnPercent }];
      }
    }
    const updatedSave: SaveGameData = {
      ...save,
      world,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const buyerText = buyer ? ` to ${buyer.name}` : '';
    set({
      activeSave: updatedSave,
      statusMessage: `Sold ${player.firstName} ${player.lastName}${buyerText} for ${fee}k.`,
    });
    return { ok: true, message: `Sold ${player.firstName} ${player.lastName}${buyerText}.` };
  },

  upgradeFacility: async () => get().venueAction({ kind: 'level' }),

  venueAction: async (action) => {
    const save = get().activeSave;
    const club = save?.world.clubs.find((c) => c.id === save.managedClubId);
    if (!save || !club) return { ok: false, message: 'No active save.' };
    const offSeason = isOffSeason(save.world, club.id);
    const check = checkVenueAction(club, action, offSeason);
    if (check.blocked) return { ok: false, message: check.blocked };
    const updated = applyVenueAction(club, action, offSeason);
    const message =
      action.kind === 'ownHall'
        ? `Construction of your own hall started (€${check.cost}k down). It opens next season.`
        : `${check.label}: done for €${check.cost}k.`;
    await commitClub(set, save, updated, message);
    return { ok: true, message };
  },

  setVenueMaintenance: async (level) => {
    const save = get().activeSave;
    const club = save?.world.clubs.find((c) => c.id === save.managedClubId);
    if (!save || !club) return;
    await commitClub(set, save, setMaintenance(club, level), `Venue maintenance set to ${level}.`);
  },

  upgradeShop: async () => {
    const save = get().activeSave;
    const club = save?.world.clubs.find((c) => c.id === save.managedClubId);
    if (!save || !club) return { ok: false, message: 'No active save.' };
    const cost = shopUpgradeCost(club);
    if (cost === null) return { ok: false, message: 'The club shop is at its highest level.' };
    if ((club.budget ?? 0) < cost) return { ok: false, message: `Not enough budget. Need €${cost}k.` };
    const fans = fansOf(club);
    const message = `Club shop upgraded to level ${fans.shopLevel + 1} for €${cost}k.`;
    await commitClub(
      set,
      save,
      { ...club, budget: roundMoney((club.budget ?? 0) - cost), fans: { ...fans, shopLevel: fans.shopLevel + 1 } },
      message,
    );
    return { ok: true, message };
  },

  holdCommunityEvent: async (id) => {
    const save = get().activeSave;
    const club = save?.world.clubs.find((c) => c.id === save.managedClubId);
    const event = COMMUNITY_EVENTS.find((e) => e.id === id);
    if (!save || !club || !event) return { ok: false, message: 'No active save.' };
    if (!canRunEvent(club, save.world.seasonNumber, save.currentRound)) {
      return { ok: false, message: 'The volunteers need a few rounds before the next event.' };
    }
    if ((club.budget ?? 0) < event.cost) return { ok: false, message: `Not enough budget. Need €${event.cost}k.` };
    const message = `${event.label} held: fan mood +${event.mood}, +${event.members} members.`;
    await commitClub(set, save, runCommunityEvent(club, event, save.world.seasonNumber, save.currentRound), message);
    return { ok: true, message };
  },

  playFriendly: async (opponentId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const world = structuredClone(save.world);
    const club = world.clubs.find((c) => c.id === save.managedClubId);
    const opponent = world.clubs.find((c) => c.id === opponentId && c.id !== save.managedClubId);
    if (!club || !opponent) return { ok: false, message: 'Choose an opponent.' };
    if (!isPreseason(world, club.id)) return { ok: false, message: 'Friendlies are only played before round 1.' };
    const calendar = seasonCalendar(save);
    if (calendar.friendlies.length >= TUNING.calendar.maxFriendlies) {
      return { ok: false, message: `You can play ${TUNING.calendar.maxFriendlies} friendlies per preseason.` };
    }
    ensureClubAvailable(opponent);
    const valid = validateTeamTactics(club.roster, club.defaultTactics);
    if (!valid.valid) return { ok: false, message: 'Fix your line-up on the Tactics screen first.' };
    const seed = (world.seed ^ (world.seasonNumber * 92821) ^ ((calendar.friendlies.length + 1) * 68917)) >>> 0;
    const result = simulateMatch(club, opponent, { seed, allowDraw: true, weather: currentWeather(world) });
    const injured = applyFriendly(club, result, new SeededRng(seed ^ 0xf81e), currentWeather(world));
    const message = `Friendly: ${club.name} ${result.homeGoals}–${result.awayGoals} ${opponent.name}.${
      injured.length ? ` Injured: ${injured.join(', ')}.` : ''
    }`;
    const updated: SaveGameData = {
      ...save,
      world,
      calendar: {
        ...calendar,
        friendlies: [
          ...calendar.friendlies,
          { opponentId, goalsFor: result.homeGoals, goalsAgainst: result.awayGoals, injured },
        ],
      },
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updated);
    set({ activeSave: updated, statusMessage: message });
    return { ok: true, message };
  },

  holdTrainingCamp: async () => {
    const save = get().activeSave;
    const club = save?.world.clubs.find((c) => c.id === save.managedClubId);
    if (!save || !club) return { ok: false, message: 'No active save.' };
    const calendar = seasonCalendar(save);
    if (!isCampOpen(save)) return { ok: false, message: 'The training camp is only possible during the winter break.' };
    if ((club.budget ?? 0) < TUNING.calendar.campCost) {
      return { ok: false, message: `Not enough budget. Need €${TUNING.calendar.campCost}k.` };
    }
    const rng = new SeededRng((save.world.seed ^ (save.world.seasonNumber * 31337)) >>> 0);
    const message = 'Winter training camp held: morale and form are up.';
    await commitClub(set, { ...save, calendar: { ...calendar, campDone: true } }, applyTrainingCamp(club, rng), message);
    return { ok: true, message };
  },

  upgradeAcademy: async () => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const cost = academyUpgradeCost(club);
    if (cost === null) {
      return { ok: false, message: `Academy is already at level ${TUNING.academy.maxLevel}.` };
    }
    const budget = club.budget ?? defaultBudgetForTier(club.tier);
    if (budget < cost) {
      return { ok: false, message: `Not enough budget. Need €${cost}k, have €${budget}k.` };
    }
    const nextLevel = academyLevel(club) + 1;
    const fieldBlock = academyFieldBlock(club, nextLevel);
    if (fieldBlock) return { ok: false, message: fieldBlock };
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id
            ? { ...c, academyLevel: nextLevel, budget: roundMoney(budget - cost) }
            : c,
        ),
      },
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `Academy upgraded to level ${nextLevel} for €${cost}k. Youth intake is now larger and better, with a higher season cost.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  scoutYouthProspects: async () => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const season = save.world.seasonNumber;
    if (save.youthScoutSeason === season) {
      const message = 'You already scouted youth prospects this season.';
      set({ statusMessage: message });
      return { ok: false, message };
    }
    const budget = club.budget ?? defaultBudgetForTier(club.tier);
    const cost = TUNING.academy.scoutCost;
    if (budget < cost) {
      return { ok: false, message: `Not enough budget. Scouting costs €${cost}k, have €${budget}k.` };
    }
    const prospects = generateYouthProspects(club, save.world.seed, season);
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id ? { ...c, budget: roundMoney(budget - cost) } : c,
        ),
      },
      youthProspects: prospects,
      youthScoutSeason: season,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `Scouting report ready: ${prospects.length} young prospects for €${cost}k.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  signYouthProspect: async (prospectId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const prospect = (save.youthProspects ?? []).find((p) => p.player.id === prospectId);
    if (!prospect) return { ok: false, message: 'That prospect is no longer available.' };
    const sameGender = club.roster.filter((p) => p.gender === prospect.player.gender).length;
    if (sameGender >= MAX_SQUAD_PER_GENDER) {
      return { ok: false, message: `Squad limit reached (max ${MAX_SQUAD_PER_GENDER} per gender).` };
    }
    const signedPlayer = {
      ...structuredClone(prospect.player),
      fitness: 100,
      injuryMatches: 0,
      contractEnd: save.world.seasonNumber + TUNING.contracts.renewalYears - 1,
    };
    const nextRoster = [...club.roster, signedPlayer];
    let nextTactics = club.defaultTactics;
    try {
      nextTactics = buildDefaultTactics(nextRoster, club.defaultTactics);
    } catch {
      return { ok: false, message: 'Could not build valid tactics for the new squad.' };
    }
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id ? { ...c, roster: nextRoster, defaultTactics: nextTactics } : c,
        ),
      },
      youthProspects: (save.youthProspects ?? []).filter((p) => p.player.id !== prospectId),
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `Signed youth prospect ${signedPlayer.firstName} ${signedPlayer.lastName} to the senior squad.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  playYouthMatch: async () => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const season = save.world.seasonNumber;
    const key = `${season}:${save.currentRound}`;
    if (save.youthLastMatchKey === key) {
      const message = 'The youth team already played this round.';
      set({ statusMessage: message });
      return { ok: false, message };
    }
    const clubCopy = structuredClone(club);
    const rng = new SeededRng(
      (save.world.seed ^ (season * 104729) ^ (save.currentRound * 7919) ^ 0xacad3) >>> 0,
    );
    const outcome = enginePlayYouthMatch(clubCopy, rng, season, save.currentRound);
    if (!outcome.ok) {
      set({ statusMessage: outcome.message });
      return { ok: false, message: outcome.message };
    }
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) => (c.id === club.id ? clubCopy : c)),
      },
      youthLastMatchKey: key,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `Youth match: ${outcome.goalsFor}-${outcome.goalsAgainst} (${outcome.result}). ${outcome.playersUsed} U${TUNING.academy.youthMatchMaxAge} players played, ${outcome.gains.length} attribute gain${outcome.gains.length === 1 ? '' : 's'}.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  hireStaff: async (candidateId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const season = save.world.seasonNumber;
    const candidate = generateStaffCandidates(save.world.seed, season).find(
      (c) => c.id === candidateId,
    );
    if (!candidate) {
      return { ok: false, message: 'That staff candidate is no longer available.' };
    }
    const label = STAFF_ROLES.find((r) => r.id === candidate.role)?.label ?? candidate.role;
    const existing = (club.staff ?? []).find((s) => s.role === candidate.role);
    if (existing) {
      return {
        ok: false,
        message: `You already have a ${label}: ${existing.name}. Fire them first.`,
      };
    }
    const budget = club.budget ?? defaultBudgetForTier(club.tier);
    if (budget < candidate.weeklyWage) {
      return {
        ok: false,
        message: `Not enough budget for the weekly wage. Need €${candidate.weeklyWage}k, have €${budget}k.`,
      };
    }
    const nextStaff = [
      ...(club.staff ?? []),
      {
        id: candidate.id,
        role: candidate.role,
        name: candidate.name,
        rating: candidate.rating,
        weeklyWage: candidate.weeklyWage,
      },
    ];
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id ? { ...c, staff: nextStaff } : c,
        ),
      },
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `Hired ${candidate.name} as ${label} (rating ${candidate.rating}/5, €${candidate.weeklyWage}k per round).`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  fireStaff: async (staffId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const member = (club.staff ?? []).find((s) => s.id === staffId);
    if (!member) return { ok: false, message: 'Staff member not found.' };
    const label = STAFF_ROLES.find((r) => r.id === member.role)?.label ?? member.role;
    const nextStaff = (club.staff ?? []).filter((s) => s.id !== staffId);
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id ? { ...c, staff: nextStaff } : c,
        ),
      },
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `Released ${member.name} (${label}).`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  makeTransferOffer: async (playerId, feeInput) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const window = getTransferWindow(save.world, save.currentRound);
    if (!window.open) {
      const message = `${window.label}. ${window.description}`;
      set({ statusMessage: message });
      return { ok: false, message };
    }
    const fee = roundMoney(feeInput);
    if (!Number.isFinite(fee) || fee <= 0) {
      return { ok: false, message: 'Offer must be higher than zero.' };
    }
    let seller: Club | undefined;
    let player: Player | undefined;
    for (const c of save.world.clubs) {
      if (c.id === club.id) continue;
      const found = c.roster.find((p) => p.id === playerId);
      if (found) {
        seller = c;
        player = found;
        break;
      }
    }
    if (!seller || !player) {
      return { ok: false, message: 'That player is not at another club.' };
    }
    if (club.roster.filter((p) => p.gender === player!.gender).length >= MAX_SQUAD_PER_GENDER) {
      return { ok: false, message: `Squad limit reached (max ${MAX_SQUAD_PER_GENDER} per gender).` };
    }
    const budget = club.budget ?? defaultBudgetForTier(club.tier);
    if (budget < fee) {
      return { ok: false, message: `Not enough budget. Need €${fee}k, have €${budget}k.` };
    }
    const decision = evaluateTransferOffer(player, seller, fee);
    const season = save.world.seasonNumber;
    const negotiation = {
      id: `neg-${season}-${save.currentRound}-${playerId}`,
      playerId,
      playerName: `${player.firstName} ${player.lastName}`,
      fromClubId: seller.id,
      toClubId: club.id,
      offerFee: fee,
      counterFee: decision.counterFee,
      status: decision.status,
      seasonNumber: season,
      round: save.currentRound,
      message: decision.message,
    } as const;
    let nextWorld = save.world;
    if (decision.status === 'accepted') {
      const executed = executeTransfer(save.world, club.id, seller.id, playerId, fee, season);
      if (!executed.ok) {
        set({ statusMessage: executed.message });
        return { ok: false, message: executed.message };
      }
      nextWorld = executed.world;
    }
    const updatedSave: SaveGameData = {
      ...save,
      world: nextWorld,
      transferNegotiations: [
        ...(save.transferNegotiations ?? []).filter(
          (n) => n.playerId !== playerId || n.toClubId !== club.id,
        ),
        { ...negotiation },
      ],
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    set({ activeSave: updatedSave, statusMessage: decision.message });
    return { ok: decision.status !== 'declined', message: decision.message };
  },

  acceptTransferCounter: async (playerId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const negotiation = [...(save.transferNegotiations ?? [])]
      .reverse()
      .find(
        (n) =>
          n.playerId === playerId && n.toClubId === club.id && n.status === 'countered',
      );
    if (!negotiation) {
      return { ok: false, message: 'There is no counter offer for that player.' };
    }
    const fee = negotiation.counterFee ?? negotiation.offerFee;
    const seller = save.world.clubs.find((c) => c.id === negotiation.fromClubId);
    if (!seller || !seller.roster.some((p) => p.id === playerId)) {
      return { ok: false, message: 'That player is no longer at the club.' };
    }
    const budget = club.budget ?? defaultBudgetForTier(club.tier);
    if (budget < fee) {
      return { ok: false, message: `Not enough budget. Need €${fee}k, have €${budget}k.` };
    }
    const window = getTransferWindow(save.world, save.currentRound);
    if (!window.open) {
      const message = `${window.label}. ${window.description}`;
      set({ statusMessage: message });
      return { ok: false, message };
    }
    const executed = executeTransfer(
      save.world,
      club.id,
      seller.id,
      playerId,
      fee,
      save.world.seasonNumber,
    );
    if (!executed.ok) {
      set({ statusMessage: executed.message });
      return { ok: false, message: executed.message };
    }
    const message = `Deal agreed: ${negotiation.playerName} joins for €${fee}k.`;
    const updatedSave: SaveGameData = {
      ...save,
      world: executed.world,
      transferNegotiations: (save.transferNegotiations ?? []).map((n) =>
        n.id === negotiation.id ? { ...n, status: 'accepted' as const, message } : n,
      ),
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  loanInPlayer: async (playerId, wageSharePct, minMinutes) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const window = getTransferWindow(save.world, save.currentRound);
    if (!window.open) {
      const message = `${window.label}. ${window.description}`;
      set({ statusMessage: message });
      return { ok: false, message };
    }
    let owner: Club | undefined;
    let player: Player | undefined;
    for (const c of save.world.clubs) {
      if (c.id === club.id) continue;
      const found = c.roster.find((p) => p.id === playerId);
      if (found) {
        owner = c;
        player = found;
        break;
      }
    }
    if (!owner || !player) {
      return { ok: false, message: 'That player is not at another club.' };
    }
    const season = save.world.seasonNumber;
    if (club.roster.filter((p) => p.gender === player!.gender).length >= MAX_SQUAD_PER_GENDER) {
      return { ok: false, message: `Squad limit reached (max ${MAX_SQUAD_PER_GENDER} per gender).` };
    }
    const incomingLoans = (save.loanDeals ?? []).filter(
      (l) => l.borrowerClubId === club.id && l.seasonNumber === season,
    ).length;
    if (incomingLoans >= TUNING.transfers.maxIncomingLoans) {
      return {
        ok: false,
        message: `At most ${TUNING.transfers.maxIncomingLoans} incoming loans per season.`,
      };
    }
    const decision = evaluateIncomingLoan(player, owner, wageSharePct, minMinutes);
    if (!decision.accepted) {
      set({ statusMessage: decision.message });
      return { ok: false, message: decision.message };
    }
    const baseWage = player.wage ?? playerWage(player, owner.division);
    const loanedPlayer: Player = {
      ...structuredClone(player),
      wage: loanWage(baseWage, wageSharePct),
    };
    const nextRoster = [...club.roster, loanedPlayer];
    let nextTactics = club.defaultTactics;
    try {
      nextTactics = buildDefaultTactics(nextRoster, club.defaultTactics);
    } catch {
      return { ok: false, message: 'Could not build valid tactics for the new squad.' };
    }
    const nextWorld = structuredClone(save.world);
    const nextClub = nextWorld.clubs.find((c) => c.id === club.id)!;
    const nextOwner = nextWorld.clubs.find((c) => c.id === owner!.id)!;
    nextClub.roster = nextRoster;
    nextClub.defaultTactics = nextTactics;
    nextOwner.roster = nextOwner.roster.filter((p) => p.id !== playerId);
    try {
      nextOwner.defaultTactics = buildDefaultTactics(nextOwner.roster, nextOwner.defaultTactics);
    } catch {
      // AI tactics are rebuilt at the next available check.
    }
    const loan = createLoanDeal({
      id: `loan-in-${season}-${playerId}`,
      player,
      ownerClubId: owner.id,
      borrowerClubId: club.id,
      seasonNumber: season,
      wageSharePct,
      minMinutes,
      originalWage: player.wage,
    });
    const updatedSave: SaveGameData = {
      ...save,
      world: nextWorld,
      loanDeals: [...(save.loanDeals ?? []), loan],
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `Loan agreed: ${player.firstName} ${player.lastName} joins for ${wageSharePct}% wage share and ${minMinutes} promised minutes.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  loanOutPlayer: async (playerId, wageSharePct, minMinutes) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const window = getTransferWindow(save.world, save.currentRound);
    if (!window.open) {
      const message = `${window.label}. ${window.description}`;
      set({ statusMessage: message });
      return { ok: false, message };
    }
    const player = club.roster.find((p) => p.id === playerId);
    if (!player) return { ok: false, message: 'Player not found.' };
    const sameGender = club.roster.filter((p) => p.gender === player.gender).length;
    if (sameGender <= 5) {
      return { ok: false, message: 'Keep at least 5 players of each gender.' };
    }
    if (wageSharePct < 0 || wageSharePct > 100) {
      return { ok: false, message: 'Wage share must be between 0 and 100%.' };
    }
    const borrower = findAiLoanBorrower(save.world, player, club.id);
    if (!borrower) {
      return { ok: false, message: 'No AI club has room for a loan player right now.' };
    }
    const baseWage = player.wage ?? playerWage(player, club.division);
    const loanedPlayer: Player = {
      ...structuredClone(player),
      wage: loanWage(baseWage, wageSharePct),
    };
    const nextRoster = club.roster.filter((p) => p.id !== playerId);
    let nextTactics = club.defaultTactics;
    try {
      nextTactics = buildDefaultTactics(nextRoster, club.defaultTactics);
    } catch {
      return { ok: false, message: 'Could not build valid tactics for the new squad.' };
    }
    const nextWorld = structuredClone(save.world);
    const nextClub = nextWorld.clubs.find((c) => c.id === club.id)!;
    const nextBorrower = nextWorld.clubs.find((c) => c.id === borrower.id)!;
    nextClub.roster = nextRoster;
    nextClub.defaultTactics = nextTactics;
    nextBorrower.roster = [...nextBorrower.roster, loanedPlayer];
    const loan = createLoanDeal({
      id: `loan-out-${save.world.seasonNumber}-${playerId}`,
      player,
      ownerClubId: club.id,
      borrowerClubId: borrower.id,
      seasonNumber: save.world.seasonNumber,
      wageSharePct,
      minMinutes,
      originalWage: player.wage,
    });
    const updatedSave: SaveGameData = {
      ...save,
      world: nextWorld,
      loanDeals: [...(save.loanDeals ?? []), loan],
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `Loan agreed: ${player.firstName} ${player.lastName} joins ${borrower.name} for ${wageSharePct}% wage share and ${minMinutes} promised minutes.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  requestBoardSupport: async (kind) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const season = save.world.seasonNumber;
    const requests = save.boardRequests ?? [];
    const limitCheck = canRequestBoardSupport(requests, season, kind);
    if (!limitCheck.ok) {
      const message = limitCheck.message ?? 'The board declined the request.';
      set({ statusMessage: message });
      return { ok: false, message };
    }
    const confidence = save.boardConfidence ?? TUNING.economy.confidenceStart;
    const outcome = resolveBoardRequest({ kind, club, confidence, requests, seasonNumber: season });
    const budget = club.budget ?? defaultBudgetForTier(club.tier);
    const nextBudget = roundMoney(budget + outcome.grantedBudget);
    const currentTarget = get().getBoardTargetPosition();
    const nextTarget = outcome.harderTarget ? Math.max(1, currentTarget - 1) : currentTarget;
    const existingSeasonRequests = requests.filter((r) => r.seasonNumber === season).length;
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id ? { ...c, budget: nextBudget } : c,
        ),
      },
      boardRequests: [...requests, outcome.record],
      boardRequestsSeason: season,
      boardRequestsUsed: existingSeasonRequests + 1,
      boardTargetPosition: nextTarget,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    set({ activeSave: updatedSave, statusMessage: outcome.message });
    return { ok: outcome.accepted, message: outcome.message };
  },

  makeBoardPromise: async (kind, options = {}) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const season = save.world.seasonNumber;
    const promises = save.boardPromises ?? [];
    if (hasActiveBoardPromise(promises, season, kind)) {
      const message = 'You already made that promise this season.';
      set({ statusMessage: message });
      return { ok: false, message };
    }
    if (activeBoardPromiseCount(promises, season) >= TUNING.board.maxActivePromises) {
      const message = `You can have at most ${TUNING.board.maxActivePromises} active promises.`;
      set({ statusMessage: message });
      return { ok: false, message };
    }
    const managed = save.world.clubs.find((c) => c.id === save.managedClubId);
    const promise = createBoardPromise(kind, season, {
      ...options,
      targetMembers: managed ? fanGrowthTarget(managed) : undefined,
    });
    if (kind === 'cup_round') {
      const cupComp = getCupCompetition(save.world);
      const totalRounds = cupComp?.cup.totalRounds ?? 5;
      promise.targetRound = clamp(promise.targetRound ?? 1, 1, totalRounds);
    }
    const updatedSave: SaveGameData = {
      ...save,
      boardPromises: [...promises, promise],
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const label =
      kind === 'young_player_minutes'
        ? `give a U${TUNING.board.promiseYoungMaxAge + 1} player at least ${promise.targetMatches} matches`
        : kind === 'fan_growth'
          ? `grow the club to ${promise.targetMembers} members`
          : `reach cup round ${promise.targetRound}`;
    const message = `Promise made: ${label}.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  chooseSponsorDeal: async (offerId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const season = save.world.seasonNumber;
    const offers = generateSponsorOffers(club, save.world.seed, season);
    const offer = offers.find((o) => o.id === offerId);
    if (!offer) return { ok: false, message: 'That sponsor offer is no longer available.' };
    const nextDeal = {
      seasonNumber: season,
      slot: offer.slot,
      sponsorName: offer.sponsorName,
      basePerRound: offer.basePerRound,
      target: { ...offer.target },
      bonus: offer.bonus,
      penalty: offer.penalty,
    };
    const nextDeals = [
      ...(club.sponsorDeals ?? []).filter(
        (d) => !(d.seasonNumber === season && d.slot === offer.slot),
      ),
      nextDeal,
    ];
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id ? { ...c, sponsorDeals: nextDeals } : c,
        ),
      },
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `Signed ${offer.sponsorName} as ${SPONSOR_SLOT_LABELS[offer.slot].toLowerCase()}: €${offer.basePerRound}k per round, target ${offer.target.label}.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  setTicketPrice: async (ticketPriceId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, message: 'Managed club not found.' };
    const updatedSave: SaveGameData = {
      ...save,
      world: {
        ...save.world,
        clubs: save.world.clubs.map((c) =>
          c.id === club.id ? { ...c, ticketPriceId } : c,
        ),
      },
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `Ticket price set to ${ticketPriceId}.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  takeJobAtClub: async (clubId) => {
    const save = get().activeSave;
    if (!save) return;
    const club = save.world.clubs.find((c) => c.id === clubId);
    if (!club) return;
    const updatedSave: SaveGameData = {
      ...save,
      world: coachClub(save.world, clubId, save.coachingStyle),
      managedClubId: clubId,
      sacked: false,
      boardConfidence: TUNING.economy.confidenceAfterNewJob,
      boardTargetPosition: getBoardTarget(club, save.difficulty ?? 'normal', divisionSize(save.world, club.division)),
      boardCupTargetRound: getBoardCupTarget(club),
      seasonStartAttributes: snapshotAttributes(club),
      roundReview: undefined,
      jobOffers: [],
      boardRequestsUsed: 0,
      boardRequestsSeason: save.world.seasonNumber,
      boardPromises: (save.boardPromises ?? []).filter((p) => p.status !== 'active'),
      transferNegotiations: [],
      youthProspects: [],
      youthScoutSeason: undefined,
      youthLastMatchKey: undefined,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    set({
      activeSave: updatedSave,
      statusMessage: `You are the new manager of ${club.name}. The board gives you a fresh start.`,
    });
  },

  acceptJobOffer: async (clubId) => {
    const save = get().activeSave;
    if (!save) return { ok: false, message: 'No active save.' };
    const offer = (save.jobOffers ?? []).find((o) => o.clubId === clubId);
    if (!offer) return { ok: false, message: 'That job offer is no longer available.' };
    const club = save.world.clubs.find((c) => c.id === clubId);
    if (!club) return { ok: false, message: 'Club not found.' };
    const updatedSave: SaveGameData = {
      ...save,
      world: coachClub(save.world, clubId, save.coachingStyle),
      managedClubId: clubId,
      sacked: false,
      boardConfidence: TUNING.economy.confidenceAfterNewJob,
      boardTargetPosition: getBoardTarget(club, save.difficulty ?? 'normal', divisionSize(save.world, club.division)),
      boardCupTargetRound: getBoardCupTarget(club),
      seasonStartAttributes: snapshotAttributes(club),
      roundReview: undefined,
      jobOffers: [],
      boardRequestsUsed: 0,
      boardRequestsSeason: save.world.seasonNumber,
      boardPromises: (save.boardPromises ?? []).filter((p) => p.status !== 'active'),
      transferNegotiations: [],
      youthProspects: [],
      youthScoutSeason: undefined,
      youthLastMatchKey: undefined,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const message = `You accepted the job at ${club.name}. The board gives you a fresh start.`;
    set({ activeSave: updatedSave, statusMessage: message });
    return { ok: true, message };
  },

  dismissJobOffers: async () => {
    const save = get().activeSave;
    if (!save || !(save.jobOffers && save.jobOffers.length > 0)) return;
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    const updatedSave: SaveGameData = {
      ...save,
      jobOffers: [],
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    set({
      activeSave: updatedSave,
      statusMessage: club ? `You stay with ${club.name}.` : 'You stay with your club.',
    });
  },

  startNextSeason: async () => {
    const save = get().activeSave;
    if (!save) return;
    if (save.sacked) {
      set({ statusMessage: 'Take a new club before you start the next season.' });
      return;
    }
    const managedLeague = getLeagueForClub(save.world, save.managedClubId);
    // The top division ends with the Grand Final; lower divisions end with the table.
    const seasonDecided =
      managedLeague.division === 1
        ? Boolean(managedLeague.schedule.playoffs?.championClubId)
        : managedLeague.schedule.fixtures.every((f) => f.played);
    if (!seasonDecided) {
      set({
        statusMessage:
          managedLeague.division === 1
            ? 'Finish the Grand Final before starting the next season.'
            : 'Finish the league season before starting the next season.',
      });
      return;
    }
    const promotionPlayoff = getPromotionPlayoffCompetition(save.world);
    if (
      promotionPlayoff &&
      !promotionPlayoff.fixture.played &&
      (promotionPlayoff.fixture.homeClubId === save.managedClubId ||
        promotionPlayoff.fixture.awayClubId === save.managedClubId)
    ) {
      set({ statusMessage: 'Play the promotion play-off before starting the next season.' });
      return;
    }
    const expiringBeforeRollover =
      save.world.clubs
        .find((c) => c.id === save.managedClubId)
        ?.roster.filter((p) => isContractExpired(p, save.world.seasonNumber)).length ?? 0;
    const rng = new SeededRng((save.world.seed ^ (save.world.seasonNumber * 7919)) >>> 0);
    // Loan players return to their owner clubs before the season rollover.
    const loanResult = resolveLoanReturns(
      save.world,
      save.loanDeals ?? [],
      save.world.seasonNumber,
      save.managedClubId,
    );
    // The rollover includes AI clubs signing free agents; the market that is
    // left over is for the manager.
    const { world: rolledWorld, transferMarket: market } = advanceWorldToNextSeason(loanResult.world, rng, {
      excludeClubId: save.managedClubId,
    });
    // Pre-season window: AI clubs do basic transfer business before the new season.
    const aiWindow = runAiTransferWindow(
      rolledWorld,
      new SeededRng((save.world.seed ^ (rolledWorld.seasonNumber * 15485863)) >>> 0),
      save.managedClubId,
    );
    // Sponsor deals last one season; fresh offers appear in the new season.
    const nextWorld = {
      ...aiWindow.world,
      clubs: aiWindow.world.clubs.map((c) =>
        c.id === save.managedClubId ? { ...c, sponsorDeals: [] } : c,
      ),
    };
    const playingWorld = giveAiPlays(nextWorld, save.managedClubId);
    const nextManagedClub = playingWorld.clubs.find((c) => c.id === save.managedClubId);
    const oldClub = save.world.clubs.find((c) => c.id === save.managedClubId);
    const legacy =
      oldClub && nextManagedClub
        ? closeSeasonLegacy(save.playerCareers ?? {}, save.seasonPlayerStats, oldClub, nextManagedClub, save.world.seasonNumber)
        : null;
    const updatedSave: SaveGameData = {
      ...save,
      world: playingWorld,
      currentRound: 1,
      seasonPlayerStats: {},
      playerCareers: legacy?.careers ?? save.playerCareers,
      clubLegends: [...(save.clubLegends ?? []), ...(legacy?.legends ?? [])],
      matchSummaries: {},
      seasonHistory: save.seasonHistory ?? [],
      transferMarket: market,
      jobOffers: [],
      boardTargetPosition: nextManagedClub
        ? getBoardTarget(nextManagedClub, save.difficulty ?? 'normal', divisionSize(nextWorld, nextManagedClub.division))
        : save.boardTargetPosition,
      boardCupTargetRound: nextManagedClub ? getBoardCupTarget(nextManagedClub) : save.boardCupTargetRound,
      seasonStartAttributes: nextManagedClub ? snapshotAttributes(nextManagedClub) : {},
      boardRequestsUsed: 0,
      boardRequestsSeason: nextWorld.seasonNumber,
      youthProspects: [],
      youthScoutSeason: undefined,
      youthLastMatchKey: undefined,
      loanDeals: loanResult.loans,
      transferNegotiations: [],
      lastAiTransferKey: `${nextWorld.seasonNumber}:preseason`,
      roundReview: undefined,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const saveSlots = await listSaveSlots();
    const intakeCount = nextManagedClub
      ? nextManagedClub.roster.filter((p) => p.id.includes(`-intake-s${nextWorld.seasonNumber}-`)).length
      : 0;
    set({
      activeSave: updatedSave,
      saveSlots,
      activeTab: 'dashboard',
      liveFixtureId: null,
      statusMessage: `Season ${nextWorld.seasonNumber} is ready. Players aged and developed.${
        expiringBeforeRollover > 0
          ? ` ${expiringBeforeRollover} contract${expiringBeforeRollover === 1 ? '' : 's'} expired.`
          : ''
      }${intakeCount > 0 ? ` Youth intake: ${intakeCount} new ${intakeCount === 1 ? 'player' : 'players'}.` : ''}${
        loanResult.penalties.length > 0
          ? ` Loan promise missed: -€${loanResult.penalties.reduce((s, p) => s + p.amount, 0)}k.`
          : loanResult.returned.length > 0
            ? ` ${loanResult.returned.length} loan ${loanResult.returned.length === 1 ? 'player' : 'players'} returned.`
            : ''
      }`,
    });
  },

  getScoutReport: () => {
    const save = get().activeSave;
    if (!save) return null;
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    const fixture = get().getNextFixtureForManagedClub();
    if (!club || !fixture) return null;
    const oppId = fixture.homeClubId === club.id ? fixture.awayClubId : fixture.homeClubId;
    const opp = findClubById(save.world, oppId);
    return opp ? buildScoutReport(opp, club) : null;
  },

  getSeasonAwards: () => {
    const save = get().activeSave;
    if (!save) return [];
    return computeSeasonAwards(save.world, save.seasonPlayerStats);
  },

  updateManagedTactics: async (nextTactics) => {
    const save = get().activeSave;
    if (!save) return { ok: false, errors: ['No active save loaded.'] };
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return { ok: false, errors: ['Managed club not found.'] };
    const check = validateTeamTactics(club.roster, nextTactics);
    if (!check.valid) return { ok: false, errors: check.errors };

    const updatedWorld: LeagueWorld = {
      ...save.world,
      clubs: save.world.clubs.map((c) =>
        c.id === club.id ? { ...c, defaultTactics: structuredClone(nextTactics) } : c,
      ),
    };
    const updatedSave: SaveGameData = {
      ...save,
      world: updatedWorld,
      onboarding: save.onboarding ? { ...save.onboarding, tacticsSaved: true } : save.onboarding,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    set({ activeSave: updatedSave, statusMessage: 'Tactics saved.' });
    return { ok: true, errors: [] };
  },

  swapPlayers: async (playerAId, playerBId) => {
    const save = get().activeSave;
    const club = save?.world.clubs.find((c) => c.id === save.managedClubId);
    if (!save || !club) return { ok: false, message: 'No active save.' };
    const a = club.roster.find((p) => p.id === playerAId);
    const b = club.roster.find((p) => p.id === playerBId);
    if (!a || !b) return { ok: false, message: 'Player not found.' };
    const next = swapLineup(club.defaultTactics, a, b);
    if (!next) return { ok: false, message: 'Swap two players of the same gender, at least one of them in a vak.' };
    const errors = newLineupErrors(club.roster, club.defaultTactics, next);
    if (errors.length) return { ok: false, message: errors.join(' ') };
    const message = `Swapped ${a.firstName} ${a.lastName} and ${b.firstName} ${b.lastName}.`;
    await commitClub(set, save, { ...club, defaultTactics: next }, message);
    return { ok: true, message };
  },

  getNextFixtureForManagedClub: () => {
    const save = get().activeSave;
    if (!save) return null;
    const id = save.managedClubId;

    // Earliest unplayed fixture of the managed club across league, playoffs and cup.
    // In the same round a cup match comes before the league match.
    const order: Record<Fixture['stage'], number> = {
      supercup: 0,
      cup: 1,
      continental_cup: 1,
      regular: 2,
      promotion_playoff: 3,
      playoff_semi: 4,
      playoff_final: 5,
    };
    const upcoming = listAllFixtures(save.world)
      .filter((f) => !f.played && (f.homeClubId === id || f.awayClubId === id))
      .sort((a, b) => a.round - b.round || order[a.stage] - order[b.stage]);
    return upcoming[0] ?? null;
  },

  launchMatchDay: (fixtureId) => {
    set({ liveFixtureId: fixtureId, activeTab: 'match' });
  },

  recordCompletedMatch: async (fixtureId, result) => {
    const save = get().activeSave;
    if (!save) return;

    const world = structuredClone(save.world);
    const managedId = save.managedClubId;
    const clubMap = new Map(
      [...world.clubs, ...(world.internationalClubs ?? [])].map((c) => [c.id, c]),
    );
    const managedClub = clubMap.get(managedId);
    // Manager career: every match of the managed club counts for the win record and reputation.
    let nextManagerCareer = save.managerCareer ?? createManagerCareer(managedClub?.tier ?? 1);
    if (result.homeClubId === managedId || result.awayClubId === managedId) {
      const managedGoals = result.homeClubId === managedId ? result.homeGoals : result.awayGoals;
      const opponentGoals = result.homeClubId === managedId ? result.awayGoals : result.homeGoals;
      nextManagerCareer = applyManagerMatch(
        nextManagerCareer,
        managedGoals > opponentGoals ? 'win' : managedGoals === opponentGoals ? 'draw' : 'loss',
      );
    }
    let nextJobOffers: JobOffer[] = save.jobOffers ?? [];
    // AI clubs get a fit squad (and valid tactics) before their fixture is simulated.
    const ensureAvailable = (club: Club) => {
      if (club.id !== managedId) ensureClubAvailable(club);
    };
    // The league competition of the managed club (Division 1 or Division 2).
    const managedLeague = getLeagueForClub(world, managedId);
    const schedule = managedLeague.schedule;
    let targetRound = save.currentRound;
    let recordedFixture: Fixture | undefined;

    const nextSummaries = { ...save.matchSummaries };
    const simulatedResults: MatchResult[] = [];
    const reviewedFixtures: Fixture[] = [];
    let nextPlayerStats = save.seasonPlayerStats;

    // Marks a fixture as played and records its result, summary, player totals and review line.
    const recordPlayed = (f: Fixture, res: MatchResult) => {
      f.played = true;
      f.result = {
        homeGoals: res.homeGoals,
        awayGoals: res.awayGoals,
        wentToOvertime: res.wentToOvertime,
        seed: res.seed,
      };
      reviewedFixtures.push(f);
      nextSummaries[f.id] = buildSummary(f, res);
      simulatedResults.push(res);
      nextPlayerStats = accumulatePlayerStats(nextPlayerStats, world, res);
    };

    // Find the fixture in any competition (league, league playoffs or cup).
    const allFixturesNow = listAllFixtures(world);
    for (const f of allFixturesNow) {
      if (f.id === fixtureId) {
        targetRound = f.round;
        recordedFixture = f;
        break;
      }
    }
    // Wages and weekly recovery/training run once per league round, also when
    // the managed club plays a cup match and a league match in the same round.
    const roundAlreadyStarted = recordedFixture
      ? allFixturesNow.some((f) => f.round === targetRound && f.played)
      : false;
    if (recordedFixture) recordPlayed(recordedFixture, result);

    // Auto-simulate the remaining AI league matches of this round and earlier in
    // every division, so all tables stay in sync. Fixtures of the managed club
    // are never simulated here.
    if (recordedFixture && recordedFixture.stage === 'regular') {
      for (const comp of getLeagueCompetitions(world)) {
        for (const f of comp.schedule.fixtures) {
          if (f.round > targetRound || f.played) continue;
          if (f.homeClubId === managedId || f.awayClubId === managedId) continue;
          const home = clubMap.get(f.homeClubId)!;
          const away = clubMap.get(f.awayClubId)!;
          ensureAvailable(home);
          ensureAvailable(away);
          const aiRes = simulateMatch(home, away, { seed: buildNextFixtureSeed(world.seed, f) });
          recordPlayed(f, aiRes);
        }
      }
    }

    // Super Cup (season opener): simulate it once when the managed club is not in it.
    const superCupComp = getSuperCupCompetition(world);
    if (superCupComp) {
      const sc = superCupComp.fixture;
      const involvesManaged = sc.homeClubId === managedId || sc.awayClubId === managedId;
      if (!sc.played && !involvesManaged) {
        const scHome = clubMap.get(sc.homeClubId)!;
        const scAway = clubMap.get(sc.awayClubId)!;
        ensureAvailable(scHome);
        ensureAvailable(scAway);
        const scRes = simulateMatch(scHome, scAway, {
          seed: buildNextFixtureSeed(world.seed, sc),
          allowDraw: false,
        });
        recordPlayed(sc, scRes);
      }
    }

    // Promotion play-off: exists once both divisions finish the regular season.
    // AI clubs play it straight away; the manager plays it on Match Day.
    const promotionPlayoff = ensurePromotionPlayoff(world);
    if (promotionPlayoff) {
      const pf = promotionPlayoff.fixture;
      const involvesManaged = pf.homeClubId === managedId || pf.awayClubId === managedId;
      if (!pf.played && !involvesManaged) {
        const pfHome = clubMap.get(pf.homeClubId)!;
        const pfAway = clubMap.get(pf.awayClubId)!;
        ensureAvailable(pfHome);
        ensureAvailable(pfAway);
        const pfRes = simulateMatch(pfHome, pfAway, {
          seed: buildNextFixtureSeed(world.seed, pf),
          allowDraw: false,
        });
        recordPlayed(pf, pfRes);
      }
    }

    // Top division: regular season -> Playoffs -> Grand Final -> Champion.
    // Lower divisions have no playoffs: the table winner is the champion.
    const allRegularDone = schedule.fixtures.every((f) => f.played);
    if (managedLeague.division === 1 && allRegularDone && !schedule.playoffs) {
      const leagueIds = world.clubs
        .filter((c) => c.division === managedLeague.division)
        .map((c) => c.id);
      const standings = computeStandings(leagueIds, schedule.fixtures);
      schedule.playoffs = generatePlayoffBracket(
        standings,
        world.seasonNumber,
        schedule.totalRegularRounds + 1,
        leagueFixturePrefix(managedLeague.division),
      );
    }

    const simulatePlayoffFixture = (pf: Fixture) => {
      const pfHome = clubMap.get(pf.homeClubId)!;
      const pfAway = clubMap.get(pf.awayClubId)!;
      ensureAvailable(pfHome);
      ensureAvailable(pfAway);
      const aiRes = simulateMatch(pfHome, pfAway, {
        seed: buildNextFixtureSeed(world.seed, pf),
        allowDraw: false,
      });
      recordPlayed(pf, aiRes);
    };

    if (schedule.playoffs) {
      const p = schedule.playoffs;
      // When the regular season just finished (or only an AI club is left in the
      // bracket), simulate all remaining playoff fixtures so the season can end.
      if (recordedFixture?.stage === 'playoff_semi') {
        for (const sf of [p.semi1, p.semi2]) {
          if (!sf.played) simulatePlayoffFixture(sf);
        }
      }
      if (p.semi1.played && p.semi2.played && !p.final) {
        schedule.playoffs = advancePlayoffsToFinal(p, schedule.totalRegularRounds + 2);
      }
      const managedStillAlive = ((): boolean => {
        const cur = schedule.playoffs;
        const final = cur.final;
        if (!final) {
          return [cur.semi1, cur.semi2].some(
            (sf) => !sf.played && (sf.homeClubId === managedId || sf.awayClubId === managedId),
          );
        }
        // After a semi-final, the final is still to be played for the managed club.
        return recordedFixture?.stage !== 'playoff_final' && !final.played &&
          (final.homeClubId === managedId || final.awayClubId === managedId) &&
          recordedFixture?.stage === 'playoff_semi';
      })();
      if (recordedFixture?.stage === 'regular' || recordedFixture?.stage === 'playoff_semi') {
        if (!managedStillAlive) {
          const cur = schedule.playoffs;
          for (const sf of [cur.semi1, cur.semi2]) {
            if (!sf.played) simulatePlayoffFixture(sf);
          }
          if (cur.semi1.played && cur.semi2.played && !cur.final) {
            schedule.playoffs = advancePlayoffsToFinal(cur, schedule.totalRegularRounds + 2);
          }
          const fin = schedule.playoffs.final;
          if (fin && !fin.played) simulatePlayoffFixture(fin);
        }
      }
      if (schedule.playoffs.final?.played && schedule.playoffs.final.result) {
        const fin = schedule.playoffs.final;
        schedule.playoffs.championClubId =
          fin.result!.homeGoals > fin.result!.awayGoals ? fin.homeClubId : fin.awayClubId;
      }
    }

    // Top division playoffs (when the manager is in another division): run them
    // with AI results once the regular season is complete. Lower divisions have
    // no playoffs.
    for (const comp of getLeagueCompetitions(world)) {
      if (comp.id === managedLeague.id || comp.division !== 1) continue;
      const s = comp.schedule;
      if (!s.fixtures.every((f) => f.played)) continue;
      if (!s.playoffs) {
        const compIds = world.clubs.filter((c) => c.division === comp.division).map((c) => c.id);
        s.playoffs = generatePlayoffBracket(
          computeStandings(compIds, s.fixtures),
          world.seasonNumber,
          s.totalRegularRounds + 1,
          leagueFixturePrefix(comp.division),
        );
      }
      const p = s.playoffs;
      for (const sf of [p.semi1, p.semi2]) {
        if (!sf.played) simulatePlayoffFixture(sf);
      }
      if (p.semi1.played && p.semi2.played && !p.final) {
        s.playoffs = advancePlayoffsToFinal(p, s.totalRegularRounds + 2);
      }
      const fin = s.playoffs.final;
      if (fin && !fin.played) simulatePlayoffFixture(fin);
      if (s.playoffs.final?.played && s.playoffs.final.result) {
        const f = s.playoffs.final;
        s.playoffs.championClubId = f.result!.homeGoals > f.result!.awayGoals ? f.homeClubId : f.awayClubId;
      }
    }

    // Cup: play the other cup fixtures of the due cup rounds (AI clubs only) and
    // draw the next round when a round is complete. The managed club's own cup
    // fixtures stay unplayed so the manager can play them on Match Day.
    const cupComp = getCupCompetition(world);
    let cupPrizePaid: ReturnType<typeof payCupPrize> = null;
    let cupRoundPayments: ReturnType<typeof payCupRoundPrizes> = [];
    if (cupComp) {
      progressCup(
        cupComp,
        world.seasonNumber,
        schedule.totalRegularRounds,
        targetRound,
        (cf) => {
          const cfHome = clubMap.get(cf.homeClubId)!;
          const cfAway = clubMap.get(cf.awayClubId)!;
          ensureAvailable(cfHome);
          ensureAvailable(cfAway);
          const aiRes = simulateMatch(cfHome, cfAway, {
            seed: buildNextFixtureSeed(world.seed, cf),
            allowDraw: false,
          });
          recordPlayed(cf, aiRes);
        },
        managedId,
      );
      // Pay the cup prize money once: a prize for each round won, then the
      // winner and runner-up prizes when the final is decided.
      cupRoundPayments = payCupRoundPrizes(world, cupComp);
      cupPrizePaid = payCupPrize(world, cupComp);
    }

    // Continental Cup: play the other continental fixtures of due rounds (AI clubs
    // and international guests only) and pay the round and final prizes.
    const continentalComp = getContinentalCupCompetition(world);
    let continentalPrizePaid: ReturnType<typeof payContinentalPrize> = null;
    if (continentalComp) {
      progressContinentalCup(
        continentalComp,
        world.seasonNumber,
        schedule.totalRegularRounds,
        targetRound,
        (cf) => {
          const cfHome = clubMap.get(cf.homeClubId)!;
          const cfAway = clubMap.get(cf.awayClubId)!;
          ensureAvailable(cfHome);
          ensureAvailable(cfAway);
          const aiRes = simulateMatch(cfHome, cfAway, {
            seed: buildNextFixtureSeed(world.seed, cf),
            allowDraw: false,
          });
          recordPlayed(cf, aiRes);
        },
        managedId,
      );
      payContinentalRoundPrizes(world, continentalComp);
      continentalPrizePaid = payContinentalPrize(world, continentalComp);
    }

    // Post-match conditions: fitness load, recovery, injuries, form, morale and training.
    const postRng = new SeededRng(
      (world.seed ^ (world.seasonNumber * 7919) ^ (targetRound * 104729) ^ result.seed) >>> 0,
    );
    const conditionReport: ConditionReport = { injuries: [], trainingGains: [] };
    applyPostMatchConditions(world, simulatedResults, postRng, conditionReport, !roundAlreadyStarted);
    // Match income, gate income, sponsor income and weekly wages for every club.
    const cupHomeClubIds = reviewedFixtures
      .filter((f) => f.stage === 'cup' || f.stage === 'continental_cup')
      .map((f) => f.homeClubId);
    const economy = applyRoundEconomy(world, simulatedResults, postRng, {
      chargeWages: !roundAlreadyStarted,
      cupHomeClubIds,
    });
    const managedWagesPaid = economy.wagesByClub[managedId] ?? 0;
    const managedAttendance = economy.attendanceByClub[managedId] ?? 0;
    const managedGateIncome = economy.gateByClub[managedId] ?? 0;
    const managedSponsorIncome = economy.sponsorByClub[managedId] ?? 0;
    const managedMatchIncome = economy.matchIncomeByClub[managedId] ?? 0;
    const managedUpkeep = economy.upkeepByClub[managedId] ?? 0;
    const managedStaffWages = economy.staffWagesByClub[managedId] ?? 0;
    const managedDerby = recordedFixture
      ? isDerbyClubs(
          clubMap.get(recordedFixture.homeClubId),
          clubMap.get(recordedFixture.awayClubId),
        )
      : false;

    // Record season history, awards and prize money once the managed division
    // is decided (Grand Final in Division 1, final table in lower divisions).
    const history: SeasonHistoryEntry[] = [...(save.seasonHistory ?? [])];
    let confidenceAfterSeason: number | undefined;
    let sackedAfterSeason: boolean | undefined;
    let nextBoardPromises: BoardPromise[] = save.boardPromises ?? [];
    let boardPromiseResults: string[] | undefined;
    let sponsorDealResults: SeasonHistoryEntry['managedSponsorDeals'];
    let sponsorDealNet: number | undefined;
    const leagueCompsNow = getLeagueCompetitions(world);
    const managedDivision = managedClub?.division ?? 1;
    const standingsByDivision = new Map(
      leagueCompsNow.map((comp) => [
        comp.division,
        computeStandings(
          world.clubs.filter((c) => c.division === comp.division).map((c) => c.id),
          comp.schedule.fixtures,
        ),
      ]),
    );
    const compFinished = (comp: LeagueCompetition) => comp.schedule.fixtures.every((f) => f.played);
    const compRunnerUp = (comp: LeagueCompetition): string | undefined => {
      if (comp.division > 1) return standingsByDivision.get(comp.division)?.[1]?.clubId;
      const final = comp.schedule.playoffs?.final;
      if (!final?.result) return undefined;
      return final.result.homeGoals > final.result.awayGoals ? final.awayClubId : final.homeClubId;
    };
    const compChampion = (comp: LeagueCompetition): string | undefined => {
      if (comp.division > 1) {
        return compFinished(comp) ? standingsByDivision.get(comp.division)?.[0]?.clubId : undefined;
      }
      return comp.schedule.playoffs?.championClubId;
    };
    const champion = compChampion(managedLeague);
    if (champion && !history.some((h) => h.seasonNumber === world.seasonNumber)) {
      const managedComp = leagueCompsNow.find((c) => c.division === managedDivision) ?? managedLeague;
      const standings = standingsByDivision.get(managedDivision)!;
      const runnerUp = compRunnerUp(managedComp);
      const managedIndex = standings.findIndex((row) => row.clubId === managedId);
      const managedPosition = managedIndex >= 0 ? managedIndex + 1 : undefined;
      const targetPosition =
        save.boardTargetPosition ??
        (managedClub
          ? getBoardTarget(managedClub, save.difficulty ?? 'normal', standings.length)
          : undefined);
      const targetMet =
        managedPosition !== undefined && targetPosition !== undefined
          ? isBoardTargetMet(managedPosition, targetPosition)
          : undefined;
      const boardBonus = targetMet !== undefined ? applyBoardBonus(world, managedId, targetMet) : undefined;
      const spots = TUNING.competition.promotionSpots;
      const maxDivision = Math.max(...leagueCompsNow.map((c) => c.division));
      const managedPromoted =
        managedDivision > 1 && managedPosition !== undefined && managedPosition <= spots;
      const managedRelegated =
        managedDivision < maxDivision &&
        managedPosition !== undefined &&
        managedPosition > standings.length - spots;

      // Whole-world summary: every division's champion, runner-up and table,
      // the promoted and relegated clubs, and both cup finalists.
      const divisionResults: NonNullable<SeasonHistoryEntry['divisionResults']> = [];
      const tables: NonNullable<SeasonHistoryEntry['tables']> = [];
      const promotedClubIds: string[] = [];
      const relegatedClubIds: string[] = [];
      for (const comp of leagueCompsNow) {
        const rows = standingsByDivision.get(comp.division) ?? [];
        if (rows.length === 0) continue;
        tables.push({
          division: comp.division,
          standings: rows.map((row, idx) => ({ clubId: row.clubId, position: idx + 1, points: row.points })),
        });
        const divisionChampion = compChampion(comp);
        if (!divisionChampion) continue;
        divisionResults.push({
          division: comp.division,
          championClubId: divisionChampion,
          runnerUpClubId: compRunnerUp(comp),
        });
        if (!compFinished(comp)) continue;
        const count = Math.min(spots, rows.length);
        if (comp.division > 1) promotedClubIds.push(...rows.slice(0, count).map((r) => r.clubId));
        if (comp.division < maxDivision) {
          relegatedClubIds.push(...rows.slice(rows.length - count).map((r) => r.clubId));
        }
      }
      const cupNow = getCupCompetition(world);
      const cupFinal = cupNow?.cup.rounds[cupNow.cup.rounds.length - 1]?.fixtures[0];
      const cupRunnerUpClubId =
        cupNow?.cup.winnerClubId && cupFinal?.result
          ? cupFinal.homeClubId === cupNow.cup.winnerClubId
            ? cupFinal.awayClubId
            : cupFinal.homeClubId
          : undefined;
      const boardCupTargetRound = save.boardCupTargetRound ?? (managedClub ? getBoardCupTarget(managedClub) : undefined);
      const boardCupTargetMet =
        cupNow && boardCupTargetRound !== undefined
          ? cupTargetMet(cupNow, managedId, boardCupTargetRound)
          : undefined;
      // Sponsor bonus when the club met its board cup target.
      const sponsorBonus = boardCupTargetMet === true ? TUNING.economy.sponsorCupBonus : 0;
      if (sponsorBonus > 0) {
        world.clubs = world.clubs.map((c) =>
          c.id === managedId
            ? { ...c, budget: roundMoney((c.budget ?? defaultBudgetForTier(c.tier)) + sponsorBonus) }
            : c,
        );
      }
      // Sponsor deal targets: pay bonuses and apply cuts at season end.
      const dealClub = managedClub ?? world.clubs.find((c) => c.id === managedId);
      const dealEval = dealClub
        ? evaluateSponsorDeals(dealClub, {
            seasonNumber: world.seasonNumber,
            leaguePosition: managedPosition,
            cupReachedRound: cupReachedRound(cupNow, managedId),
          })
        : undefined;
      if (dealEval && dealEval.results.length > 0) {
        sponsorDealResults = dealEval.results;
        sponsorDealNet = dealEval.totalChange;
        if (dealEval.totalChange !== 0) {
          world.clubs = world.clubs.map((c) =>
            c.id === managedId
              ? {
                  ...c,
                  budget: roundMoney(
                    Math.max(0, (c.budget ?? defaultBudgetForTier(c.tier)) + dealEval.totalChange),
                  ),
                }
              : c,
          );
        }
      }
      // Board promises: keeping raises confidence, failing lowers it.
      const promiseEval = evaluateBoardPromises(nextBoardPromises, {
        seasonNumber: world.seasonNumber,
        club: managedClub ?? world.clubs.find((c) => c.id === managedId)!,
        seasonPlayerStats: nextPlayerStats,
        cup: cupNow,
        cupTargetRound: boardCupTargetRound,
      });
      nextBoardPromises = promiseEval.promises;
      boardPromiseResults = promiseEval.results;
      // Board confidence: rises when targets are met, falls when they are missed.
      const confidenceAfter = clamp(
        nextBoardConfidence(save.boardConfidence ?? TUNING.economy.confidenceStart, {
          leagueTargetMet: targetMet,
          cupTargetMet: boardCupTargetMet,
        }) + promiseEval.confidenceDelta,
        0,
        100,
      );
      confidenceAfterSeason = confidenceAfter;
      sackedAfterSeason = isSackedByBoard(confidenceAfter);
      // Super Cup winner of the season that just ended (it was played before round 1).
      const superCupNow = getSuperCupCompetition(world);
      const superCupWinnerClubId =
        superCupNow?.fixture.played && superCupNow.fixture.result
          ? superCupNow.fixture.result.homeGoals > superCupNow.fixture.result.awayGoals
            ? superCupNow.fixture.homeClubId
            : superCupNow.fixture.awayClubId
          : undefined;
      // Continental Cup winner and runner-up of the season that just ended.
      const continentalNow = getContinentalCupCompetition(world);
      const continentalFinal = continentalNow?.cup.rounds[continentalNow.cup.rounds.length - 1]?.fixtures[0];
      const continentalWinnerClubId = continentalNow?.cup.winnerClubId;
      const continentalRunnerUpClubId =
        continentalWinnerClubId && continentalFinal?.result
          ? continentalFinal.homeClubId === continentalWinnerClubId
            ? continentalFinal.awayClubId
            : continentalFinal.homeClubId
          : undefined;
      // Manager season record: targets, trophies, promotion and new job offers from bigger clubs.
      const managedDivisionChampion = standingsByDivision.get(managedDivision)?.[0]?.clubId;
      const leagueTitle = managedDivision === 1 ? champion === managedId : managedDivisionChampion === managedId;
      const cupWin = cupNow?.cup.winnerClubId === managedId;
      const continentalWin = continentalWinnerClubId === managedId;
      const superCupWin = superCupWinnerClubId === managedId;
      nextManagerCareer = applyManagerSeason(nextManagerCareer, {
        leagueTargetMet: targetMet,
        cupTargetMet: boardCupTargetMet,
        leagueTitle,
        cupWin,
        continentalWin,
        superCupWin,
        promoted: managedPromoted,
      });
      nextJobOffers = sackedAfterSeason ? [] : generateJobOffers(nextManagerCareer, world, managedId);
      // Season top scorers with names, for the all-time records.
      const scorerLookup = new Map<string, { name: string; clubName: string }>();
      for (const c of world.clubs) {
        for (const p of c.roster) {
          scorerLookup.set(p.id, { name: `${p.firstName} ${p.lastName}`, clubName: c.name });
        }
      }
      const topScorers = Object.values(nextPlayerStats)
        .filter((st) => st.goals > 0 && scorerLookup.has(st.playerId))
        .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
        .slice(0, 10)
        .map((st) => ({
          playerId: st.playerId,
          playerName: scorerLookup.get(st.playerId)!.name,
          clubName: scorerLookup.get(st.playerId)!.clubName,
          goals: st.goals,
        }));
      const managedScorer = Object.values(nextPlayerStats)
        .filter((st) => st.clubId === managedId && st.goals > 0 && scorerLookup.has(st.playerId))
        .sort((a, b) => b.goals - a.goals || b.assists - a.assists)[0];
      const managedTopScorer = managedScorer
        ? {
            playerId: managedScorer.playerId,
            playerName: scorerLookup.get(managedScorer.playerId)!.name,
            goals: managedScorer.goals,
          }
        : undefined;
      const managedPoints = managedIndex >= 0 ? standings[managedIndex]!.points : undefined;

      history.push({
        seasonNumber: world.seasonNumber,
        championClubId: champion,
        runnerUpClubId: runnerUp,
        awards: computeSeasonAwards(world, nextPlayerStats),
        standings: standings.map((row, idx) => ({
          clubId: row.clubId,
          position: idx + 1,
          points: row.points,
        })),
        boardTargetPosition: targetPosition,
        boardTargetMet: targetMet,
        managedPosition,
        managedPrize:
          managedPosition !== undefined ? leaguePrizeForPosition(managedIndex, managedDivision) : undefined,
        managedBoardBonus: boardBonus,
        cupWinnerClubId: cupNow?.cup.winnerClubId,
        cupRunnerUpClubId,
        continentalCupWinnerClubId: continentalWinnerClubId,
        continentalCupRunnerUpClubId: continentalRunnerUpClubId,
        superCupWinnerClubId,
        topScorers,
        boardConfidence: confidenceAfter,
        managedSponsorBonus: sponsorBonus > 0 ? sponsorBonus : undefined,
        divisionResults,
        tables,
        promotedClubIds,
        relegatedClubIds,
        boardCupTargetRound,
        boardCupTargetMet,
        managedDivision,
        managedClubId: managedId,
        managedPoints,
        managedTopScorer,
        managedPromoted,
        managedRelegated,
        managedSponsorDeals: sponsorDealResults,
        managedSponsorDealNet: sponsorDealNet,
      });
      // Prize money by final league position for every division.
      for (const comp of leagueCompsNow) {
        applySeasonPrizeMoney(world, standingsByDivision.get(comp.division)!, comp.division);
      }
    }
    // When the promotion play-off is decided later, update the saved season entry.
    patchHistoryWithPlayoff(history, world, world.seasonNumber, managedId);

    // Summary of this round for the Dashboard: results, injuries, training and wages.
    const finalManagedClub = world.clubs.find((c) => c.id === managedId);
    const reviewTarget =
      save.boardTargetPosition ??
      (managedClub ? getBoardTarget(managedClub, save.difficulty ?? 'normal', divisionSize(world, managedDivision)) : 1);
    // Review results: the managed division's round plus cup matches (not other divisions).
    const managedLeagueIds = new Set(schedule.fixtures.map((f) => f.id));
    if (schedule.playoffs) {
      managedLeagueIds.add(schedule.playoffs.semi1.id);
      managedLeagueIds.add(schedule.playoffs.semi2.id);
      if (schedule.playoffs.final) managedLeagueIds.add(schedule.playoffs.final.id);
    }
    const cupRoundForReview =
      recordedFixture?.stage === 'cup'
        ? getCupCompetition(world)?.cup.rounds.find((r) => r.fixtures.some((f) => f.id === recordedFixture!.id))
            ?.name
        : undefined;
    const cupFinalPrize = cupPrizePaid
      ? cupPrizePaid.winnerClubId === managedId
        ? cupPrizePaid.winnerPrize
        : cupPrizePaid.runnerUpClubId === managedId
          ? cupPrizePaid.runnerUpPrize
          : 0
      : 0;
    const cupRoundPrizeWon = cupRoundPayments
      .filter((p) => p.clubId === managedId)
      .reduce((sum, p) => sum + p.amount, 0);
    const managedCupPrize = cupFinalPrize + cupRoundPrizeWon;
    const matchReview: RoundReview = {
      seasonNumber: world.seasonNumber,
      round: targetRound,
      isPlayoff:
        recordedFixture?.stage === 'playoff_semi' ||
        recordedFixture?.stage === 'playoff_final' ||
        recordedFixture?.stage === 'promotion_playoff',
      isSuperCup: recordedFixture?.stage === 'supercup',
      cupRound: cupRoundForReview,
      cupPrizeWon: managedCupPrize > 0 ? managedCupPrize : undefined,
      attendance: managedAttendance > 0 ? managedAttendance : undefined,
      gateIncome: managedGateIncome > 0 ? managedGateIncome : undefined,
      sponsorIncome: managedSponsorIncome,
      results: reviewedFixtures
        .filter(
          (f) =>
            f.stage === 'cup' ||
            f.stage === 'continental_cup' ||
            f.stage === 'supercup' ||
            f.stage === 'promotion_playoff' ||
            managedLeagueIds.has(f.id),
        )
        .map((f) => ({
          homeClubId: f.homeClubId,
          awayClubId: f.awayClubId,
          homeGoals: f.result!.homeGoals,
          awayGoals: f.result!.awayGoals,
        })),
      injuries: conditionReport.injuries.filter((i) => i.clubId === managedId),
      trainingGains: conditionReport.trainingGains.filter((g) => g.clubId === managedId),
      wagesPaid: managedWagesPaid,
      budgetAfter: finalManagedClub?.budget ?? 0,
      boardTargetPosition: reviewTarget,
      promiseResults: boardPromiseResults,
      matchIncome: managedMatchIncome,
      upkeep: managedUpkeep,
      conditions: finalManagedClub ? roundConditions(finalManagedClub, currentWeather(world)) : undefined,
      venueIncome: economy.venueByClub[managedId] || undefined,
      merchIncome: economy.merchByClub[managedId] || undefined,
      staffWages: managedStaffWages,
      isDerby: managedDerby || undefined,
      sponsorDealResults,
      sponsorDealNet,
    };

    const nextRoundValue = Math.min(schedule.totalRegularRounds + 2, targetRound + 1);
    const nextLoanDeals = tickLoanMinutes(save.loanDeals ?? [], managedId, simulatedResults);
    // Winter break: once the first half of the league is played, everyone rests.
    let nextCalendar = seasonCalendar(save);
    const half = winterBreakAfterRound(schedule.totalRegularRounds);
    if (!nextCalendar.winterBreakDone && schedule.fixtures.every((f) => f.round > half || f.played)) {
      for (const c of [...world.clubs, ...(world.internationalClubs ?? [])]) applyWinterRest(c);
      nextCalendar = { ...nextCalendar, winterBreakDone: true };
    }
    const reserves = conditionReport.reserves?.[managedId];

    let finalWorld = world;
    let nextLastAiTransferKey = save.lastAiTransferKey;
    const nextWindow = getTransferWindow(world, nextRoundValue);
    if (nextWindow.id === 'midseason' && nextWindow.open) {
      const aiKey = `${world.seasonNumber}:midseason`;
      if (save.lastAiTransferKey !== aiKey) {
        const aiWindow = runAiTransferWindow(
          world,
          new SeededRng((world.seed ^ (world.seasonNumber * 15485863) ^ 0x51a7) >>> 0),
          managedId,
        );
        finalWorld = aiWindow.world;
        nextLastAiTransferKey = aiKey;
      }
    }
    const updatedSave: SaveGameData = {
      ...save,
      world: finalWorld,
      currentRound: nextRoundValue,
      calendar: nextCalendar,
      reserveReport: reserves ? { ...reserves, season: world.seasonNumber, round: targetRound } : save.reserveReport,
      loanDeals: nextLoanDeals,
      lastAiTransferKey: nextLastAiTransferKey,
      seasonPlayerStats: nextPlayerStats,
      matchSummaries: nextSummaries,
      seasonHistory: history,
      onboarding: save.onboarding ? { ...save.onboarding, firstMatchPlayed: true } : save.onboarding,
      roundReview: mergeRoundReview(save.roundReview, matchReview),
      boardConfidence: confidenceAfterSeason ?? save.boardConfidence ?? TUNING.economy.confidenceStart,
      sacked: sackedAfterSeason ?? save.sacked ?? false,
      managerCareer: nextManagerCareer,
      jobOffers: nextJobOffers,
      boardPromises: nextBoardPromises,
      version: SAVE_VERSION,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    const saveSlots = await listSaveSlots();
    const cupWinnerName = cupPrizePaid
      ? findClubById(world, cupPrizePaid.winnerClubId)?.name
      : undefined;
    const continentalWinnerName = continentalPrizePaid
      ? findClubById(world, continentalPrizePaid.winnerClubId)?.name
      : undefined;
    const prizeMessage = cupPrizePaid
      ? ` ${cupComp?.name ?? 'Cup'} winner: ${cupWinnerName ?? 'Unknown'} (+€${cupPrizePaid.winnerPrize}k).`
      : continentalPrizePaid
        ? ` ${continentalComp?.name ?? 'Continental Cup'} winner: ${continentalWinnerName ?? 'Unknown'} (+€${continentalPrizePaid.winnerPrize}k).`
        : '';
    set({
      activeSave: updatedSave,
      saveSlots,
      statusMessage: `Result saved: ${result.homeGoals}–${result.awayGoals}.${prizeMessage}`,
    });
  },

  simulateRestOfRound: async (excludeFixtureId) => {
    const save = get().activeSave;
    if (!save) return;
    const world = structuredClone(save.world);
    const managedSchedule = getLeagueForClub(world, save.managedClubId).schedule;
    const nextUnplayed = managedSchedule.fixtures
      .filter((f) => !f.played)
      .sort((a, b) => a.round - b.round)[0];
    if (!nextUnplayed) return;

    const round = nextUnplayed.round;
    const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
    let nextPlayerStats = save.seasonPlayerStats;
    const nextSummaries = { ...save.matchSummaries };

    for (const f of managedSchedule.fixtures) {
      if (f.round !== round || f.played || f.id === excludeFixtureId) continue;
      const fHome = clubMap.get(f.homeClubId)!;
      const fAway = clubMap.get(f.awayClubId)!;
      if (fHome.id !== save.managedClubId) ensureClubAvailable(fHome);
      if (fAway.id !== save.managedClubId) ensureClubAvailable(fAway);
      const res = simulateMatch(fHome, fAway, {
        seed: buildNextFixtureSeed(world.seed, f),
      });
      f.played = true;
      f.result = {
        homeGoals: res.homeGoals,
        awayGoals: res.awayGoals,
        wentToOvertime: res.wentToOvertime,
        seed: res.seed,
      };
      nextPlayerStats = accumulatePlayerStats(nextPlayerStats, world, res);
      nextSummaries[f.id] = buildSummary(f, res);
    }

    const updatedSave: SaveGameData = {
      ...save,
      world,
      seasonPlayerStats: nextPlayerStats,
      matchSummaries: nextSummaries,
      updatedAt: new Date().toISOString(),
    };
    await putSaveGame(updatedSave);
    set({ activeSave: updatedSave });
  },

  advanceNextRoundAiOnly: async () => {
    const save = get().activeSave;
    if (!save) return;
    const nextFix = get().getNextFixtureForManagedClub();
    if (!nextFix) return;
    const world = structuredClone(save.world);
    const home = findClubById(world, nextFix.homeClubId)!;
    const away = findClubById(world, nextFix.awayClubId)!;
    if (home.id !== save.managedClubId) ensureClubAvailable(home);
    if (away.id !== save.managedClubId) ensureClubAvailable(away);
    const res = simulateMatch(home, away, {
      seed: buildNextFixtureSeed(save.world.seed, nextFix),
      allowDraw: nextFix.stage === 'regular',
    });
    await get().recordCompletedMatch(nextFix.id, res);
  },

  getManagedClub: () => {
    const save = get().activeSave;
    if (!save) return null;
    return save.world.clubs.find((c) => c.id === save.managedClubId) ?? null;
  },

  getBoardTargetPosition: () => {
    const save = get().activeSave;
    if (!save) return 1;
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    if (!club) return 1;
    return save.boardTargetPosition ?? getBoardTarget(club, save.difficulty ?? 'normal', divisionSize(save.world, club.division));
  },

  getStandings: (division) => {
    const save = get().activeSave;
    if (!save) return [];
    const club = save.world.clubs.find((c) => c.id === save.managedClubId);
    const targetDivision = division ?? club?.division ?? 1;
    const comp =
      getDivisionCompetition(save.world, targetDivision) ?? getLeagueForClub(save.world, save.managedClubId);
    const ids = save.world.clubs.filter((c) => c.division === targetDivision).map((c) => c.id);
    return computeStandings(ids, comp.schedule.fixtures);
  },
}));

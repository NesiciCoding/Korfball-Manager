import type {
  BoardPromise,
  BoardRequestRecord,
  DifficultyId,
  InjuryReport,
  JobOffer,
  LeagueWorld,
  ManagerCareerRecord,
  MatchEvent,
  PlayerAttributes,
  PlayerMatchStats,
  SeasonHistoryEntry,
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

/** Version 19 put the career on the Dutch indoor pyramid. Older saves cannot be loaded. */
export const SAVE_VERSION = 19;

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
  /** Team the manager takes over at the start of next season. */
  pendingTeamId?: string;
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
      resolve(raw && isSupportedSave(raw) ? raw : null);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read save game'));
  });
}

/** True for saves of the current format. */
export function isSupportedSave(save: Partial<SaveGameData>): boolean {
  return (save.version ?? 0) >= SAVE_VERSION && Boolean(save.world?.pyramid);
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
    if (!isSupportedSave(parsed)) {
      return { ok: false, error: 'This save is from an older version of the game. Start a new career.' };
    }
    const world = parsed.world;
    if (!Array.isArray(world.clubs) || world.clubs.length < 4) {
      return { ok: false, error: 'Save world has an invalid club list.' };
    }
    if (!Array.isArray(world.competitions) || !world.competitions.some((c) => c?.kind === 'league')) {
      return { ok: false, error: 'Save world is missing schedule fixtures.' };
    }
    if (world.clubs.some((c) => !Array.isArray(c.roster))) {
      return { ok: false, error: 'Save world has a club with an invalid roster.' };
    }
    return {
      ok: true,
      data: {
        ...(parsed as SaveGameData),
        name: parsed.name ?? `${parsed.managerName} Career`,
        currentRound: typeof parsed.currentRound === 'number' ? parsed.currentRound : 1,
        updatedAt: new Date().toISOString(),
        seasonPlayerStats: parsed.seasonPlayerStats ?? {},
        matchSummaries: parsed.matchSummaries ?? {},
      },
    };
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

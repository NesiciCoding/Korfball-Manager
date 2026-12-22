import { clamp } from '../rng';
import { TUNING } from '../tuning';
import { facilityLevel, facilityUpgradeCost } from './career';
import { fansOf } from './fans';
import type { Club, CupCompetition, Player } from '../types';

export type BoardRequestKind =
  | 'facility_funding'
  | 'wage_budget'
  | 'transfer_budget'
  | 'youth_investment';

export type BoardPromiseKind = 'young_player_minutes' | 'cup_round' | 'fan_growth';

export interface BoardRequestRecord {
  id: string;
  seasonNumber: number;
  kind: BoardRequestKind;
  label: string;
  outcome: 'accepted' | 'accepted_with_condition' | 'declined';
  /** Budget grant added to the club, in thousands of euros (0 when declined). */
  grant: number;
  /** Extra condition attached to an accepted request. */
  condition?: 'harder_target';
  message: string;
}

export interface BoardPromise {
  id: string;
  seasonNumber: number;
  kind: BoardPromiseKind;
  /** Target number of matches for the young-player promise. */
  targetMatches?: number;
  /** Target cup round number for the cup-round promise. */
  targetRound?: number;
  /** Membership the club must reach for the fan-growth promise. */
  targetMembers?: number;
  status: 'active' | 'kept' | 'failed';
  resultText?: string;
}

export const BOARD_REQUEST_KINDS: readonly BoardRequestKind[] = [
  'facility_funding',
  'wage_budget',
  'transfer_budget',
  'youth_investment',
];

export const BOARD_PROMISE_KINDS: readonly BoardPromiseKind[] = [
  'young_player_minutes',
  'cup_round',
  'fan_growth',
];

export const BOARD_REQUEST_INFO: Record<
  BoardRequestKind,
  { label: string; description: string }
> = {
  facility_funding: {
    label: 'Facility funding',
    description: 'Ask the board to pay for a facility upgrade.',
  },
  wage_budget: {
    label: 'Wage budget boost',
    description: 'Ask the board for a wage grant to cover the squad bill.',
  },
  transfer_budget: {
    label: 'Transfer budget boost',
    description: 'Ask the board for extra money for the transfer market.',
  },
  youth_investment: {
    label: 'Youth investment',
    description: 'Ask the board to fund the youth programme.',
  },
};

/** Grant amount for a request kind, in thousands of euros. */
export function boardRequestGrant(kind: BoardRequestKind): number {
  return TUNING.board.requestGrant[kind] ?? 0;
}

/** Number of requests already used in the given season. */
export function boardRequestsUsedInSeason(
  requests: readonly BoardRequestRecord[],
  seasonNumber: number,
): number {
  return requests.filter((r) => r.seasonNumber === seasonNumber).length;
}

/** True when a request kind was already accepted for the club this season. */
export function boardRequestAcceptedThisSeason(
  requests: readonly BoardRequestRecord[],
  seasonNumber: number,
  kind: BoardRequestKind,
): boolean {
  return requests.some(
    (r) =>
      r.seasonNumber === seasonNumber &&
      r.kind === kind &&
      (r.outcome === 'accepted' || r.outcome === 'accepted_with_condition'),
  );
}

/** True when the board has not yet decided a request for this kind this season. */
export function canRequestBoardSupport(
  requests: readonly BoardRequestRecord[],
  seasonNumber: number,
  kind: BoardRequestKind,
): { ok: boolean; message?: string } {
  if (boardRequestsUsedInSeason(requests, seasonNumber) >= TUNING.board.maxRequestsPerSeason) {
    return {
      ok: false,
      message: `The board accepts at most ${TUNING.board.maxRequestsPerSeason} requests per season.`,
    };
  }
  if (boardRequestAcceptedThisSeason(requests, seasonNumber, kind)) {
    return { ok: false, message: `The board already supported your ${BOARD_REQUEST_INFO[kind].label.toLowerCase()} request this season.` };
  }
  return { ok: true };
}

export interface BoardRequestOutcome {
  record: BoardRequestRecord;
  accepted: boolean;
  grantedBudget: number;
  harderTarget: boolean;
  message: string;
}

/**
 * Decides one board request. The answer depends on the manager's board
 * confidence: a confident board accepts, a shaky board accepts only with a
 * harder league target, and a board with low confidence declines.
 */
export function resolveBoardRequest(params: {
  kind: BoardRequestKind;
  club: Pick<Club, 'facilityLevel' | 'tier' | 'venue'>;
  confidence: number;
  requests: readonly BoardRequestRecord[];
  seasonNumber: number;
}): BoardRequestOutcome {
  const { kind, club, confidence, requests, seasonNumber } = params;
  const info = BOARD_REQUEST_INFO[kind];
  const cfg = TUNING.board;
  const recordNumber = boardRequestsUsedInSeason(requests, seasonNumber) + 1;
  const id = `req-s${seasonNumber}-${recordNumber}-${kind}`;
  const grant = boardRequestGrant(kind);

  const decline = (reason: string): BoardRequestOutcome => {
    const message = `${reason} The board declined your ${info.label.toLowerCase()} request.`;
    return {
      record: { id, seasonNumber, kind, label: info.label, outcome: 'declined', grant: 0, message },
      accepted: false,
      grantedBudget: 0,
      harderTarget: false,
      message,
    };
  };

  const limit = canRequestBoardSupport(requests, seasonNumber, kind);
  if (!limit.ok) return decline(limit.message ?? 'The board declined the request.');
  if (kind === 'facility_funding') {
    if (facilityLevel(club) >= TUNING.economy.facilityMaxLevel || facilityUpgradeCost(club) === null) {
      return decline('The facility is already at the maximum level.');
    }
  }

  if (confidence < cfg.requestConfidenceCondition) {
    return decline('The board does not trust the current plan enough to spend more money.');
  }

  const harderTarget = confidence < cfg.requestConfidenceTrust || kind === 'facility_funding';
  const acceptedWithCondition = harderTarget;
  const conditionText = harderTarget ? ' As a condition, the board wants a harder league finish.' : '';
  const action =
    kind === 'facility_funding'
      ? 'The board will cover part of the facility upgrade'
      : kind === 'wage_budget'
        ? 'The board grants a wage budget boost'
        : kind === 'transfer_budget'
          ? 'The board adds money to the transfer budget'
          : 'The board invests in the youth programme';
  const message = `${action}: +€${grant}k.${conditionText}`;
  return {
    record: {
      id,
      seasonNumber,
      kind,
      label: info.label,
      outcome: acceptedWithCondition ? 'accepted_with_condition' : 'accepted',
      grant,
      condition: harderTarget ? 'harder_target' : undefined,
      message,
    },
    accepted: true,
    grantedBudget: grant,
    harderTarget,
    message,
  };
}

/** Label for a board promise, including its target. */
export function boardPromiseLabel(promise: BoardPromise): string {
  if (promise.kind === 'young_player_minutes') {
    return `Give a U${TUNING.board.promiseYoungMaxAge + 1} player at least ${promise.targetMatches ?? TUNING.board.promiseYoungMatches} league matches`;
  }
  if (promise.kind === 'fan_growth') return `Grow the club to ${promise.targetMembers ?? 0} members`;
  return `Reach cup round ${promise.targetRound ?? 1}`;
}

/** Membership a fan-growth promise asks for, from the club's current membership. */
export function fanGrowthTarget(club: Pick<Club, 'fans' | 'tier'>): number {
  return Math.round(fansOf(club).members * (1 + TUNING.board.promiseFanGrowth));
}

/** Creates a new promise for the current season. */
export function createBoardPromise(
  kind: BoardPromiseKind,
  seasonNumber: number,
  options: { targetRound?: number; targetMatches?: number; targetMembers?: number } = {},
): BoardPromise {
  if (kind === 'young_player_minutes') {
    return {
      id: `promise-s${seasonNumber}-young`,
      seasonNumber,
      kind,
      targetMatches: options.targetMatches ?? TUNING.board.promiseYoungMatches,
      status: 'active',
    };
  }
  if (kind === 'fan_growth') {
    return {
      id: `promise-s${seasonNumber}-fans`,
      seasonNumber,
      kind,
      targetMembers: options.targetMembers ?? 0,
      status: 'active',
    };
  }
  return {
    id: `promise-s${seasonNumber}-cup`,
    seasonNumber,
    kind,
    targetRound: options.targetRound ?? 1,
    status: 'active',
  };
}

/** True when a promise kind is already active in the given season. */
export function hasActiveBoardPromise(
  promises: readonly BoardPromise[],
  seasonNumber: number,
  kind: BoardPromiseKind,
): boolean {
  return promises.some(
    (p) => p.seasonNumber === seasonNumber && p.kind === kind && p.status === 'active',
  );
}

/** Number of active promises in a season. */
export function activeBoardPromiseCount(
  promises: readonly BoardPromise[],
  seasonNumber: number,
): number {
  return promises.filter((p) => p.seasonNumber === seasonNumber && p.status === 'active').length;
}

/** Furthest cup round a club has reached (0 when it has no cup fixture yet). */
export function cupReachedRound(cup: CupCompetition | undefined, clubId: string): number {
  if (!cup) return 0;
  let reached = 0;
  for (const round of cup.cup.rounds) {
    if (round.fixtures.some((f) => f.homeClubId === clubId || f.awayClubId === clubId)) {
      reached = Math.max(reached, round.round);
    }
  }
  return reached;
}

export interface BoardPromiseEvaluation {
  promises: BoardPromise[];
  confidenceDelta: number;
  kept: number;
  failed: number;
  results: string[];
}

/**
 * Evaluates active promises of a season at season end. Keeping a promise
 * raises board confidence; failing lowers it.
 */
export function evaluateBoardPromises(
  promises: readonly BoardPromise[],
  ctx: {
    seasonNumber: number;
    club: Club;
    seasonPlayerStats: Record<string, { matches: number }>;
    cup: CupCompetition | undefined;
    cupTargetRound?: number;
  },
): BoardPromiseEvaluation {
  const cfg = TUNING.board;
  let confidenceDelta = 0;
  let kept = 0;
  let failed = 0;
  const results: string[] = [];
  const reachedRound = cupReachedRound(ctx.cup, ctx.club.id);
  const next = promises.map((promise) => {
    if (promise.seasonNumber !== ctx.seasonNumber || promise.status !== 'active') return promise;
    let ok = false;
    let detail = '';
    if (promise.kind === 'young_player_minutes') {
      const needed = promise.targetMatches ?? cfg.promiseYoungMatches;
      const maxAge = cfg.promiseYoungMaxAge;
      const youngPlayers = ctx.club.roster.filter((p) => p.age <= maxAge);
      const best = youngPlayers
        .map((p: Player) => ({
          name: `${p.firstName} ${p.lastName}`,
          matches: ctx.seasonPlayerStats[p.id]?.matches ?? 0,
        }))
        .sort((a, b) => b.matches - a.matches)[0];
      ok = Boolean(best && best.matches >= needed);
      detail = best
        ? `${best.name} played ${best.matches} matches (needed ${needed})`
        : `no U${maxAge + 1} player got a match`;
    } else if (promise.kind === 'fan_growth') {
      const needed = promise.targetMembers ?? 0;
      const members = fansOf(ctx.club).members;
      ok = members >= needed;
      detail = `${members} members (needed ${needed})`;
    } else {
      const targetRound = promise.targetRound ?? 1;
      ok = reachedRound >= targetRound;
      detail = `reached cup round ${reachedRound} (needed ${targetRound})`;
    }
    if (ok) {
      kept += 1;
      confidenceDelta += cfg.promiseKeptConfidence;
      results.push(`Promise kept: ${boardPromiseLabel(promise)}. (${detail})`);
    } else {
      failed += 1;
      confidenceDelta += cfg.promiseFailedConfidence;
      results.push(`Promise failed: ${boardPromiseLabel(promise)}. (${detail})`);
    }
    return {
      ...promise,
      status: ok ? ('kept' as const) : ('failed' as const),
      resultText: detail,
    };
  });
  return {
    promises: next,
    confidenceDelta: clamp(confidenceDelta, -25, 25),
    kept,
    failed,
    results,
  };
}

export interface BoardPromiseProgress {
  promise: BoardPromise;
  label: string;
  progress: string;
  done: boolean;
}

/** Short text progress for an active promise (used in the UI). */
export function boardPromiseProgress(
  promise: BoardPromise,
  ctx: {
    seasonNumber: number;
    club: Club;
    seasonPlayerStats: Record<string, { matches: number }>;
    cupReachedRound: number;
  },
): BoardPromiseProgress {
  const label = boardPromiseLabel(promise);
  if (promise.status !== 'active') {
    return { promise, label, progress: promise.resultText ?? promise.status, done: true };
  }
  if (promise.kind === 'young_player_minutes') {
    const needed = promise.targetMatches ?? TUNING.board.promiseYoungMatches;
    const maxAge = TUNING.board.promiseYoungMaxAge;
    const best = ctx.club.roster
      .filter((p) => p.age <= maxAge)
      .map((p) => ctx.seasonPlayerStats[p.id]?.matches ?? 0)
      .sort((a, b) => b - a)[0] ?? 0;
    return {
      promise,
      label,
      progress: `Best U${maxAge + 1} player: ${best}/${needed} matches`,
      done: best >= needed,
    };
  }
  if (promise.kind === 'fan_growth') {
    const needed = promise.targetMembers ?? 0;
    const members = fansOf(ctx.club).members;
    return { promise, label, progress: `Members: ${members}/${needed}`, done: members >= needed };
  }
  const target = promise.targetRound ?? 1;
  return {
    promise,
    label,
    progress: `Cup round reached: ${ctx.cupReachedRound}/${target}`,
    done: ctx.cupReachedRound >= target,
  };
}

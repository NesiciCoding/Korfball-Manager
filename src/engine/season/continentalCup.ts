import type { SeededRng } from '../rng';
import { TUNING } from '../tuning';
import type {
  ContinentalCupCompetition,
  CupStage,
  Fixture,
  LeagueWorld,
} from '../types';
import { computeStandings } from './standings';
import { getCupCompetition, getLeagueCompetitions } from './competitions';
import { cupWinner, roundName } from './cup';

export const CONTINENTAL_CUP_COMPETITION_ID = 'continental-cup';

function countRounds(clubCount: number): number {
  return Math.max(1, Math.ceil(Math.log2(Math.max(2, clubCount))));
}

/** League round in which a Continental Cup round (1-based) is played. */
export function continentalLeagueRound(round: number, totalRounds: number, leagueRounds: number): number {
  if (totalRounds <= 1) return Math.max(1, leagueRounds - 3);
  if (round >= totalRounds) return Math.max(1, leagueRounds - 3);
  const span = Math.max(1, leagueRounds - 2);
  return Math.max(1, Math.min(leagueRounds - 2, Math.round((round * span) / totalRounds)));
}

/** Prize money for winning a Continental Cup tie in this round. */
export function continentalRoundPrize(round: number, totalRounds: number): number {
  if (round >= totalRounds) return 0;
  const prizes = TUNING.economy.continentalCup.roundPrizes;
  return prizes[Math.min(round - 1, prizes.length - 1)] ?? 0;
}

/**
 * Selects the 8 domestic clubs for the Continental Cup: the top 6 of the top
 * division and the top 2 of the second division, plus the national cup winner
 * when it did not qualify through the league.
 */
export function selectContinentalParticipants(world: LeagueWorld): string[] {
  const leagues = getLeagueCompetitions(world);
  const ranked = (division: number): string[] => {
    const comp = leagues.find((c) => c.division === division);
    const clubs = world.clubs.filter((c) => c.division === division);
    if (!comp) return clubs.sort((a, b) => b.tier - a.tier || a.name.localeCompare(b.name)).map((c) => c.id);
    const ids = clubs.map((c) => c.id);
    const standings = computeStandings(ids, comp.schedule.fixtures);
    if (standings.some((row) => row.played > 0)) return standings.map((row) => row.clubId);
    return [...clubs].sort((a, b) => b.tier - a.tier || a.name.localeCompare(b.name)).map((c) => c.id);
  };
  const picks = [...ranked(1).slice(0, 6), ...ranked(2).slice(0, 2)];
  const cupWinnerId = getCupCompetition(world)?.cup.winnerClubId;
  if (cupWinnerId && !picks.includes(cupWinnerId)) {
    if (picks.length >= 8) picks[picks.length - 1] = cupWinnerId;
    else picks.push(cupWinnerId);
  }
  return [...new Set(picks)].slice(0, 8);
}

function pairTeams(
  teams: readonly string[],
  seasonNumber: number,
  round: number,
  name: string,
  leagueRound: number,
): Fixture[] {
  const fixtures: Fixture[] = [];
  for (let i = 0; i + 1 < teams.length; i += 2) {
    fixtures.push({
      id: `s${seasonNumber}-continental-r${round}-m${i / 2 + 1}`,
      round: leagueRound,
      stage: 'continental_cup',
      homeClubId: teams[i]!,
      awayClubId: teams[i + 1]!,
      label: name,
      played: false,
    });
  }
  return fixtures;
}

/** Draws the Continental Cup from domestic qualifiers and international guests. */
export function generateContinentalCup(
  domesticClubIds: readonly string[],
  internationalClubIds: readonly string[],
  seasonNumber: number,
  leagueRounds: number,
  rng: SeededRng,
): ContinentalCupCompetition {
  const clubIds = rng.shuffle([...new Set([...domesticClubIds, ...internationalClubIds])]);
  const n = clubIds.length;
  if (n < 2) throw new Error('The Continental Cup needs at least 2 clubs.');
  const totalRounds = countRounds(n);
  const bracketSize = 2 ** totalRounds;
  let firstTeams: string[];
  let byes: string[];
  if (bracketSize === n) {
    firstTeams = clubIds;
    byes = [];
  } else {
    const playInTeams = 2 * (n - bracketSize / 2);
    firstTeams = clubIds.slice(0, playInTeams);
    byes = clubIds.slice(playInTeams);
  }
  const hasPlayIn = bracketSize !== n;
  const round1Name = roundName(1, totalRounds, hasPlayIn);
  const round1League = continentalLeagueRound(1, totalRounds, leagueRounds);
  const cup: CupStage = {
    totalRounds,
    rounds: [
      {
        round: 1,
        name: round1Name,
        leagueRound: round1League,
        fixtures: pairTeams(firstTeams, seasonNumber, 1, round1Name, round1League),
      },
    ],
    byes,
    playInRound: hasPlayIn,
  };
  return {
    id: CONTINENTAL_CUP_COMPETITION_ID,
    name: 'Continental Cup',
    kind: 'continental_cup',
    seasonNumber,
    cup,
  };
}

/** Advances the Continental Cup by one round when the latest round is complete. */
export function advanceContinentalCup(
  comp: ContinentalCupCompetition,
  seasonNumber: number,
  leagueRounds: number,
): boolean {
  const stage = comp.cup;
  const last = stage.rounds[stage.rounds.length - 1];
  if (!last || !last.fixtures.every((f) => f.played)) return false;
  const winners: string[] = [];
  for (const f of last.fixtures) {
    const w = cupWinner(f);
    if (!w) return false;
    winners.push(w);
  }
  if (stage.rounds.length >= stage.totalRounds) {
    if (winners.length === 1) stage.winnerClubId = winners[0];
    return false;
  }
  const nextTeams: string[] = [];
  const byes = [...stage.byes];
  let byeIndex = 0;
  for (const w of winners) {
    nextTeams.push(w);
    if (byeIndex < byes.length) nextTeams.push(byes[byeIndex++]!);
  }
  while (byeIndex < byes.length) nextTeams.push(byes[byeIndex++]!);
  stage.byes = [];
  const round = last.round + 1;
  const name = roundName(round, stage.totalRounds, false);
  const leagueRound = continentalLeagueRound(round, stage.totalRounds, leagueRounds);
  stage.rounds.push({
    round,
    name,
    leagueRound,
    fixtures: pairTeams(nextTeams, seasonNumber, round, name, leagueRound),
  });
  return true;
}

/**
 * Plays all Continental Cup fixtures due up to targetLeagueRound and draws the
 * next round when a round is complete. Fixtures of skipClubId stay unplayed.
 */
export function progressContinentalCup(
  comp: ContinentalCupCompetition,
  seasonNumber: number,
  leagueRounds: number,
  targetLeagueRound: number,
  playFixture: (fixture: Fixture) => void,
  skipClubId?: string,
): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const round of comp.cup.rounds) {
      if (round.leagueRound > targetLeagueRound) continue;
      for (const f of round.fixtures) {
        if (f.played) continue;
        if (skipClubId && (f.homeClubId === skipClubId || f.awayClubId === skipClubId)) continue;
        playFixture(f);
        changed = true;
      }
    }
    while (advanceContinentalCup(comp, seasonNumber, leagueRounds)) {
      changed = true;
    }
  }
}

export interface ContinentalRoundPayment {
  clubId: string;
  round: number;
  roundName: string;
  amount: number;
}

function addBudget(world: LeagueWorld, clubId: string, amount: number): void {
  world.clubs = world.clubs.map((club) => {
    if (club.id !== clubId) return club;
    const budget =
      club.budget ?? TUNING.economy.budgetBase + club.tier * TUNING.economy.budgetPerTier;
    return { ...club, budget: Math.round((budget + amount) * 10) / 10 };
  });
}

/** Pays the winner prize for every completed Continental Cup round before the final. */
export function payContinentalRoundPrizes(
  world: LeagueWorld,
  comp: ContinentalCupCompetition,
): ContinentalRoundPayment[] {
  const stage = comp.cup;
  const paid = new Set(stage.paidRounds ?? []);
  const payments: ContinentalRoundPayment[] = [];
  for (const round of stage.rounds) {
    if (round.round >= stage.totalRounds || paid.has(round.round)) continue;
    if (!round.fixtures.every((f) => f.played)) continue;
    const amount = continentalRoundPrize(round.round, stage.totalRounds);
    for (const f of round.fixtures) {
      const winnerId = cupWinner(f);
      if (!winnerId || amount <= 0) continue;
      payments.push({ clubId: winnerId, round: round.round, roundName: round.name, amount });
    }
    paid.add(round.round);
  }
  if (payments.length === 0) return payments;
  stage.paidRounds = [...paid].sort((a, b) => a - b);
  const totals = new Map<string, number>();
  for (const p of payments) totals.set(p.clubId, (totals.get(p.clubId) ?? 0) + p.amount);
  for (const [clubId, amount] of totals) addBudget(world, clubId, amount);
  return payments;
}

export interface ContinentalPrizePayment {
  winnerClubId: string;
  runnerUpClubId: string;
  winnerPrize: number;
  runnerUpPrize: number;
}

/**
 * Pays the Continental Cup prize money once the final is decided. Prizes for
 * international guest clubs are not added to a domestic club budget.
 */
export function payContinentalPrize(
  world: LeagueWorld,
  comp: ContinentalCupCompetition,
): ContinentalPrizePayment | null {
  const stage = comp.cup;
  if (!stage.winnerClubId || stage.winnerPrizePaid) return null;
  if (stage.rounds.length < stage.totalRounds) return null;
  const final = stage.rounds[stage.rounds.length - 1]?.fixtures[0];
  if (!final || !final.played || !final.result) return null;
  const cfg = TUNING.economy.continentalCup;
  const winnerClubId = stage.winnerClubId;
  const runnerUpClubId = final.homeClubId === winnerClubId ? final.awayClubId : final.homeClubId;
  addBudget(world, winnerClubId, cfg.winnerPrize);
  addBudget(world, runnerUpClubId, cfg.runnerUpPrize);
  stage.winnerPrizePaid = true;
  return {
    winnerClubId,
    runnerUpClubId,
    winnerPrize: cfg.winnerPrize,
    runnerUpPrize: cfg.runnerUpPrize,
  };
}

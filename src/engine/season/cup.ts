import type { CupCompetition, CupStage, Fixture, LeagueWorld } from '../types';
import type { SeededRng } from '../rng';
import { TUNING } from '../tuning';
import { CUP_COMPETITION_ID } from './competitions';

/** Number of cup rounds for a field of n clubs (single knockout). */
function countRounds(clubCount: number): number {
  return Math.max(1, Math.ceil(Math.log2(Math.max(2, clubCount))));
}

/**
 * Display name of a cup round. Round 1 with fewer clubs than the full bracket
 * is a play-in round; later rounds are named by how far they are from the final.
 */
export function roundName(round: number, totalRounds: number, isPlayIn: boolean): string {
  if (isPlayIn && round === 1) return 'Play-in';
  const nominalTeams = 2 ** (totalRounds - round + 1);
  if (nominalTeams <= 2) return 'Final';
  if (nominalTeams <= 4) return 'Semi-final';
  if (nominalTeams <= 8) return 'Quarter-final';
  return `Round of ${nominalTeams}`;
}

/** Board target text: the round the club must reach. */
export function cupTargetLabel(targetRound: number, totalRounds: number, isPlayIn: boolean): string {
  if (targetRound >= totalRounds) return 'Win the cup';
  return `Reach the ${roundName(targetRound, totalRounds, isPlayIn)}`;
}

/** Prize money for winning a cup tie in this round (the final uses the winner and runner-up prizes). */
export function cupRoundPrize(round: number, totalRounds: number): number {
  if (round >= totalRounds) return 0;
  const prizes = TUNING.economy.cupRoundPrizes;
  return prizes[Math.min(round - 1, prizes.length - 1)] ?? 0;
}

/** Furthest cup round a club reached (0 when it did not enter the draw). */
export function cupBestRound(cup: CupCompetition, clubId: string): number {
  let best = 0;
  for (const round of cup.cup.rounds) {
    if (round.fixtures.some((f) => f.homeClubId === clubId || f.awayClubId === clubId)) {
      best = Math.max(best, round.round);
    }
  }
  return best;
}

/** True when the club reached at least the board cup target round. */
export function cupTargetMet(cup: CupCompetition, clubId: string, targetRound: number): boolean {
  return cupBestRound(cup, clubId) >= targetRound;
}

/** League round in which a cup round (1-based) is played. */
export function cupLeagueRound(round: number, totalRounds: number, leagueRounds: number): number {
  if (totalRounds <= 1) return Math.max(1, leagueRounds - 2);
  const span = Math.max(1, leagueRounds - 2);
  const mapped = Math.round((round * span) / totalRounds);
  return Math.max(1, Math.min(leagueRounds, mapped));
}

/** Winner of a played knockout fixture. Cup fixtures never end in a draw. */
export function cupWinner(fixture: Fixture): string | undefined {
  if (!fixture.played || !fixture.result) return undefined;
  return fixture.result.homeGoals > fixture.result.awayGoals ? fixture.homeClubId : fixture.awayClubId;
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
      id: `s${seasonNumber}-cup-r${round}-m${i / 2 + 1}`,
      round: leagueRound,
      stage: 'cup',
      homeClubId: teams[i]!,
      awayClubId: teams[i + 1]!,
      label: name,
      played: false,
    });
  }
  return fixtures;
}

/**
 * Draws a national cup for the given clubs.
 * The draw is a seeded random order. When the club count is not a power of two,
 * the lowest part of the draw plays a first round and the other clubs get a bye.
 */
export function generateCup(
  clubs: readonly { id: string }[],
  seasonNumber: number,
  leagueRounds: number,
  rng: SeededRng,
  name = 'National Cup',
): CupCompetition {
  if (clubs.length < 2) {
    throw new Error('A cup needs at least 2 clubs.');
  }
  const clubIds = rng.shuffle(clubs.map((c) => c.id));
  const n = clubIds.length;
  const totalRounds = countRounds(n);
  const bracketSize = 2 ** totalRounds;

  let firstTeams: string[];
  let byes: string[];
  if (bracketSize === n) {
    firstTeams = clubIds;
    byes = [];
  } else {
    // Clubs that play the first round; the rest skip straight to round 2.
    const playInTeams = 2 * (n - bracketSize / 2);
    firstTeams = clubIds.slice(0, playInTeams);
    byes = clubIds.slice(playInTeams);
  }

  const hasPlayIn = bracketSize !== n;
  const round1Name = roundName(1, totalRounds, hasPlayIn);
  const round1League = cupLeagueRound(1, totalRounds, leagueRounds);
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
    id: CUP_COMPETITION_ID,
    name,
    kind: 'cup',
    seasonNumber,
    cup,
  };
}

/**
 * Moves a cup forward by one round when its latest round is complete.
 * Returns true when a new round was drawn. Sets the winner after the final.
 */
export function advanceCup(cup: CupCompetition, seasonNumber: number, leagueRounds: number): boolean {
  const stage = cup.cup;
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

  // Winners meet the clubs that had a bye first; remaining byes meet each other.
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
  const leagueRound = cupLeagueRound(round, stage.totalRounds, leagueRounds);
  stage.rounds.push({
    round,
    name,
    leagueRound,
    fixtures: pairTeams(nextTeams, seasonNumber, round, name, leagueRound),
  });
  return true;
}

/**
 * Plays the cup fixtures that are due up to targetLeagueRound and draws the
 * next round when a round is complete. Fixtures of skipClubId stay unplayed,
 * so the manager can still play them on Match Day.
 */
export function progressCup(
  cup: CupCompetition,
  seasonNumber: number,
  leagueRounds: number,
  targetLeagueRound: number,
  playFixture: (fixture: Fixture) => void,
  skipClubId?: string,
): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const round of cup.cup.rounds) {
      if (round.leagueRound > targetLeagueRound) continue;
      for (const f of round.fixtures) {
        if (f.played) continue;
        if (skipClubId && (f.homeClubId === skipClubId || f.awayClubId === skipClubId)) continue;
        playFixture(f);
        changed = true;
      }
    }
    while (advanceCup(cup, seasonNumber, leagueRounds)) {
      changed = true;
    }
  }
}

export interface CupRoundPayment {
  clubId: string;
  round: number;
  roundName: string;
  amount: number;
}

/**
 * Pays the winner prize for every completed cup round before the final.
 * Each round is paid once (CupStage.paidRounds). Returns the new payments.
 */
export function payCupRoundPrizes(world: LeagueWorld, cup: CupCompetition): CupRoundPayment[] {
  const stage = cup.cup;
  const paid = new Set(stage.paidRounds ?? []);
  const payments: CupRoundPayment[] = [];
  for (const round of stage.rounds) {
    if (round.round >= stage.totalRounds || paid.has(round.round)) continue;
    if (!round.fixtures.every((f) => f.played)) continue;
    const amount = cupRoundPrize(round.round, stage.totalRounds);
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
  world.clubs = world.clubs.map((club) => {
    const prize = totals.get(club.id);
    if (!prize) return club;
    const budget = club.budget ?? TUNING.economy.budgetBase + club.tier * TUNING.economy.budgetPerTier;
    return { ...club, budget: Math.round((budget + prize) * 10) / 10 };
  });
  return payments;
}

export interface CupPrizePayment {
  winnerClubId: string;
  runnerUpClubId: string;
  winnerPrize: number;
  runnerUpPrize: number;
}

/**
 * Pays the cup prize money to the winner and the runner-up once the final is
 * decided. Returns the payment, or null when the cup is not decided yet or was
 * already paid. Amounts come from TUNING.economy.cupWinnerPrize and cupRunnerUpPrize.
 */
export function payCupPrize(world: LeagueWorld, cup: CupCompetition): CupPrizePayment | null {
  const stage = cup.cup;
  if (!stage.winnerClubId || stage.winnerPrizePaid) return null;
  if (stage.rounds.length < stage.totalRounds) return null;
  const final = stage.rounds[stage.rounds.length - 1]?.fixtures[0];
  if (!final || !final.played || !final.result) return null;

  const eco = TUNING.economy;
  const winnerClubId = stage.winnerClubId;
  const runnerUpClubId = final.homeClubId === winnerClubId ? final.awayClubId : final.homeClubId;
  const prizes = new Map<string, number>([
    [winnerClubId, eco.cupWinnerPrize],
    [runnerUpClubId, eco.cupRunnerUpPrize],
  ]);
  world.clubs = world.clubs.map((club) => {
    const prize = prizes.get(club.id);
    if (!prize) return club;
    const budget = club.budget ?? eco.budgetBase + club.tier * eco.budgetPerTier;
    return { ...club, budget: Math.round((budget + prize) * 10) / 10 };
  });
  stage.winnerPrizePaid = true;
  return {
    winnerClubId,
    runnerUpClubId,
    winnerPrize: eco.cupWinnerPrize,
    runnerUpPrize: eco.cupRunnerUpPrize,
  };
}

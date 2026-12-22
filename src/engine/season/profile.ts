import { clamp } from '../rng';
import { TUNING } from '../tuning';
import type { Club, CoachingStyleId, Player } from '../types';
import { fansOf } from './fans';

export const COACHING_STYLES: ReadonlyArray<{ id: CoachingStyleId; label: string; bonus: string; tradeOff: string }> = [
  { id: 'balanced', label: 'All-round coach', bonus: 'No special strength.', tradeOff: 'No weakness.' },
  { id: 'youth', label: 'Youth developer', bonus: 'Training works 10% better.', tradeOff: 'Slightly weaker shooting in matches.' },
  { id: 'attack', label: 'Attacking coach', bonus: 'Your team scores a bit more.', tradeOff: 'Opponents find a little more room too.' },
  { id: 'defense', label: 'Defensive organiser', bonus: 'Opponents score less.', tradeOff: 'Your own attack is a bit blunter.' },
];

/** Shot chance multiplier from the coaches of the attacking and defending clubs. */
export function coachingShotEdge(
  attacker: Pick<Club, 'coachingStyle'>,
  defender: Pick<Club, 'coachingStyle'>,
): number {
  const c = TUNING.coaching;
  let edge = 1;
  if (attacker.coachingStyle === 'attack') edge *= 1 + c.edge;
  if (attacker.coachingStyle === 'defense') edge *= 1 - c.cost;
  if (attacker.coachingStyle === 'youth') edge *= 1 - c.cost;
  if (defender.coachingStyle === 'attack') edge *= 1 + c.cost;
  if (defender.coachingStyle === 'defense') edge *= 1 - c.edge;
  return edge;
}

export function coachingTraining(club: Pick<Club, 'coachingStyle'>): number {
  return club.coachingStyle === 'youth' ? TUNING.coaching.youthTraining : 1;
}

export interface MediaAnswer {
  label: string;
  morale: number;
  mood: number;
  confidence: number;
}

export interface MediaQuestion {
  id: string;
  question: string;
  answers: readonly MediaAnswer[];
}

export const MEDIA_QUESTIONS: readonly MediaQuestion[] = [
  {
    id: 'ambition',
    question: '“What should fans expect from you this season?”',
    answers: [
      { label: 'We aim for the top', morale: 0, mood: 5, confidence: -3 },
      { label: 'One match at a time', morale: 1, mood: 0, confidence: 1 },
    ],
  },
  {
    id: 'form',
    question: '“Are you happy with how the squad is playing?”',
    answers: [
      { label: 'Back the players', morale: 3, mood: -1, confidence: 0 },
      { label: 'Demand more', morale: -3, mood: 3, confidence: 2 },
    ],
  },
  {
    id: 'youth',
    question: '“Will the young players get their chance?”',
    answers: [
      { label: 'Yes, they are the future', morale: 1, mood: 3, confidence: -1 },
      { label: 'Only when they earn it', morale: -1, mood: 0, confidence: 2 },
    ],
  },
  {
    id: 'board',
    question: '“Has the board given you enough support?”',
    answers: [
      { label: 'We need more', morale: 1, mood: 2, confidence: -4 },
      { label: 'I have what I need', morale: 0, mood: -1, confidence: 3 },
    ],
  },
];

/** The press asks a question every few rounds, until it is answered. */
export function openMediaQuestion(
  season: number,
  round: number,
  answered: readonly string[],
): (MediaQuestion & { key: string }) | null {
  const every = TUNING.coaching.mediaEveryRounds;
  if (round <= 1 || (round - 1) % every !== 0) return null;
  const key = `${season}:${round}`;
  if (answered.includes(key)) return null;
  const index = (season + Math.floor((round - 1) / every)) % MEDIA_QUESTIONS.length;
  return { ...MEDIA_QUESTIONS[index]!, key };
}

/** Applies an answer to the club's squad and fans. Board confidence is returned separately. */
export function applyMediaAnswer(club: Club, answer: MediaAnswer): Club {
  const fans = fansOf(club);
  return {
    ...club,
    fans: { ...fans, mood: clamp(fans.mood + answer.mood, 0, 100) },
    roster: club.roster.map((p) => ({ ...p, morale: clamp(p.morale + answer.morale, 0, 100) })),
  };
}

/** Totals of one player at the manager's clubs. */
export interface PlayerLegacy {
  name: string;
  clubId: string;
  seasons: number;
  matches: number;
  goals: number;
}

export interface ClubLegend extends PlayerLegacy {
  playerId: string;
  retiredAfterSeason: number;
}

/**
 * Adds a finished season to the career totals and moves retired players with a
 * big enough career into the hall of fame.
 */
export function closeSeasonLegacy(
  careers: Readonly<Record<string, PlayerLegacy>>,
  stats: Readonly<Record<string, { matches: number; goals: number }>>,
  before: Club,
  after: Club,
  season: number,
): { careers: Record<string, PlayerLegacy>; legends: ClubLegend[] } {
  const next: Record<string, PlayerLegacy> = { ...careers };
  const stays = new Set(after.roster.map((p) => p.id));
  const legends: ClubLegend[] = [];
  const c = TUNING.coaching;
  for (const p of before.roster) {
    const played = stats[p.id];
    const old = next[p.id];
    const total: PlayerLegacy = {
      name: `${p.firstName} ${p.lastName}`,
      clubId: before.id,
      seasons: (old?.seasons ?? 0) + (played ? 1 : 0),
      matches: (old?.matches ?? 0) + (played?.matches ?? 0),
      goals: (old?.goals ?? 0) + (played?.goals ?? 0),
    };
    if (total.matches > 0) next[p.id] = total;
    if (!stays.has(p.id) && retired(p) && (total.matches >= c.legendMatches || total.goals >= c.legendGoals)) {
      legends.push({ ...total, playerId: p.id, retiredAfterSeason: season });
    }
  }
  return { careers: next, legends };
}

/** A player who left the roster at retirement age (one year is added at the rollover). */
function retired(p: Player): boolean {
  return p.age + 1 >= TUNING.growth.retireAge;
}

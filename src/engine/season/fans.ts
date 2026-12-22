import { TUNING } from '../tuning';
import type { Club, FanState } from '../types';
import { venueEffects } from './venue';

export function createFans(tier: number): FanState {
  return { members: 100 + tier * 60, mood: 55, shopLevel: 0 };
}

export function fansOf(club: Pick<Club, 'fans' | 'tier'>): FanState {
  return club.fans ?? createFans(club.tier);
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const money = (n: number) => Math.round(n * 10) / 10;

/** Season ticket money paid at the start of a season (thousands of euros). */
export function seasonTicketIncome(club: Pick<Club, 'fans' | 'tier'>): number {
  return money(fansOf(club).members * TUNING.fans.seasonTicketPrice);
}

/** Merchandise income per round (thousands of euros). */
export function merchandiseIncome(club: Pick<Club, 'fans' | 'tier'>): number {
  const f = fansOf(club);
  const c = TUNING.fans;
  return money(f.members * c.merchPerMember * (1 + f.shopLevel * c.shopBonus) * (0.6 + f.mood / 125));
}

/** Cost of the next club shop level, or null at the top. */
export function shopUpgradeCost(club: Pick<Club, 'fans' | 'tier'>): number | null {
  const level = fansOf(club).shopLevel;
  return level >= TUNING.fans.shopMaxLevel ? null : TUNING.fans.shopCost * (level + 1);
}

/** Moves fan mood after a match and lets the membership follow it. Derbies count double. */
export function applyFanResult(club: Club, outcome: 'win' | 'draw' | 'loss', derby: boolean): void {
  const f = fansOf(club);
  const swing = (outcome === 'win' ? 3 : outcome === 'loss' ? -3 : 0) * (derby ? 2 : 1);
  // Mood slowly returns to neutral.
  const mood = clamp(f.mood + swing + (50 - f.mood) * 0.05, 0, 100);
  const comfort = (venueEffects(club).demand - 1) * 20 + (club.facilityLevel ?? 1) - 1;
  const growth = (mood - 50) / 12 + comfort * 0.4;
  const members = Math.round(clamp(f.members + growth, TUNING.fans.minMembers, venueEffects(club).capacity));
  club.fans = { ...f, mood: Math.round(mood * 10) / 10, members };
}

export interface CommunityEvent {
  id: 'clinic' | 'open_day' | 'fan_night';
  label: string;
  cost: number;
  mood: number;
  members: number;
  /** Morale points for every player. */
  morale: number;
  description: string;
}

export const COMMUNITY_EVENTS: readonly CommunityEvent[] = [
  { id: 'clinic', label: 'School clinic', cost: 3, mood: 3, members: 15, morale: 0, description: 'Players coach at a local school. New young members.' },
  { id: 'open_day', label: 'Open day', cost: 6, mood: 5, members: 30, morale: 1, description: 'Open the doors to the town.' },
  { id: 'fan_night', label: 'Fan night', cost: 5, mood: 10, members: 5, morale: 3, description: 'Supporters meet the squad. Lifts mood and morale.' },
];

/** True when the club may run an event: one per few rounds. */
export function canRunEvent(club: Pick<Club, 'fans' | 'tier'>, season: number, round: number): boolean {
  const last = fansOf(club).lastEvent;
  return !last || last.season !== season || round - last.round >= TUNING.fans.eventCooldownRounds;
}

export function runCommunityEvent(club: Club, event: CommunityEvent, season: number, round: number): Club {
  if (!canRunEvent(club, season, round) || (club.budget ?? 0) < event.cost) return club;
  const f = fansOf(club);
  return {
    ...club,
    budget: money((club.budget ?? 0) - event.cost),
    fans: {
      ...f,
      mood: clamp(f.mood + event.mood, 0, 100),
      members: f.members + event.members,
      lastEvent: { season, round },
    },
    roster: club.roster.map((p) => ({ ...p, morale: clamp(p.morale + event.morale, 0, 100) })),
  };
}

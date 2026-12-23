/**
 * Heights and ball arcs for the 3D match view. The 2D engine only knows floor positions, so
 * everything vertical is worked out here from the match frames and events.
 * World space in metres: x along the court (-20 to 20), z across it (-10 to 10), y is height.
 */
import { formatClock, RULES } from '../../engine';
import { COURT, KORF_POSITIONS } from '../../engine';
import type { MatchEvent, Vec2 } from '../../engine';
import { arc, KORF_HEIGHT, type Vec } from '../prototype3d/sim';

export const HANDS = 2.1;
export const CHEST = 1.4;
/** Ball and korf are drawn larger than life so they read from the side line. */
export const BALL_RADIUS = 0.3;
export const KORF_RADIUS = 0.44;
export const KORF_DEPTH = 0.45;

export type BallPath = (p: number) => Vec;

export function toWorld(spot: Vec2, y = 0): Vec {
  return { x: spot.x - COURT.LENGTH / 2, y, z: spot.y - COURT.WIDTH / 2 };
}

/** The korf closest to a spot on the court, at rim height. */
export function korfNear(spot: Vec2): Vec {
  return toWorld(spot.x < COURT.CENTER_X ? KORF_POSITIONS.left : KORF_POSITIONS.right, KORF_HEIGHT);
}

export interface Shot {
  scored: boolean;
  shooterId: string;
  /** Where the shot left from. Goal events do not record it. */
  from?: Vec2;
}

const SHOT_EVENTS = ['goal', 'penalty_scored', 'shot_missed', 'penalty_missed'];

/** Events added since `last`, the newest one already handled. */
export function eventsSince(events: MatchEvent[], last: MatchEvent | undefined): MatchEvent[] {
  return events.slice(last ? events.lastIndexOf(last) + 1 : 0);
}

/** The latest shot among new events, if any. */
export function latestShot(events: MatchEvent[]): Shot | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (SHOT_EVENTS.includes(e.type) && e.playerId) {
      return { scored: e.type === 'goal' || e.type === 'penalty_scored', shooterId: e.playerId, from: e.location };
    }
  }
  return null;
}

export function passPath(from: Vec2, to: Vec2): BallPath {
  const a = toWorld(from, CHEST);
  const b = toWorld(to, CHEST);
  const lift = 0.4 + Math.hypot(b.x - a.x, b.z - a.z) * 0.08;
  return (p) => arc(a, b, lift, p);
}

/** Share of a shot animation spent flying to the korf; the rest drops or bounces. */
export const RIM_AT = 0.7;

/** A goal drops through the korf. A miss hits the rim and bounces to where the rebound is taken. */
export function shotPath(from: Vec2, scored: boolean, landing: Vec2): BallPath {
  const start = toWorld(from, HANDS);
  const korf = korfNear(from);
  const side = korf.x > 0 ? -1 : 1;
  const rim = scored ? korf : { x: korf.x + side * KORF_RADIUS, y: korf.y + BALL_RADIUS * 0.7, z: korf.z };
  const end = scored ? { ...korf, y: 2.4 } : toWorld(landing, HANDS);
  return (p) =>
    p < RIM_AT ? arc(start, rim, 2.4, p / RIM_AT) : arc(rim, end, scored ? 0 : 0.9, (p - RIM_AT) / (1 - RIM_AT));
}

/** Time left to play in the current half, as mm:ss. Overtime is golden goal, so it has no end. */
export function timeLeft(half: 1 | 2 | 3, second: number): string {
  if (half === 3) return 'GOLDEN GOAL';
  const end = half === 1 ? RULES.HALF_DURATION_SECONDS : RULES.TOTAL_REGULATION_SECONDS;
  return formatClock(Math.max(0, end - second));
}

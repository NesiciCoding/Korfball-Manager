import type { Vec2, ZoneSide } from './types';

/** Official IKF Indoor Korfball court dimensions (meters). */
export const COURT = {
  LENGTH: 40,
  WIDTH: 20,
  CENTER_X: 20,
  CENTER_Y: 10,
  /** Distance from backline to korf (1/3 of a 20m zone length = 6.67m). */
  KORF_FROM_BACKLINE: 20 / 3,
  /** Standard 2.5m penalty / free-pass circle radius around the korf. */
  PENALTY_DISTANCE: 2.5,
  FREE_PASS_RADIUS: 2.5,
  /** Keep player positions slightly inside the boundary lines. */
  MARGIN: 0.7,
} as const;

export const KORF_POSITIONS: Record<ZoneSide, Vec2> = {
  left: { x: COURT.KORF_FROM_BACKLINE, y: COURT.CENTER_Y },
  right: { x: COURT.LENGTH - COURT.KORF_FROM_BACKLINE, y: COURT.CENTER_Y },
};

/** Official IKF Indoor Korfball match rules. */
export const RULES = {
  HALF_DURATION_SECONDS: 25 * 60, // 1500s per half (2x25 min)
  TOTAL_REGULATION_SECONDS: 50 * 60, // 3000s
  SHOT_CLOCK_SECONDS: 25,
  PLAYERS_PER_VAK: 4,
  MALES_PER_VAK: 2,
  FEMALES_PER_VAK: 2,
  GOALS_PER_VAK_SWAP: 2,
  MAX_SUBSTITUTIONS: 8,
  MAX_TIMEOUTS: 2,
  TIMEOUT_SECONDS: 60,
} as const;

/** League defaults chosen for Milestone 1. */
export const LEAGUE_DEFAULTS = {
  CLUB_COUNT: 10,
  PLAYOFF_TEAMS: 4,
  POINTS_WIN: 2,
  POINTS_DRAW: 1,
  POINTS_LOSS: 0,
  SQUAD_MIN_PER_GENDER: 7,
  SQUAD_MAX_PER_GENDER: 8,
} as const;

/**
 * Spatial & statistical balance tuning knobs.
 * Calibrated against real top-tier indoor korfball averages:
 * - ~20–24 goals per team per 50-minute match (~40–48 total goals)
 * - ~20–25% overall shooting accuracy (higher on free shots/penalties)
 * - ~25–35% offensive rebound recovery rate
 * - Modest home-court advantage (~3–5% efficiency bump)
 */
export const BALANCE = {
  /** Base speed of a player in m/s at pace=50, fresh stamina. */
  PLAYER_BASE_SPEED: 3.1,
  /** Maximum reach distance (m) for defending a shot between attacker & korf. */
  DEFENDED_BASE_REACH: 1.55,
  /** Cone dot-product threshold (attacker->defender vs attacker->korf) for active defense. */
  DEFENDED_ALIGNMENT_DOT: 0.78,
  /** Distance from korf (m) considered close / drive-in range. */
  CLOSE_SHOT_MAX_DIST: 3.8,
  MID_SHOT_MAX_DIST: 6.8,
  /** Average pass flight speed (m/s). */
  PASS_SPEED: 13.5,
  /** Average shot flight duration (seconds). */
  SHOT_FLIGHT_SECONDS: 0.85,
  /** Home advantage multiplicative edge on shooting/rebounding composure. */
  HOME_ADVANTAGE_DEFAULT: 1.035,
  /** Transition time (seconds) to bring ball across center after defensive rebound. */
  TRANSITION_MIN_SECONDS: 2,
  TRANSITION_MAX_SECONDS: 4,
  /** Minimum fatigue floor for effective attribute scaling. */
  MIN_STAMINA_EFFECT: 0.72,
  /** Penalty conversion baseline before composure/pressure adjustment. */
  PENALTY_BASE_RATE: 0.76,
  /** Average bounce radius off the korf on missed shots (m). */
  REBOUND_SCATTER_MAX: 3.8,
} as const;

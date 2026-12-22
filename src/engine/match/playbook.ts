/**
 * Designed attacking plays. A play is a few steps; each step says where the four
 * attackers go and who has the ball. The play ends with a shot by the last carrier.
 * Slots 0 and 1 are the two women of the vak, slots 2 and 3 the two men.
 */
import { COURT, KORF_POSITIONS } from '../constants';
import { TUNING } from '../tuning';
import type { Club, LeagueWorld, Play, PlaySpot, PlayStep, TeamTactics, VakTactics, ZoneSide } from '../types';
import { clampToZone } from './tactics';

export const PLAY_SLOT_LABELS = ['Woman 1', 'Woman 2', 'Man 1', 'Man 2'] as const;

/** Court limits of a spot, in metres from the korf. `towards` points to the centre line. */
export const PLAY_BOUNDS = {
  towards: { min: -COURT.KORF_FROM_BACKLINE + 0.5, max: 20 - COURT.KORF_FROM_BACKLINE - 0.5 },
  side: { min: -COURT.WIDTH / 2 + 0.5, max: COURT.WIDTH / 2 - 0.5 },
};

export function clampSpot(spot: PlaySpot): PlaySpot {
  const clamp = (n: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, n)) * 10) / 10;
  return {
    towards: clamp(spot.towards, PLAY_BOUNDS.towards.min, PLAY_BOUNDS.towards.max),
    side: clamp(spot.side, PLAY_BOUNDS.side.min, PLAY_BOUNDS.side.max),
  };
}

/** A play spot as a position on the court for the zone being attacked. */
export function spotPosition(zone: ZoneSide, spot: PlaySpot) {
  const korf = KORF_POSITIONS[zone];
  const dirToCenter = zone === 'left' ? 1 : -1;
  return clampToZone({ x: korf.x + dirToCenter * spot.towards, y: korf.y + spot.side }, zone);
}

/** Orders the ids of a vak by play slot: women first, then men. */
export function playSlots<T extends { gender: 'F' | 'M' }>(players: readonly T[]): T[] {
  return [...players.filter((p) => p.gender === 'F'), ...players.filter((p) => p.gender === 'M')];
}

const at = (towards: number, side: number): PlaySpot => ({ towards, side });
const step = (ball: number, ...spots: [PlaySpot, PlaySpot, PlaySpot, PlaySpot]): PlayStep => ({ ball, spots });

export const READY_PLAYS: readonly Play[] = [
  {
    id: 'ready-feed',
    name: 'Feed under the korf',
    steps: [
      step(0, at(6, -4), at(6, 4), at(-1.5, 0), at(8, 0)),
      step(2, at(5, -5), at(5, 5), at(-1, 0), at(8, 0)),
      step(3, at(4, -6), at(4, 6), at(-1.5, 1), at(5, 0)),
    ],
  },
  {
    id: 'ready-screen',
    name: 'Screen wide',
    steps: [
      step(3, at(2, -6), at(6, 2), at(-1, 0), at(8, -1)),
      step(3, at(5, -2), at(3, 6), at(1, -3), at(8, 0)),
      step(1, at(5, -2), at(4, 6), at(-1, 0), at(7, -3)),
    ],
  },
  {
    id: 'ready-backdoor',
    name: 'Backdoor run',
    steps: [
      step(1, at(7, -3), at(7, 3), at(5, -6), at(-1, 1)),
      step(2, at(7, -2), at(7, 4), at(6, -5), at(0, 4)),
      step(0, at(2, 0), at(8, 3), at(6, -4), at(-1, 3)),
    ],
  },
];

/** The plays a vak may run, with their weights. */
export function vakPlays(tactics: Pick<TeamTactics, 'playbook'>, vak: VakTactics): Array<{ play: Play; weight: number }> {
  return (vak.plays ?? []).flatMap((choice) => {
    const play = tactics.playbook?.find((p) => p.id === choice.id);
    return play && play.steps.length > 0 ? [{ play, weight: choice.weight }] : [];
  });
}

export const playKey = (playId: string): string => `play:${playId}`;

export function playFamiliarity(club: Pick<Club, 'familiarity'>, playId: string): number {
  return club.familiarity?.[playKey(playId)] ?? TUNING.playbook.startFamiliarity;
}

/** How well a play is run: 0 for a new play, 1 for a fully drilled one. */
export function playSharpness(club: Pick<Club, 'familiarity'>, playId: string): number {
  const start = TUNING.playbook.startFamiliarity;
  return Math.min(1, Math.max(0, (playFamiliarity(club, playId) - start) / (100 - start)));
}

/** Extra practice for the plays in use. */
export function practisePlays(club: Club, tactics: TeamTactics, gain: number): void {
  const used = new Set(
    (['vak1', 'vak2'] as const).flatMap((vak) => vakPlays(tactics, tactics.vakTactics[vak]).map((p) => p.play.id)),
  );
  if (used.size === 0) return;
  const next = { ...(club.familiarity ?? {}) };
  for (const id of used) next[playKey(id)] = Math.min(100, playFamiliarity(club, id) + gain);
  club.familiarity = next;
}

/** Strong AI clubs run one of the ready-made plays in both vaks. */
export function giveAiPlays(world: LeagueWorld, managedClubId: string): LeagueWorld {
  return {
    ...world,
    clubs: world.clubs.map((club, i) => {
      if (club.id === managedClubId || club.tier < TUNING.playbook.aiMinTier || club.defaultTactics.playbook) return club;
      const play = READY_PLAYS[i % READY_PLAYS.length]!;
      const { vakTactics } = club.defaultTactics;
      const plays = [{ id: play.id, weight: 1 }];
      return {
        ...club,
        defaultTactics: {
          ...club.defaultTactics,
          playbook: [structuredClone(play) as Play],
          vakTactics: { vak1: { ...vakTactics.vak1, plays }, vak2: { ...vakTactics.vak2, plays } },
        },
      };
    }),
  };
}

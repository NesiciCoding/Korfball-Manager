/**
 * Scripted 4v4 half-court sequence in metres, for the 3D match prototype.
 * Pure data and maths: no Three.js and no connection to the 2D match engine.
 * x runs along the court (-20 to 20), z across it (-10 to 10), y is height.
 */
import { COURT, KORF_POSITIONS } from '../../engine';

export interface Vec {
  x: number;
  y: number;
  z: number;
}

export const KORF_HEIGHT = 3.5;
export const KORF: Vec = { x: KORF_POSITIONS.right.x - COURT.LENGTH / 2, y: KORF_HEIGHT, z: KORF_POSITIONS.right.y - COURT.WIDTH / 2 };

export interface PlayerState {
  id: number;
  attacker: boolean;
  female: boolean;
  pos: Vec;
  jumping: boolean;
}

/** Attacker spots around the post, two men and two women. */
const SPOTS: Array<[number, number]> = [[-5, -5], [-5, 5], [2.5, -4], [1.5, 3.5]];

type Step =
  | { kind: 'pass'; from: number; to: number }
  | { kind: 'shot'; from: number; scores: boolean }
  | { kind: 'rebound'; to: number };

export const SCRIPT: Step[] = [
  { kind: 'pass', from: 0, to: 1 },
  { kind: 'pass', from: 1, to: 2 },
  { kind: 'pass', from: 2, to: 3 },
  { kind: 'shot', from: 3, scores: false },
  { kind: 'rebound', to: 2 },
  { kind: 'pass', from: 2, to: 0 },
  { kind: 'shot', from: 0, scores: true },
  { kind: 'rebound', to: 1 },
];

export const STEP_SECONDS: Record<Step['kind'], number> = { pass: 0.9, shot: 1.5, rebound: 1.2 };
export const LOOP_SECONDS = SCRIPT.reduce((sum, s) => sum + STEP_SECONDS[s.kind], 0);

const HANDS = 2.1;

function home(i: number, t: number): Vec {
  const [dx, dz] = SPOTS[i % 4]!;
  // Attackers move around their spot; defenders stay between them and the post.
  const x = KORF.x + dx + Math.sin(t * 1.3 + i * 1.7) * 0.9;
  const z = KORF.z + dz + Math.cos(t * 1.1 + i * 2.3) * 0.9;
  if (i < 4) return { x, y: 0, z };
  const a = home(i - 4, t - 0.25);
  return { x: a.x + (KORF.x - a.x) * 0.22, y: 0, z: a.z + (KORF.z - a.z) * 0.22 };
}

/** A point on a parabola from a to b that rises `lift` metres above the straight line. */
export function arc(a: Vec, b: Vec, lift: number, p: number): Vec {
  return {
    x: a.x + (b.x - a.x) * p,
    y: a.y + (b.y - a.y) * p + lift * 4 * p * (1 - p),
    z: a.z + (b.z - a.z) * p,
  };
}

export function sequenceAt(time: number): { players: PlayerState[]; ball: Vec; label: string; goals: number } {
  const loop = Math.floor(time / LOOP_SECONDS);
  let t = time - loop * LOOP_SECONDS;
  let index = 0;
  let goals = loop;
  while (t > STEP_SECONDS[SCRIPT[index]!.kind]) {
    const step = SCRIPT[index]!;
    if (step.kind === 'shot' && step.scores) goals++;
    t -= STEP_SECONDS[step.kind];
    index++;
  }
  const step = SCRIPT[index]!;
  const p = t / STEP_SECONDS[step.kind];
  const players: PlayerState[] = Array.from({ length: 8 }, (_, i) => ({
    id: i,
    attacker: i < 4,
    female: i % 4 >= 2,
    pos: home(i, time),
    jumping: false,
  }));
  const hands = (i: number): Vec => ({ ...players[i]!.pos, y: HANDS });
  const jump = (i: number, amount: number) => {
    const player = players[i]!;
    player.pos.y = Math.max(0, Math.sin(amount * Math.PI)) * 0.55;
    player.jumping = player.pos.y > 0.05;
  };

  let ball: Vec;
  let label: string;
  if (step.kind === 'pass') {
    ball = arc(hands(step.from), hands(step.to), 1, p);
    label = 'Pass';
  } else if (step.kind === 'shot') {
    jump(step.from, p * 2);
    // Scoring shots drop through the korf; misses hit the rim and bounce up.
    const target = step.scores ? KORF : { x: KORF.x - 0.25, y: KORF_HEIGHT + 0.15, z: KORF.z };
    const end = step.scores ? { ...KORF, y: 2.6 } : { x: KORF.x - 1.6, y: 3.2, z: KORF.z + 0.8 };
    ball = p < 0.75 ? arc(hands(step.from), target, 2.4, p / 0.75) : arc(target, end, step.scores ? 0 : 0.8, (p - 0.75) / 0.25);
    label = p < 0.75 ? 'Shot' : step.scores ? 'Goal!' : 'Off the rim';
  } else {
    jump(step.to, p);
    const scored = SCRIPT[index - 1]?.kind === 'shot' && (SCRIPT[index - 1] as { scores: boolean }).scores;
    const from = scored ? { ...KORF, y: 2.6 } : { x: KORF.x - 1.6, y: 3.2, z: KORF.z + 0.8 };
    ball = arc(from, hands(step.to), 0.4, p);
    label = 'Rebound';
  }
  return { players, ball, label, goals };
}

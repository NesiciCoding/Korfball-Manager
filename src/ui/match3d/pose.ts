/**
 * Body poses for the 3D players, as joint angles in radians. Pure maths, no Three.js.
 * Arm and leg angles raise the limb forward from hanging down; π points straight up.
 */
export type Stance = 'idle' | 'run' | 'hold' | 'defend';
export type Action = 'shoot' | 'pass' | 'rebound';

export interface Pose {
  leftHip: number;
  rightHip: number;
  leftKnee: number;
  rightKnee: number;
  leftArm: number;
  rightArm: number;
  leftElbow: number;
  rightElbow: number;
  /** Upper body tilted forward. */
  lean: number;
  /** Height of the hips above standing, in metres. */
  bob: number;
}

export const ACTION_MS: Record<Action, number> = { shoot: 650, pass: 350, rebound: 700 };

const still: Pose = {
  leftHip: 0, rightHip: 0, leftKnee: 0, rightKnee: 0,
  leftArm: 0.08, rightArm: 0.08, leftElbow: 0.25, rightElbow: 0.25,
  lean: 0, bob: 0,
};

/** `phase` is the running cycle (radians) for 'run', and any steady clock otherwise. */
export function stancePose(stance: Stance, phase: number): Pose {
  if (stance === 'run') {
    const swing = Math.sin(phase);
    return {
      leftHip: swing * 0.75,
      rightHip: -swing * 0.75,
      leftKnee: 0.25 + Math.max(0, -Math.cos(phase)) * 1.1,
      rightKnee: 0.25 + Math.max(0, Math.cos(phase)) * 1.1,
      leftArm: -swing * 0.8,
      rightArm: swing * 0.8,
      leftElbow: 1.2,
      rightElbow: 1.2,
      lean: 0.18,
      bob: Math.abs(Math.cos(phase)) * 0.06,
    };
  }
  const breathe = Math.sin(phase) * 0.012;
  if (stance === 'hold') {
    return { ...still, leftArm: 0.75, rightArm: 0.75, leftElbow: 1.1, rightElbow: 1.1, leftKnee: 0.15, rightKnee: 0.15, lean: 0.08, bob: breathe };
  }
  // Defending: knees bent, one arm up toward the ball.
  if (stance === 'defend') {
    return { ...still, leftHip: 0.35, rightHip: -0.15, leftKnee: 0.45, rightKnee: 0.3, rightArm: 2.75, rightElbow: 0.1, leftArm: 0.5, bob: breathe - 0.05 };
  }
  return { ...still, bob: breathe };
}

const mix = (a: Pose, b: Pose, k: number): Pose => {
  const out = { ...a };
  for (const key of Object.keys(a) as Array<keyof Pose>) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
};

/** A one-off movement laid over the stance. `t` runs from 0 to 1. */
export function actionPose(base: Pose, action: Action, t: number): Pose {
  if (t < 0 || t >= 1) return base;
  // Move into the pose quickly, hold it, then ease back.
  const weight = t < 0.2 ? t / 0.2 : t > 0.75 ? (1 - t) / 0.25 : 1;
  const target: Pose =
    action === 'pass'
      ? { ...base, leftArm: 1.55, rightArm: 1.55, leftElbow: 1.3 * (1 - t), rightElbow: 1.3 * (1 - t), lean: 0.2 }
      : action === 'shoot'
        ? { ...base, leftArm: 2.85, rightArm: 2.85, leftElbow: 1.2 * (1 - Math.min(1, t * 2)), rightElbow: 1.2 * (1 - Math.min(1, t * 2)), leftHip: 0.1, rightHip: -0.1, leftKnee: 0.5 * (1 - t), rightKnee: 0.5 * (1 - t), lean: -0.05 }
        : { ...base, leftArm: 3, rightArm: 3, leftElbow: 0.1, rightElbow: 0.1, leftKnee: 0.4, rightKnee: 0.2, lean: 0 };
  return mix(base, target, weight);
}

/** Turns `from` toward `to` by at most `step`, the short way round. */
export function turnToward(from: number, to: number, step: number): number {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-step, Math.min(step, gap));
}

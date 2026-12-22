import type { TeamTactics } from '../engine';

/** What a higher value of each team instruction does in the match engine. */
export const SLIDER_HINTS: Record<keyof TeamTactics['sliders'], string> = {
  tempo: 'Higher: the ball moves quicker and attacks take less time.',
  shootingAggression: 'Higher: players shoot sooner and more often.',
  pressIntensity: 'Higher: more steals, but more fouls and more tired players.',
  riskTolerance: 'Higher: riskier passes, so more interceptions against you.',
};

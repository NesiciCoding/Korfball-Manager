import type { FreePassPlay, Player, VakId } from '../types';

function name(player?: Player): string {
  if (!player) return 'Unknown';
  return `${player.firstName} ${player.lastName}`;
}

export function formatClock(second: number): string {
  const m = Math.floor(second / 60);
  const s = second % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const FREE_PASS_LABELS: Record<FreePassPlay, string> = {
  fake_and_shoot: 'fake-and-shoot',
  backdoor_split: 'backdoor split',
  screen_pop: 'screen-and-pop',
  corner_overload: 'corner overload',
};

export const commentary = {
  throwOff: (home: string, away: string) =>
    `Throw-off! ${home} and ${away} start the match.`,

  goal: (scorer: Player, dist: number, freeShot: boolean, assister?: Player) => {
    const rangeLabel = dist < 3.8 ? 'from close range' : dist < 6.8 ? 'from mid-range' : 'from long distance';
    const shotKind = freeShot ? 'clean free shot' : 'tight release';
    if (assister && assister.id !== scorer.id) {
      return `GOAL! ${name(scorer)} finishes a ${shotKind} ${rangeLabel} (${dist.toFixed(1)}m), fed by ${name(assister)}.`;
    }
    return `GOAL! ${name(scorer)} sinks a ${shotKind} ${rangeLabel} (${dist.toFixed(1)}m).`;
  },

  missedShot: (shooter: Player, dist: number, freeShot: boolean) => {
    const kind = freeShot ? 'open look' : 'hurried shot';
    return `${name(shooter)} misses a ${kind} from ${dist.toFixed(1)}m — ball bounces off the rim.`;
  },

  defendedShot: (shooter: Player, defender: Player) =>
    `Defended shot! ${name(defender)} gets a hand up in front of ${name(shooter)} — whistle blows, turnover.`,

  shotClockViolation: (teamName: string) =>
    `Shot clock violation on ${teamName}! Possession turns over after 25 seconds.`,

  steal: (defender: Player, passer: Player) =>
    `Intercepted! ${name(defender)} reads ${name(passer)}'s feed and jumps the lane.`,

  turnover: (player: Player) =>
    `Turnover by ${name(player)} — loose pass drifts out of reach.`,

  offensiveRebound: (rebounder: Player) =>
    `Offensive rebound secured by ${name(rebounder)} — shot clock resets to 25.`,

  defensiveRebound: (rebounder: Player) =>
    `${name(rebounder)} grabs the defensive rebound and clears the zone.`,

  penaltyAwarded: (fouler: Player, winner: Player) =>
    `PENALTY! ${name(fouler)} fouls ${name(winner)} denying a scoring chance.`,

  penaltyScored: (shooter: Player) =>
    `PENALTY SCORED! ${name(shooter)} stays calm from 2.5m.`,

  penaltyMissed: (shooter: Player) =>
    `PENALTY MISSED! ${name(shooter)} bounces it off the rim from 2.5m.`,

  freePassAwarded: (fouler: Player, winner: Player) =>
    `Free pass awarded after contact from ${name(fouler)} on ${name(winner)}.`,

  freePassPlay: (play: FreePassPlay, taker: Player, shooter: Player, result: 'goal' | 'missed_shot' | 'turnover' | 'foul_drawn') => {
    const label = FREE_PASS_LABELS[play];
    if (result === 'goal') {
      return `FREE PASS GOAL (${label})! ${name(taker)} sets it up and ${name(shooter)} converts.`;
    }
    if (result === 'missed_shot') {
      return `Free pass (${label}): ${name(shooter)} fires off ${name(taker)}'s restart and rims out.`;
    }
    if (result === 'foul_drawn') {
      return `Free pass (${label}): foul drawn inside the arc on the restart!`;
    }
    return `Free pass (${label}) broken up by the defense — turnover!`;
  },

  vakSwap: (totalGoals: number) =>
    `Two goals scored (${totalGoals} total) — both teams swap attack and defense vaks!`,

  substitution: (teamName: string, vak: VakId, outPlayer: Player, inPlayer: Player) =>
    `Sub (${teamName}, ${vak}): ${name(inPlayer)} comes on for ${name(outPlayer)}.`,

  timeout: (teamName: string) =>
    `Timeout called by ${teamName}. The clock stops for 1 minute.`,

  timeoutEnd: (teamName: string) =>
    `Timeout over for ${teamName}. Play resumes.`,

  halftime: (homeGoals: number, awayGoals: number) =>
    `Halftime! Score stands ${homeGoals}–${awayGoals}. Teams switch ends.`,

  overtimeStart: (homeGoals: number, awayGoals: number) =>
    `Tied at ${homeGoals}–${awayGoals}! Golden-goal overtime begins — next goal wins!`,

  fulltime: (home: string, away: string, homeGoals: number, awayGoals: number) =>
    `Full time! ${home} ${homeGoals}–${awayGoals} ${away}.`,
};

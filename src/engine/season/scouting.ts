import type { AttackStyle, Club, DefenseStyle, FreePassPlay, Player } from '../types';

const ATTACK_LABELS: Record<AttackStyle, string> = {
  static: 'Static 3-1 anchor attack',
  dynamic: 'Dynamic running 4-0 attack',
  one_sided: 'One-sided overload attack',
};

const DEFENSE_LABELS: Record<DefenseStyle, string> = {
  standard: 'Standard back defense',
  front: 'Front defense (voorverdedigen)',
  zone_switch: 'Zone-switch help defense',
};

const FREE_PASS_LABELS: Record<FreePassPlay, string> = {
  fake_and_shoot: 'Fake & Shoot',
  backdoor_split: 'Backdoor Split',
  screen_pop: 'Screen & Pop',
  corner_overload: 'Corner Overload',
};

export interface ScoutPlayer {
  id: string;
  name: string;
  gender: 'F' | 'M';
  reason: string;
  value: number;
}

export interface ScoutReport {
  opponentName: string;
  attackStyle: AttackStyle;
  defenseStyle: DefenseStyle;
  freePass: FreePassPlay;
  attackLabel: string;
  defenseLabel: string;
  freePassLabel: string;
  dangerPlayers: ScoutPlayer[];
  tips: string[];
  summary: string;
}

/** Builds a short pre-match scouting report for the next opponent. */
export function buildScoutReport(opponent: Club, myClub?: Club): ScoutReport {
  const mainVak = opponent.defaultTactics.vakTactics.vak1;
  const players = opponent.roster.filter((p) => p.injuryMatches === 0);
  const byShooting = [...players].sort((a, b) => b.attributes.shooting - a.attributes.shooting);
  const byDefense = [...players].sort(
    (a, b) => b.attributes.marking + b.attributes.stealing - (a.attributes.marking + a.attributes.stealing),
  );
  const byRebound = [...players].sort((a, b) => b.attributes.rebounding - a.attributes.rebounding);

  const dangerPlayers: ScoutPlayer[] = [];
  const addDanger = (p: Player | undefined, reason: string, value: number) => {
    if (!p || dangerPlayers.some((d) => d.id === p.id)) return;
    dangerPlayers.push({
      id: p.id,
      name: `${p.firstName} ${p.lastName}`,
      gender: p.gender,
      reason,
      value,
    });
  };
  addDanger(byShooting[0], 'Top shooter', byShooting[0]?.attributes.shooting ?? 0);
  addDanger(byDefense[0], 'Best marker', byDefense[0]?.attributes.marking ?? 0);
  addDanger(byRebound[0], 'Strong rebounder', byRebound[0]?.attributes.rebounding ?? 0);

  const tips: string[] = [];
  const defenseStyle = mainVak.defenseStyle;
  const attackStyle = mainVak.attackStyle;

  if (defenseStyle === 'front') {
    tips.push('They press the passing lanes. Use the Backdoor Split free pass and dynamic cuts.');
  } else if (defenseStyle === 'zone_switch') {
    tips.push('They protect the korf. Use Screen & Pop or Corner Overload for outside shots.');
  } else {
    tips.push('They defend between attacker and korf. Move the ball quickly to create free shots.');
  }

  if (attackStyle === 'dynamic') {
    tips.push('They run a 4-0 attack with constant cuts. Keep matchups tight and avoid switching off.');
  } else if (attackStyle === 'one_sided') {
    tips.push('They overload one wing for a star shooter. Deny that shooter the ball.');
  } else {
    tips.push('They use a static 3-1 attack and look for the rebound. Box out the rebounder.');
  }

  if (mainVak.preferredFreePass === 'backdoor_split') {
    tips.push('On free passes, watch the backdoor cut behind your front defender.');
  } else if (mainVak.preferredFreePass === 'screen_pop') {
    tips.push('On free passes, fight through the screen and stay close to the shooter.');
  } else if (mainVak.preferredFreePass === 'corner_overload') {
    tips.push('On free passes, communicate to handle the corner overload.');
  } else {
    tips.push('On free passes, do not jump early on the fake.');
  }

  if (myClub) {
    const myAvgMark =
      myClub.roster.reduce((s, p) => s + p.attributes.marking, 0) / Math.max(1, myClub.roster.length);
    const oppAvgShoot =
      players.reduce((s, p) => s + p.attributes.shooting, 0) / Math.max(1, players.length);
    if (oppAvgShoot > myAvgMark + 6) {
      tips.push('Their shooting is stronger than your marking. Raise press intensity or use Zone-Switch help.');
    } else if (myAvgMark > oppAvgShoot + 6) {
      tips.push('Your marking is stronger than their shooting. Keep calm and close out shots.');
    }
  }

  return {
    opponentName: opponent.name,
    attackStyle,
    defenseStyle,
    freePass: mainVak.preferredFreePass,
    attackLabel: ATTACK_LABELS[attackStyle],
    defenseLabel: DEFENSE_LABELS[defenseStyle],
    freePassLabel: FREE_PASS_LABELS[mainVak.preferredFreePass],
    dangerPlayers,
    tips,
    summary: `${opponent.name} play ${ATTACK_LABELS[attackStyle].toLowerCase()} against ${DEFENSE_LABELS[defenseStyle].toLowerCase()}.`,
  };
}

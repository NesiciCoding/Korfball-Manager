import {
  getOverallRating,
  scorePlayerForRole,
} from '../match/tactics';
import type {
  AttackStyle,
  DefenseStyle,
  FreePassPlay,
  Player,
  PlayerRole,
  TeamTactics,
  VakId,
  VakLineup,
} from '../types';

function assignRolesForVak(players: readonly Player[]): Record<string, PlayerRole> {
  const remaining = [...players];
  const roles: Record<string, PlayerRole> = {};
  const roleOrder: PlayerRole[] = ['rebounder', 'shooter', 'playmaker', 'allrounder'];

  for (const role of roleOrder) {
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const s = scorePlayerForRole(remaining[i]!, role);
      if (s > bestScore) {
        bestScore = s;
        bestIdx = i;
      }
    }
    const chosen = remaining.splice(bestIdx, 1)[0];
    if (chosen) {
      roles[chosen.id] = role;
    }
  }
  return roles;
}

function chooseAttackStyle(players: readonly Player[]): AttackStyle {
  const avgReb = players.reduce((s, p) => s + p.attributes.rebounding, 0) / players.length;
  const avgCut = players.reduce((s, p) => s + p.attributes.cutting + p.attributes.pace, 0) / (players.length * 2);
  const maxShoot = Math.max(...players.map((p) => p.attributes.shooting));

  if (maxShoot - avgReb > 12) return 'one_sided';
  if (avgCut > avgReb + 3) return 'dynamic';
  return 'static';
}

function chooseDefenseStyle(players: readonly Player[]): DefenseStyle {
  const avgSteal = players.reduce((s, p) => s + p.attributes.stealing + p.attributes.pace, 0) / (players.length * 2);
  const avgReb = players.reduce((s, p) => s + p.attributes.rebounding + p.attributes.teamwork, 0) / (players.length * 2);
  const avgMark = players.reduce((s, p) => s + p.attributes.marking, 0) / players.length;

  if (avgSteal > avgMark + 3) return 'front';
  if (avgReb > avgMark + 2) return 'zone_switch';
  return 'standard';
}

function chooseFreePassPlay(attackStyle: AttackStyle, players: readonly Player[]): FreePassPlay {
  const avgComposure = players.reduce((s, p) => s + p.attributes.composure, 0) / players.length;
  if (attackStyle === 'dynamic') return 'backdoor_split';
  if (attackStyle === 'one_sided') return 'corner_overload';
  return avgComposure >= 60 ? 'fake_and_shoot' : 'screen_pop';
}

/**
 * Builds optimal, legal (strict 2M + 2F per vak) starting tactics for a club roster.
 * Balances both vaks so neither division is a glaring liability on swaps.
 */
/** Picks a fresh line-up. Designed plays and where they are used carry over from `previous`. */
export function buildDefaultTactics(roster: readonly Player[], previous?: TeamTactics): TeamTactics {
  const healthy = roster.filter((p) => p.injuryMatches === 0);
  const males = healthy
    .filter((p) => p.gender === 'M')
    .sort((a, b) => getOverallRating(b) * 0.7 + b.fitness * 0.3 - (getOverallRating(a) * 0.7 + a.fitness * 0.3));
  const females = healthy
    .filter((p) => p.gender === 'F')
    .sort((a, b) => getOverallRating(b) * 0.7 + b.fitness * 0.3 - (getOverallRating(a) * 0.7 + a.fitness * 0.3));

  if (males.length < 4 || females.length < 4) {
    throw new Error(`Club roster needs at least 4 healthy M and 4 healthy F (got ${males.length}M, ${females.length}F).`);
  }

  // Snake-draft top 4M & 4F across Vak 1 and Vak 2 to balance two-way strength.
  const vak1Players: Player[] = [males[0]!, males[3]!, females[0]!, females[3]!];
  const vak2Players: Player[] = [males[1]!, males[2]!, females[1]!, females[2]!];

  const vak1: VakLineup = {
    playerIds: [vak1Players[0]!.id, vak1Players[1]!.id, vak1Players[2]!.id, vak1Players[3]!.id],
    roles: assignRolesForVak(vak1Players),
  };
  const vak2: VakLineup = {
    playerIds: [vak2Players[0]!.id, vak2Players[1]!.id, vak2Players[2]!.id, vak2Players[3]!.id],
    roles: assignRolesForVak(vak2Players),
  };

  const v1Att = chooseAttackStyle(vak1Players);
  const v2Att = chooseAttackStyle(vak2Players);
  const v1Def = chooseDefenseStyle(vak1Players);
  const v2Def = chooseDefenseStyle(vak2Players);

  const avgPace =
    [...vak1Players, ...vak2Players].reduce((s, p) => s + p.attributes.pace, 0) / 8;
  const avgShoot =
    [...vak1Players, ...vak2Players].reduce((s, p) => s + p.attributes.shooting, 0) / 8;
  const avgPass =
    [...vak1Players, ...vak2Players].reduce((s, p) => s + p.attributes.passing, 0) / 8;

  const vakTactics: Record<VakId, TeamTactics['vakTactics'][VakId]> = {
    vak1: {
      attackStyle: v1Att,
      defenseStyle: v1Def,
      preferredFreePass: chooseFreePassPlay(v1Att, vak1Players),
    },
    vak2: {
      attackStyle: v2Att,
      defenseStyle: v2Def,
      preferredFreePass: chooseFreePassPlay(v2Att, vak2Players),
    },
  };

  for (const vak of ['vak1', 'vak2'] as const) {
    const plays = previous?.vakTactics[vak].plays;
    if (plays) vakTactics[vak] = { ...vakTactics[vak], plays };
  }
  return {
    vak1,
    vak2,
    vakTactics,
    sliders: {
      tempo: Math.round(Math.min(80, Math.max(30, avgPace * 0.9))),
      shootingAggression: Math.round(Math.min(75, Math.max(35, avgShoot * 0.85))),
      pressIntensity: Math.round(Math.min(78, Math.max(32, avgPace * 0.82))),
      riskTolerance: Math.round(Math.min(72, Math.max(28, avgPass * 0.82))),
    },
    matchups: {},
    ...(previous?.playbook ? { playbook: previous.playbook } : {}),
  };
}

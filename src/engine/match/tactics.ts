import { COURT, KORF_POSITIONS, RULES } from '../constants';
import { clamp } from '../rng';
import type {
  AttackStyle,
  DefenseStyle,
  Gender,
  Player,
  PlayerRole,
  TeamTactics,
  VakId,
  VakLineup,
  Vec2,
  ZoneSide,
} from '../types';

export interface TacticsValidationResult {
  valid: boolean;
  errors: string[];
}

export function getGenderCounts(players: readonly Player[]): { M: number; F: number } {
  let M = 0;
  let F = 0;
  for (const p of players) {
    if (p.gender === 'M') M++;
    else F++;
  }
  return { M, F };
}

/**
 * Validates strict IKF indoor korfball lineup rules:
 * - 4 distinct players in Vak 1 and 4 distinct players in Vak 2 (8 unique total)
 * - Exactly 2 males and 2 females in each vak
 * - All playerIds exist on the roster and are healthy
 * - Any specified defensive matchup must be between same-gender players
 */
export function validateTeamTactics(
  roster: readonly Player[],
  tactics: TeamTactics,
  opponentRoster?: readonly Player[],
): TacticsValidationResult {
  const errors: string[] = [];
  const byId = new Map<string, Player>();
  for (const p of roster) byId.set(p.id, p);

  const seen = new Set<string>();
  const vaks: Array<[VakId, VakLineup]> = [
    ['vak1', tactics.vak1],
    ['vak2', tactics.vak2],
  ];

  for (const [vakId, lineup] of vaks) {
    if (lineup.playerIds.length !== RULES.PLAYERS_PER_VAK) {
      errors.push(`${vakId} must contain exactly ${RULES.PLAYERS_PER_VAK} players.`);
      continue;
    }

    const vakPlayers: Player[] = [];
    for (const id of lineup.playerIds) {
      if (seen.has(id)) {
        errors.push(`Player ${id} is assigned more than once across vaks.`);
      }
      seen.add(id);
      const p = byId.get(id);
      if (!p) {
        errors.push(`Player ${id} in ${vakId} is not on this club roster.`);
        continue;
      }
      if (p.injuryMatches > 0) {
        errors.push(`Player ${p.firstName} ${p.lastName} in ${vakId} is injured.`);
      }
      vakPlayers.push(p);
    }

    const counts = getGenderCounts(vakPlayers);
    if (vakPlayers.length === RULES.PLAYERS_PER_VAK) {
      if (counts.M !== RULES.MALES_PER_VAK || counts.F !== RULES.FEMALES_PER_VAK) {
        errors.push(
          `${vakId} must have ${RULES.MALES_PER_VAK}M + ${RULES.FEMALES_PER_VAK}F (got ${counts.M}M + ${counts.F}F).`,
        );
      }
    }
  }

  if (opponentRoster) {
    const oppById = new Map<string, Player>();
    for (const p of opponentRoster) oppById.set(p.id, p);
    for (const [defId, attId] of Object.entries(tactics.matchups)) {
      const def = byId.get(defId);
      const att = oppById.get(attId);
      if (def && att && def.gender !== att.gender) {
        errors.push(
          `Illegal cross-gender matchup: ${def.firstName} ${def.lastName} (${def.gender}) cannot defend ${att.firstName} ${att.lastName} (${att.gender}).`,
        );
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/** Computes a player's suitability score (0-100) for a given korfball role. */
export function scorePlayerForRole(player: Player, role: PlayerRole): number {
  const a = player.attributes;
  switch (role) {
    case 'shooter':
      return a.shooting * 0.4 + a.composure * 0.22 + a.cutting * 0.2 + a.pace * 0.1 + a.stamina * 0.08;
    case 'rebounder':
      return (
        a.rebounding * 0.46 +
        ((player.heightCm - 160) * 1.4) * 0.14 +
        a.marking * 0.18 +
        a.teamwork * 0.12 +
        a.stamina * 0.1
      );
    case 'playmaker':
      return a.passing * 0.38 + a.teamwork * 0.26 + a.cutting * 0.14 + a.stealing * 0.12 + a.composure * 0.1;
    case 'allrounder':
      return (
        a.shooting * 0.14 +
        a.passing * 0.14 +
        a.cutting * 0.14 +
        a.marking * 0.16 +
        a.rebounding * 0.14 +
        a.stealing * 0.1 +
        a.stamina * 0.1 +
        a.pace * 0.08
      );
  }
}

/** Computes a player's overall korfball rating (1-100). */
export function getOverallRating(player: Player): number {
  const a = player.attributes;
  return Math.round(
    a.shooting * 0.15 +
      a.composure * 0.1 +
      a.cutting * 0.11 +
      a.passing * 0.11 +
      a.marking * 0.14 +
      a.stealing * 0.08 +
      a.rebounding * 0.13 +
      a.stamina * 0.07 +
      a.pace * 0.05 +
      a.teamwork * 0.06,
  );
}

export interface AttackStyleModifiers {
  /** Relative shot-clock pace multiplier. */
  cutFrequency: number;
  /** Bonus to securing offensive rebounds. */
  reboundBonus: number;
  /** Bonus/penalty to pass completion & turnover risk. */
  passSecurityMod: number;
  /** Extra difficulty for defenders trying to front-defend cutters. */
  antiFrontDefense: number;
  /** Stamina drain multiplier while attacking. */
  staminaDrain: number;
  /** How often attackers create clean open shots via movement. */
  freeShotCreation: number;
}

export function getAttackStyleModifiers(style: AttackStyle): AttackStyleModifiers {
  switch (style) {
    case 'static':
      return {
        cutFrequency: 0.85,
        reboundBonus: 0.12,
        passSecurityMod: 0.05,
        antiFrontDefense: -0.04,
        staminaDrain: 0.92,
        freeShotCreation: -0.02,
      };
    case 'dynamic':
      return {
        cutFrequency: 1.28,
        reboundBonus: -0.05,
        passSecurityMod: -0.03,
        antiFrontDefense: 0.1,
        staminaDrain: 1.16,
        freeShotCreation: 0.08,
      };
    case 'one_sided':
      return {
        cutFrequency: 1.05,
        reboundBonus: 0.05,
        passSecurityMod: 0.01,
        antiFrontDefense: 0.03,
        staminaDrain: 1.02,
        freeShotCreation: 0.05,
      };
  }
}

export interface DefenseStyleModifiers {
  /** Multiplier for arm-length contest reach (defended shots). */
  reachBonus: number;
  /** Bonus to stealing/intercepting passes. */
  interceptBonus: number;
  /** Penalty risk multiplier (front defense draws more contact fouls). */
  foulRiskMult: number;
  /** Extra chance attacker slips behind defender for a free shot. */
  backdoorVulnerability: number;
  /** Defensive rebound positioning bonus. */
  reboundBonus: number;
  /** Stamina drain multiplier while defending. */
  staminaDrain: number;
}

export function getDefenseStyleModifiers(style: DefenseStyle): DefenseStyleModifiers {
  switch (style) {
    case 'standard':
      return {
        reachBonus: 0.08,
        interceptBonus: -0.02,
        foulRiskMult: 0.92,
        backdoorVulnerability: -0.03,
        reboundBonus: 0.02,
        staminaDrain: 0.96,
      };
    case 'front':
      return {
        reachBonus: -0.06,
        interceptBonus: 0.12,
        foulRiskMult: 1.32,
        backdoorVulnerability: 0.12,
        reboundBonus: -0.07,
        staminaDrain: 1.18,
      };
    case 'zone_switch':
      return {
        reachBonus: 0.04,
        interceptBonus: 0.02,
        foulRiskMult: 0.98,
        backdoorVulnerability: -0.08,
        reboundBonus: 0.09,
        staminaDrain: 1.03,
      };
  }
}

/** Ensures a coordinate stays strictly inside a specific zone half (left or right). */
export function clampToZone(pos: Vec2, zone: ZoneSide): Vec2 {
  const m = COURT.MARGIN;
  const minX = zone === 'left' ? m : COURT.CENTER_X + m;
  const maxX = zone === 'left' ? COURT.CENTER_X - m : COURT.LENGTH - m;
  return {
    x: clamp(pos.x, minX, maxX),
    y: clamp(pos.y, m, COURT.WIDTH - m),
  };
}

/**
 * Computes desired offensive anchor coordinate for a role inside the given attacking zone
 * based on the chosen attack style and a gentle rotation phase (seconds).
 */
export function getAttackAnchorPosition(
  zone: ZoneSide,
  role: PlayerRole,
  slotIndex: number,
  attackStyle: AttackStyle,
  phaseSeconds: number,
  hasBall: boolean,
): Vec2 {
  const korf = KORF_POSITIONS[zone];
  // Direction pointing from korf toward the center line.
  const dirToCenter = zone === 'left' ? 1 : -1;

  if (attackStyle === 'static') {
    // Classic 3-1 / 4-0 anchor: rebounder sits tight under the korf, others orbit.
    if (role === 'rebounder') {
      const sway = Math.sin(phaseSeconds * 0.65) * 0.85;
      return clampToZone(
        {
          x: korf.x - dirToCenter * 1.15,
          y: korf.y + sway,
        },
        zone,
      );
    }
    if (role === 'playmaker') {
      const angle = (hasBall ? 0.15 : 0.65) * Math.sin(phaseSeconds * 0.55) + 0.55;
      return clampToZone(
        {
          x: korf.x + dirToCenter * Math.cos(angle) * 4.4,
          y: korf.y + Math.sin(angle) * 5.0 * (slotIndex % 2 === 0 ? 1 : -1),
        },
        zone,
      );
    }
    // Shooters / allrounders work the perimeter & flash into the pocket.
    const side = slotIndex % 2 === 0 ? -1 : 1;
    const wave = Math.sin(phaseSeconds * 0.72 + slotIndex * 1.9);
    const radius = hasBall ? 5.6 : 6.4 + wave * 1.5;
    return clampToZone(
      {
        x: korf.x + dirToCenter * (radius * 0.86),
        y: korf.y + side * (3.2 + Math.cos(phaseSeconds * 0.6 + slotIndex) * 2.4),
      },
      zone,
    );
  }

  if (attackStyle === 'dynamic') {
    // Fluid 4-player rotation around the korf (hard to front-defend).
    const orbitSpeed = 0.52;
    const baseAngle = phaseSeconds * orbitSpeed + (slotIndex * Math.PI) / 2;
    const depth = role === 'rebounder' ? 2.4 + Math.abs(Math.sin(baseAngle)) * 2.4 : 4.2 + Math.sin(baseAngle * 1.5) * 2.4;
    return clampToZone(
      {
        x: korf.x + dirToCenter * Math.cos(baseAngle) * depth,
        y: korf.y + Math.sin(baseAngle) * Math.min(7.8, depth * 1.18),
      },
      zone,
    );
  }

  // 'one_sided': overload one wing while keeping weak-side rebound/backdoor lane clear.
  const overloadSign = Math.floor(phaseSeconds / 24) % 2 === 0 ? 1 : -1;
  if (role === 'rebounder') {
    return clampToZone(
      {
        x: korf.x - dirToCenter * 0.6,
        y: korf.y - overloadSign * 1.8 + Math.sin(phaseSeconds * 0.5) * 0.6,
      },
      zone,
    );
  }
  if (role === 'shooter') {
    const cut = Math.sin(phaseSeconds * 0.85 + slotIndex) * 1.6;
    return clampToZone(
      {
        x: korf.x + dirToCenter * (5.2 + cut * 0.7),
        y: korf.y + overloadSign * (3.8 + cut * 0.5),
      },
      zone,
    );
  }
  // Support / feeder screens on overloaded side or stretches opposite wing.
  const stretchSign = role === 'playmaker' ? overloadSign : -overloadSign;
  return clampToZone(
    {
      x: korf.x + dirToCenter * (role === 'playmaker' ? 3.5 : 6.1),
      y: korf.y + stretchSign * (role === 'playmaker' ? 4.4 : 2.9) + Math.cos(phaseSeconds * 0.6 + slotIndex) * 1.1,
    },
    zone,
  );
}

/**
 * Computes desired defensive coordinate relative to the assigned attacker, ball, and korf.
 */
export function getDefenseAnchorPosition(
  zone: ZoneSide,
  attackerPos: Vec2,
  ballPos: Vec2,
  defenseStyle: DefenseStyle,
): Vec2 {
  const korf = KORF_POSITIONS[zone];
  const akX = korf.x - attackerPos.x;
  const akY = korf.y - attackerPos.y;
  const akDist = Math.hypot(akX, akY) || 1;
  const akUx = akX / akDist;
  const akUy = akY / akDist;

  if (defenseStyle === 'front') {
    // Voorverdedigen: step toward the ball lane to deny entry passes.
    const abX = ballPos.x - attackerPos.x;
    const abY = ballPos.y - attackerPos.y;
    const abDist = Math.hypot(abX, abY) || 1;
    const abUx = abX / abDist;
    const abUy = abY / abDist;
    return clampToZone(
      {
        x: attackerPos.x + abUx * 0.9 + akUx * 0.25,
        y: attackerPos.y + abUy * 0.9 + akUy * 0.25,
      },
      zone,
    );
  }

  if (defenseStyle === 'zone_switch') {
    // Slightly tighter help shell protecting the korf & rebound lane.
    const gap = Math.min(2.1, Math.max(0.95, akDist * 0.34));
    return clampToZone(
      {
        x: attackerPos.x + akUx * gap,
        y: attackerPos.y + akUy * gap,
      },
      zone,
    );
  }

  // Standard back-defense: stay tight between attacker and korf.
  const gap = Math.min(1.35, Math.max(0.8, akDist * 0.28));
  return clampToZone(
    {
      x: attackerPos.x + akUx * gap,
      y: attackerPos.y + akUy * gap,
    },
    zone,
  );
}

/**
 * Resolves a defender -> attacker same-gender matchup map inside a pair of vaks.
 * Honors explicit choices first (when valid and same-gender), then greedily pairs
 * remaining players by closest rating.
 */
export function resolveSameGenderMatchups(
  defenders: readonly Player[],
  attackers: readonly Player[],
  explicit: Record<string, string>,
): Record<string, string> {
  const result: Record<string, string> = {};
  const attById = new Map<string, Player>();
  for (const a of attackers) attById.set(a.id, a);
  const usedAttackers = new Set<string>();

  for (const d of defenders) {
    const requested = explicit[d.id];
    if (!requested) continue;
    const att = attById.get(requested);
    if (att && att.gender === d.gender && !usedAttackers.has(att.id)) {
      result[d.id] = att.id;
      usedAttackers.add(att.id);
    }
  }

  for (const gender of ['F', 'M'] as Gender[]) {
    const remDefs = defenders
      .filter((d) => d.gender === gender && !result[d.id])
      .sort((a, b) => b.attributes.marking - a.attributes.marking);
    const remAtts = attackers
      .filter((a) => a.gender === gender && !usedAttackers.has(a.id))
      .sort((a, b) => b.attributes.shooting - a.attributes.shooting);

    for (let i = 0; i < remDefs.length && i < remAtts.length; i++) {
      const d = remDefs[i]!;
      const a = remAtts[i]!;
      result[d.id] = a.id;
      usedAttackers.add(a.id);
    }
  }

  return result;
}

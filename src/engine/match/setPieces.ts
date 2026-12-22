import { BALANCE, COURT, KORF_POSITIONS } from '../constants';
import { clamp, SeededRng } from '../rng';
import { setPieceBonus } from '../traits';
import type {
  DefenseStyle,
  FreePassPlay,
  Player,
  PlayerRole,
  Vec2,
  ZoneSide,
} from '../types';
import { clampToZone } from './tactics';

export interface PenaltyOutcome {
  scored: boolean;
  shooterId: string;
  probability: number;
  location: Vec2;
}

export interface FreePassOutcome {
  play: FreePassPlay;
  takerId: string;
  shooterId: string;
  assistId?: string;
  location: Vec2;
  /** 'goal' | 'missed_shot' | 'turnover' | 'foul_drawn' */
  result: 'goal' | 'missed_shot' | 'turnover' | 'foul_drawn';
  shotProbability: number;
  wasFreeShot: boolean;
  defenderId?: string;
}

/** Position of the standard 2.5m penalty / free-pass spot facing the korf. */
export function getSetPieceSpot(zone: ZoneSide): Vec2 {
  const korf = KORF_POSITIONS[zone];
  const dirToCenter = zone === 'left' ? 1 : -1;
  return clampToZone(
    {
      x: korf.x + dirToCenter * COURT.PENALTY_DISTANCE,
      y: korf.y,
    },
    zone,
  );
}

/**
 * Resolves a 2.5m indoor korfball penalty shot.
 */
export function resolvePenalty(
  rng: SeededRng,
  shooter: Player,
  shooterStamina: number,
  homeEdge: number,
  isClutch: boolean,
): PenaltyOutcome {
  const fatigue = BALANCE.MIN_STAMINA_EFFECT + (1 - BALANCE.MIN_STAMINA_EFFECT) * (shooterStamina / 100);
  const composure = shooter.attributes.composure;
  const shooting = shooter.attributes.shooting;
  const formDelta = (shooter.form - 50) * 0.0022;
  const clutchPenalty = isClutch ? -0.045 : 0;

  const specialist = setPieceBonus(shooter);
  const raw =
    BALANCE.PENALTY_BASE_RATE +
    ((shooting * 0.55 + composure * 0.45 - 55) * 0.0042) +
    formDelta +
    clutchPenalty +
    specialist;

  const probability = clamp(raw * fatigue * homeEdge, 0.48, 0.94);
  const scored = rng.chance(probability);

  return {
    scored,
    shooterId: shooter.id,
    probability,
    location: { x: 0, y: 0 }, // caller fills with actual korf spot
  };
}

/**
 * Resolves one of the four named indoor korfball free-pass plays.
 * Each play interacts authentically with the opposing defense style and matchups.
 */
export function resolveFreePassPlay(
  rng: SeededRng,
  play: FreePassPlay,
  zone: ZoneSide,
  attackers: Array<{ player: Player; role: PlayerRole; stamina: number }>,
  defendersByAttackerId: Record<string, { player: Player; stamina: number }>,
  defenseStyle: DefenseStyle,
  homeEdge: number,
): FreePassOutcome {
  const spot = getSetPieceSpot(zone);
  const korf = KORF_POSITIONS[zone];
  const dirToCenter = zone === 'left' ? 1 : -1;

  // Pick taker (playmaker or highest passing/composure attacker).
  const sortedForTaker = [...attackers].sort(
    (a, b) =>
      b.player.attributes.passing * 0.6 +
      b.player.attributes.composure * 0.4 -
      (a.player.attributes.passing * 0.6 + a.player.attributes.composure * 0.4),
  );
  const taker = sortedForTaker[0]!;

  // Pick primary shooter option (non-taker if possible).
  const others = attackers.filter((a) => a.player.id !== taker.player.id);
  const sortedShooters = [...others].sort(
    (a, b) =>
      b.player.attributes.shooting * 0.65 +
      b.player.attributes.cutting * 0.35 -
      (a.player.attributes.shooting * 0.65 + a.player.attributes.cutting * 0.35),
  );
  const primaryShooter = sortedShooters[0] ?? taker;

  const defForTaker = defendersByAttackerId[taker.player.id];
  const defForShooter = defendersByAttackerId[primaryShooter.player.id];

  let shooter = taker;
  let assistId: string | undefined;
  let def = defForTaker;
  let shotLoc: Vec2 = { x: spot.x + dirToCenter * 0.4, y: spot.y };
  let baseShot = 0.34;
  let turnoverProb = 0.08;
  let foulProb = 0.07;
  let wasFreeShot = true;

  if (play === 'fake_and_shoot') {
    shooter = taker;
    def = defForTaker;
    shotLoc = clampToZone({ x: korf.x + dirToCenter * 3.1, y: korf.y + rng.range(-1.2, 1.2) }, zone);
    const composureEdge = (taker.player.attributes.composure - (def?.player.attributes.marking ?? 50)) * 0.004;
    baseShot = 0.29 + composureEdge;
    if (defenseStyle === 'standard') baseShot -= 0.04;
    if (defenseStyle === 'front') baseShot += 0.05;
    turnoverProb = 0.06;
    foulProb = 0.08;
    wasFreeShot = rng.chance(0.72 + (defenseStyle === 'front' ? 0.14 : 0));
  } else if (play === 'backdoor_split') {
    shooter = primaryShooter;
    assistId = taker.player.id;
    def = defForShooter;
    shotLoc = clampToZone({ x: korf.x + dirToCenter * 1.9, y: korf.y + rng.range(-1.6, 1.6) }, zone);
    const cutEdge = (shooter.player.attributes.cutting + taker.player.attributes.passing) * 0.5 -
      (def?.player.attributes.marking ?? 50);
    baseShot = 0.36 + cutEdge * 0.0036;
    // Crushes aggressive front defense!
    if (defenseStyle === 'front') baseShot += 0.1;
    if (defenseStyle === 'zone_switch') baseShot -= 0.07;
    turnoverProb = defenseStyle === 'zone_switch' ? 0.18 : 0.11;
    foulProb = defenseStyle === 'front' ? 0.16 : 0.08;
    wasFreeShot = rng.chance(defenseStyle === 'front' ? 0.85 : 0.6);
  } else if (play === 'screen_pop') {
    shooter = primaryShooter;
    assistId = taker.player.id;
    def = defForShooter;
    shotLoc = clampToZone({ x: korf.x + dirToCenter * 6.0, y: korf.y + rng.range(-3.2, 3.2) }, zone);
    const popEdge =
      shooter.player.attributes.shooting * 0.6 +
      shooter.player.attributes.teamwork * 0.4 -
      (def?.player.attributes.marking ?? 50);
    baseShot = 0.26 + popEdge * 0.0036;
    // Punishes sagging zone-switch defense!
    if (defenseStyle === 'zone_switch') baseShot += 0.08;
    turnoverProb = 0.07;
    foulProb = 0.05;
    wasFreeShot = rng.chance(0.76);
  } else {
    // 'corner_overload': target whichever non-taker attacker faces the weakest defender.
    let bestMismatch = -Infinity;
    let chosen = primaryShooter;
    for (const candidate of others) {
      const candDef = defendersByAttackerId[candidate.player.id];
      const gap = candidate.player.attributes.shooting - (candDef?.player.attributes.marking ?? 50);
      if (gap > bestMismatch) {
        bestMismatch = gap;
        chosen = candidate;
      }
    }
    shooter = chosen;
    assistId = taker.player.id;
    def = defendersByAttackerId[chosen.player.id];
    const wing = rng.chance(0.5) ? 1 : -1;
    shotLoc = clampToZone({ x: korf.x + dirToCenter * 4.7, y: korf.y + wing * rng.range(3.2, 5.0) }, zone);
    baseShot = 0.28 + bestMismatch * 0.0042;
    turnoverProb = defenseStyle === 'front' ? 0.16 : 0.09;
    foulProb = 0.09;
    wasFreeShot = rng.chance(0.68);
  }

  // Check for interception / mishandle first.
  const stealBoost = def ? (def.player.attributes.stealing - 50) * 0.0018 : 0;
  if (rng.chance(clamp(turnoverProb + stealBoost, 0.03, 0.32))) {
    return {
      play,
      takerId: taker.player.id,
      shooterId: shooter.player.id,
      assistId,
      location: shotLoc,
      result: 'turnover',
      shotProbability: 0,
      wasFreeShot: false,
      defenderId: def?.player.id,
    };
  }

  // Contact foul drawn during the set piece (could escalate to penalty in simulator).
  if (rng.chance(clamp(foulProb, 0.03, 0.24))) {
    return {
      play,
      takerId: taker.player.id,
      shooterId: shooter.player.id,
      assistId,
      location: shotLoc,
      result: 'foul_drawn',
      shotProbability: 0,
      wasFreeShot: false,
      defenderId: def?.player.id,
    };
  }

  baseShot += setPieceBonus(taker.player) + setPieceBonus(shooter.player);
  const staminaFactor =
    BALANCE.MIN_STAMINA_EFFECT + (1 - BALANCE.MIN_STAMINA_EFFECT) * (shooter.stamina / 100);
  const contestedMod = wasFreeShot ? 1.0 : 0.62;
  const finalProb = clamp(baseShot * staminaFactor * homeEdge * contestedMod, 0.14, 0.72);
  const scored = rng.chance(finalProb);

  return {
    play,
    takerId: taker.player.id,
    shooterId: shooter.player.id,
    assistId,
    location: shotLoc,
    result: scored ? 'goal' : 'missed_shot',
    shotProbability: finalProb,
    wasFreeShot,
    defenderId: def?.player.id,
  };
}

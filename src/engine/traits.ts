import { SeededRng } from './rng';
import { TUNING } from './tuning';
import type { Club, Player, PlayerTrait } from './types';

export type { PlayerTrait };

export const PLAYER_TRAITS: readonly PlayerTrait[] = [
  'leader',
  'hothead',
  'set_piece_specialist',
  'injury_prone',
  'mentor',
];

export const PLAYER_TRAIT_INFO: Record<PlayerTrait, { label: string; description: string }> = {
  leader: {
    label: 'Leader',
    description: 'Lifts team morale each round and asks for a slightly lower renewal wage.',
  },
  hothead: {
    label: 'Hothead',
    description: 'Committed in defense but gives away more fouls.',
  },
  set_piece_specialist: {
    label: 'Set-piece specialist',
    description: 'Better on penalties and free-pass plays.',
  },
  injury_prone: {
    label: 'Injury-prone',
    description: 'Higher risk of picking up an injury in a match.',
  },
  mentor: {
    label: 'Mentor',
    description: 'Helps young players grow faster in weekly training and between seasons.',
  },
};

function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function weightedTrait(rng: SeededRng, exclude?: PlayerTrait): PlayerTrait {
  const traits = PLAYER_TRAITS.filter((t) => t !== exclude);
  const weights = traits.map((t) => TUNING.traits.weights[t] ?? 1);
  return rng.weightedPick(traits, weights);
}

/**
 * Gives a player one trait, and sometimes a second. Uses a seed derived from
 * the player id so trait rolls never change the attribute rolls of a player.
 */
export function generatePlayerTraits(playerId: string): PlayerTrait[] {
  const rng = new SeededRng((hashString(playerId) ^ 0x7a1b5c3) >>> 0);
  const first = weightedTrait(rng);
  const traits: PlayerTrait[] = [first];
  if (rng.chance(TUNING.traits.secondTraitChance)) {
    traits.push(weightedTrait(rng, first));
  }
  return traits;
}

export function hasPlayerTrait(
  player: Pick<Player, 'traits'> | undefined,
  trait: PlayerTrait,
): boolean {
  return Boolean(player?.traits?.includes(trait));
}

/** Multiplier on injury risk from the injury-prone trait. */
export function injuryRiskMultiplier(player: Pick<Player, 'traits'>): number {
  return hasPlayerTrait(player, 'injury_prone') ? 1 + TUNING.traits.injuryProneRisk : 1;
}

/** Multiplier on foul risk when the defender is a hothead. */
export function hotheadFoulMultiplier(player: Pick<Player, 'traits'> | undefined): number {
  return hasPlayerTrait(player, 'hothead') ? 1 + TUNING.traits.hotheadFoulRisk : 1;
}

/** Extra penalty/free-pass probability for a set-piece specialist. */
export function setPieceBonus(player: Pick<Player, 'traits'> | undefined): number {
  return hasPlayerTrait(player, 'set_piece_specialist') ? TUNING.traits.setPieceBonus : 0;
}

/** Extra weekly morale for a club that has a healthy leader in its roster. */
export function leaderMoraleBonus(club: Pick<Club, 'roster'>): number {
  return club.roster.some((p) => hasPlayerTrait(p, 'leader') && p.injuryMatches === 0)
    ? TUNING.traits.leaderMoraleBonus
    : 0;
}

/** Leader trait gives a small discount on renewal wage demands. */
export function leaderWageMultiplier(player: Pick<Player, 'traits'>): number {
  return hasPlayerTrait(player, 'leader') ? TUNING.traits.leaderWageMultiplier : 1;
}

/** Multiplier on training and development for a young player with a mentor in the club. */
export function mentorDevelopmentMultiplier(
  club: Pick<Club, 'roster'>,
  player: Pick<Player, 'id' | 'age' | 'traits'>,
): number {
  if (player.age > TUNING.growth.youthFocusMaxAge) return 1;
  if (hasPlayerTrait(player, 'mentor')) return 1;
  const hasMentor = club.roster.some(
    (p) => p.id !== player.id && hasPlayerTrait(p, 'mentor') && p.injuryMatches === 0,
  );
  return hasMentor ? 1 + TUNING.traits.mentorGrowthBonus : 1;
}

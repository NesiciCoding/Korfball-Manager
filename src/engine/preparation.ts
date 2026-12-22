import { TUNING } from './tuning';
import type { Club, MatchPreparation, Player } from './types';
import { getOverallRating } from './match/tactics';

export const PREPARATION_OPTIONS: ReadonlyArray<{ id: MatchPreparation; label: string; effect: string }> = [
  { id: 'normal', label: 'Normal week', effect: 'No extra effect.' },
  {
    id: 'scouting',
    label: 'Scout the opponent',
    effect: `Shows their weak spots. Costs €${TUNING.preparation.scoutingCost}k per match without a scout on staff.`,
  },
  { id: 'set_pieces', label: 'Practise set pieces', effect: 'Better free passes and penalties, a little less recovery.' },
  { id: 'rest', label: 'Rest days', effect: 'More recovery and fewer injuries, no training this week.' },
];

export function preparationOf(club: Pick<Club, 'preparation'>): MatchPreparation {
  return club.preparation ?? 'normal';
}

export function setPieceEdge(club: Pick<Club, 'preparation'>): number {
  return preparationOf(club) === 'set_pieces' ? 1 + TUNING.preparation.setPieceEdge : 1;
}

export function preparationRecovery(club: Pick<Club, 'preparation'>): number {
  const c = TUNING.preparation;
  const prep = preparationOf(club);
  return prep === 'rest' ? c.restRecovery : prep === 'set_pieces' ? -c.setPieceRecoveryCost : 0;
}

export function preparationInjuryMultiplier(club: Pick<Club, 'preparation'>): number {
  return preparationOf(club) === 'rest' ? TUNING.preparation.restInjuryMultiplier : 1;
}

/** Scouting cost for one round: free with a scout on staff. */
export function scoutingCost(club: Pick<Club, 'preparation' | 'staff'>): number {
  const hasScout = club.staff?.some((s) => s.role === 'scout');
  return preparationOf(club) === 'scouting' && !hasScout ? TUNING.preparation.scoutingCost : 0;
}

/** Weak spots of an opponent, or nothing when nobody has scouted them. */
export function scoutedWeakSpots(club: Pick<Club, 'preparation' | 'staff'>, opponent: Club): string[] {
  const scouted = preparationOf(club) === 'scouting' || club.staff?.some((s) => s.role === 'scout');
  if (!scouted) return [];
  const fit = opponent.roster.filter((p) => p.injuryMatches === 0);
  const best = [...fit].sort((a, b) => getOverallRating(b) - getOverallRating(a)).slice(0, 10);
  const name = (p: Player) => `${p.firstName} ${p.lastName}`;
  return (['F', 'M'] as const).flatMap((gender) => {
    const group = best.filter((p) => p.gender === gender);
    const marker = [...group].sort((a, b) => a.attributes.marking - b.attributes.marking)[0];
    if (!marker) return [];
    const who = gender === 'F' ? 'women' : 'men';
    return [`Weakest marker among their ${who}: ${name(marker)} (${marker.attributes.marking}). Attack that duel.`];
  });
}

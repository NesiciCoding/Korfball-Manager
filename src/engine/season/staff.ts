import { clamp, SeededRng } from '../rng';
import { TUNING } from '../tuning';
import type { Club, StaffCandidate, StaffMember, StaffRoleId } from '../types';

export type { StaffRoleId } from '../types';

export interface StaffRoleInfo {
  id: StaffRoleId;
  label: string;
  description: string;
}

export const STAFF_ROLES: readonly StaffRoleInfo[] = [
  {
    id: 'assistant',
    label: 'Assistant Coach',
    description: 'Small bonus to weekly player training.',
  },
  {
    id: 'physio',
    label: 'Physio',
    description: 'Faster fitness recovery and fewer match injuries.',
  },
  {
    id: 'scout',
    label: 'Scout',
    description: 'Better player search: more accurate youth scouting reports and an extra candidate at high rating.',
  },
  {
    id: 'youth_trainer',
    label: 'Youth Trainer',
    description: 'Better youth intake quality each season.',
  },
];

const FIRST_NAMES = [
  'Sanne', 'Lotte', 'Emma', 'Noor', 'Daan', 'Sem', 'Lars', 'Bram', 'Julia', 'Mila',
  'Tom', 'Eva', 'Finn', 'Isa', 'Lucas', 'Nina', 'Jesse', 'Roos', 'Thijs', 'Fleur',
];
const LAST_NAMES = [
  'De Vries', 'Jansen', 'Bakker', 'Visser', 'Smit', 'Meijer', 'De Boer', 'Mulder',
  'Bos', 'Vos', 'Peters', 'Hendriks', 'Van Dijk', 'Dekker', 'Brouwer', 'De Wit',
];

function roundStaffMoney(value: number): number {
  return Math.round(value * 10) / 10;
}

export function staffMembers(club: Pick<Club, 'staff'>): StaffMember[] {
  return club.staff ?? [];
}

export function staffMember(
  club: Pick<Club, 'staff'>,
  role: StaffRoleId,
): StaffMember | undefined {
  return staffMembers(club).find((s) => s.role === role);
}

/** Rating (1-5) of the club's staff member for a role, or 0 when the role is empty. */
export function staffRating(club: Pick<Club, 'staff'>, role: StaffRoleId): number {
  const member = staffMember(club, role);
  return member ? clamp(Math.round(member.rating), 1, 5) : 0;
}

/** Total weekly staff wages (thousands of euros per round). */
export function staffWageBill(club: Pick<Club, 'staff'>): number {
  return roundStaffMoney(staffMembers(club).reduce((sum, s) => sum + s.weeklyWage, 0));
}

/** Weekly wage for a staff rating (1-5). */
export function staffWageForRating(rating: number): number {
  const safe = clamp(Math.round(rating), 1, 5);
  return TUNING.staff.wageByRating[safe] ?? 1;
}

/** Small training multiplier from the assistant coach. */
export function assistantTrainingMultiplier(club: Pick<Club, 'staff'>): number {
  return 1 + staffRating(club, 'assistant') * TUNING.staff.assistantTrainingPerRating;
}

/** Extra fitness recovery per round from the physio. */
export function physioRecoveryBonus(club: Pick<Club, 'staff'>): number {
  return staffRating(club, 'physio') * TUNING.staff.physioRecoveryPerRating;
}

/** Multiplier on injury risk from the physio (lower is safer). */
export function physioInjuryMultiplier(club: Pick<Club, 'staff'>): number {
  const rating = staffRating(club, 'physio');
  return clamp(1 - rating * TUNING.staff.physioInjuryReductionPerRating, 0.5, 1);
}

/** Extra accuracy points a scout adds to youth scouting reports. */
export function scoutAccuracyBonus(club: Pick<Club, 'staff'>): number {
  return Math.floor(staffRating(club, 'scout') * TUNING.staff.scoutAccuracyPerRating);
}

/** Extra youth intake quality tiers from the youth trainer. */
export function youthTrainerQualityBoost(club: Pick<Club, 'staff'>): number {
  const rating = staffRating(club, 'youth_trainer');
  if (rating <= 2) return 0;
  return rating >= 5 ? 2 : 1;
}

/**
 * Deterministic list of two staff candidates per role for the season.
 * The same seed and season always gives the same candidates and wages.
 */
export function generateStaffCandidates(worldSeed: number, season: number): StaffCandidate[] {
  const rng = new SeededRng((worldSeed ^ (season * 40503) ^ 0x57aff) >>> 0);
  const candidates: StaffCandidate[] = [];
  for (const role of STAFF_ROLES) {
    for (let i = 0; i < 2; i++) {
      const first = rng.pick(FIRST_NAMES);
      const last = rng.pick(LAST_NAMES);
      const rating = rng.weightedPick([1, 2, 3, 4, 5], [15, 25, 30, 20, 10]);
      candidates.push({
        id: `staff-${role.id}-${season}-${i + 1}`,
        role: role.id,
        name: `${first} ${last}`,
        rating,
        weeklyWage: staffWageForRating(rating),
      });
    }
  }
  return candidates;
}

/** Deterministic candidate id helper for tests and UI keys. */
export function staffCandidateKey(role: StaffRoleId, season: number, index: number): string {
  return `staff-${role}-${season}-${index + 1}`;
}

import type { ClubIdentity } from '../../types';

/** Name cultures supported by the name generator. */
export type NameCultureId = 'dutch' | 'flemish' | 'english' | 'german';

/** A pool of first names and surnames for one culture. */
export interface NameCulture {
  id: NameCultureId;
  label: string;
  maleFirstNames: readonly string[];
  femaleFirstNames: readonly string[];
  lastNames: readonly string[];
}

export interface ClubTemplate {
  name: string;
  identity: ClubIdentity;
  tier: number;
  /** Home name culture for the club's generated players. */
  culture: NameCultureId;
}

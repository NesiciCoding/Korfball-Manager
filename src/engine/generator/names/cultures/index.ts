import type { NameCulture, NameCultureId } from '../types';
import { DUTCH_CULTURE } from './dutch';
import { ENGLISH_CULTURE } from './english';
import { FLEMISH_CULTURE } from './flemish';
import { GERMAN_CULTURE } from './german';

export { DUTCH_CULTURE, ENGLISH_CULTURE, FLEMISH_CULTURE, GERMAN_CULTURE };

export const NAME_CULTURES: Record<NameCultureId, NameCulture> = {
  dutch: DUTCH_CULTURE,
  flemish: FLEMISH_CULTURE,
  english: ENGLISH_CULTURE,
  german: GERMAN_CULTURE,
};

export const ALL_NAME_CULTURES: readonly NameCulture[] = [
  DUTCH_CULTURE,
  FLEMISH_CULTURE,
  ENGLISH_CULTURE,
  GERMAN_CULTURE,
];

/** Share of players at a club who use the club's home culture (in percent). */
const HOME_CULTURE_SHARE = 72;

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Picks the name culture for a player. Most players use the home culture of
 * their club, and the rest come from the other cultures. The pick is based on
 * a stable key so it does not change the seeded RNG sequence.
 */
export function pickNameCulture(
  homeCulture: NameCultureId | undefined,
  key: string,
): NameCulture {
  const hash = hashString(key);
  if (homeCulture) {
    if (hash % 100 < HOME_CULTURE_SHARE) {
      return NAME_CULTURES[homeCulture];
    }
    const others = ALL_NAME_CULTURES.filter((culture) => culture.id !== homeCulture);
    return others[(hash >>> 8) % others.length]!;
  }
  return ALL_NAME_CULTURES[hash % ALL_NAME_CULTURES.length]!;
}

function unique(values: readonly string[]): readonly string[] {
  return Array.from(new Set(values));
}

/** Combined first-name and surname pools across all cultures. */
export const MALE_FIRST_NAMES: readonly string[] = unique(
  ALL_NAME_CULTURES.flatMap((culture) => culture.maleFirstNames),
);

export const FEMALE_FIRST_NAMES: readonly string[] = unique(
  ALL_NAME_CULTURES.flatMap((culture) => culture.femaleFirstNames),
);

export const LAST_NAMES: readonly string[] = unique(
  ALL_NAME_CULTURES.flatMap((culture) => culture.lastNames),
);

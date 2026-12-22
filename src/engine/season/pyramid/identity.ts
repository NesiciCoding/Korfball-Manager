/** Fictional names for the clubs below the 20 clubs of the template list. */
import { CLUB_TEMPLATES } from '../../generator/names';
import type { ClubTemplate } from '../../generator/names/types';

const PREFIXES = ['KV', 'CKV', 'SKV', 'DKV', 'OKV', 'KC', 'SV', 'AKC'];
const FIRST = [
  'Noorder', 'Zuider', 'Ooster', 'Wester', 'Water', 'Duin', 'Heide', 'Polder',
  'Veen', 'Linde', 'Beuken', 'Eiken', 'Wilgen', 'Molen', 'Dijk', 'Kreek',
];
const LAST = [
  'wiek', 'veld', 'hof', 'loo', 'dam', 'horst', 'donk', 'broek',
  'stede', 'gaard', 'meer', 'kamp', 'brug', 'zicht', 'rode', 'daal',
];
const COLOURS = [
  ['#0ea5e9', '#f8fafc'], ['#e11d48', '#fef2f2'], ['#16a34a', '#f0fdf4'], ['#d97706', '#1f2937'],
  ['#7c3aed', '#f5f3ff'], ['#2563eb', '#facc15'], ['#0f172a', '#38bdf8'], ['#be123c', '#ffffff'],
  ['#0891b2', '#0f172a'], ['#15803d', '#ffffff'], ['#eab308', '#166534'], ['#1e3a8a', '#f8fafc'],
];

/** Number of clubs that come from the template list (Korfbal League and League 2). */
export const TEMPLATE_CLUBS = 20;

/** Club at a zero-based index. The same index always gives the same club. */
export function clubTemplate(index: number): ClubTemplate {
  if (index < TEMPLATE_CLUBS) return CLUB_TEMPLATES[index]!;
  const n = index - TEMPLATE_CLUBS;
  // 37 and 256 have no common factor, so every stem is used once.
  const stem = (n * 37) % 256;
  const place = `${FIRST[Math.floor(stem / 16)]}${LAST[stem % 16]}`;
  const [primaryColor, secondaryColor] = COLOURS[n % COLOURS.length]!;
  return {
    name: `${PREFIXES[n % PREFIXES.length]} ${place}`,
    tier: 3,
    culture: 'dutch',
    identity: {
      city: place,
      arena: `Sporthal ${place}`,
      code: `${place.slice(0, 2)}${LAST[stem % 16]![0]}`.toUpperCase(),
      primaryColor: primaryColor!,
      secondaryColor: secondaryColor!,
      founded: 1920 + ((n * 7) % 80),
    },
  };
}

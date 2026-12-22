/**
 * The KNKV indoor (zaal) pyramid for mixed korfball, season 2026-2027.
 * Source: "Promotie- en degradatieregeling zaalkorfbalcompetitie 2026-2027",
 * linked from https://www.knkv.nl/kennisbank/pd-regelingen/. Team counts match the
 * published 2026-2027 draw.
 */

export type Ladder = 'standard' | 'reserve' | 'u19' | 'u17' | 'u15';

export type ClassId =
  | 'kl' | 'kl2' | 'hk' | 'ok' | '1e' | '2e' | '3e'
  | 'r-kl' | 'r-kl2' | 'r-hk' | 'r-ok' | 'r-1e' | 'r-2e' | 'r-3e'
  | 'u19-hk' | 'u19-ok' | 'u19-1e'
  | 'u17-hk' | 'u17-1e'
  | 'u15-hk' | 'u15-1e';

export interface ClassDef {
  id: ClassId;
  name: string;
  ladder: Ladder;
  poules: number;
  pouleSize: number;
}

const def = (id: ClassId, name: string, ladder: Ladder, poules: number, pouleSize = 8): ClassDef => ({
  id,
  name,
  ladder,
  poules,
  pouleSize,
});

/** Every class, top class first within each ladder. */
export const PYRAMID: readonly ClassDef[] = [
  def('kl', 'Korfbal League', 'standard', 1, 10),
  def('kl2', 'Korfbal League 2', 'standard', 1, 10),
  def('hk', 'Hoofdklasse', 'standard', 2),
  def('ok', 'Overgangsklasse', 'standard', 4),
  def('1e', '1e klasse', 'standard', 8),
  def('2e', '2e klasse', 'standard', 8),
  // Free entry in the real competition: 80 teams is the size of the 2026-2027 draw.
  def('3e', '3e klasse', 'standard', 10),
  def('r-kl', 'Reserve Korfbal League', 'reserve', 1, 10),
  def('r-kl2', 'Reserve Korfbal League 2', 'reserve', 1, 10),
  def('r-hk', 'Reserve Hoofdklasse', 'reserve', 2),
  def('r-ok', 'Reserve Overgangsklasse', 'reserve', 4),
  def('r-1e', 'Reserve 1e klasse', 'reserve', 8),
  def('r-2e', 'Reserve 2e klasse', 'reserve', 16),
  def('r-3e', 'Reserve 3e klasse', 'reserve', 20),
  def('u19-hk', 'U19 Hoofdklasse', 'u19', 2),
  def('u19-ok', 'U19 Overgangsklasse', 'u19', 4),
  def('u19-1e', 'U19 1e klasse', 'u19', 8),
  def('u17-hk', 'U17 Hoofdklasse', 'u17', 4),
  def('u17-1e', 'U17 1e klasse', 'u17', 8),
  def('u15-hk', 'U15 Hoofdklasse', 'u15', 4),
  def('u15-1e', 'U15 1e klasse', 'u15', 8),
];

export function classDef(id: ClassId): ClassDef {
  const found = PYRAMID.find((c) => c.id === id);
  if (!found) throw new Error(`Unknown class ${id}`);
  return found;
}

export function classSize(id: ClassId): number {
  const c = classDef(id);
  return c.poules * c.pouleSize;
}

export function ladderClasses(ladder: Ladder): ClassDef[] {
  return PYRAMID.filter((c) => c.ladder === ladder);
}

import { contractEndOf, type Player, type VakId } from '../../engine';
import type { PlayerSeasonTotals } from '../../state/persistence';

export interface SquadRow {
  player: Player;
  ovr: number;
  season?: PlayerSeasonTotals;
  vak: VakId | null;
}

export type ColumnPreset = 'overview' | 'attack' | 'defense' | 'physical';

export interface Column {
  key: string;
  label: string;
  title: string;
  value: (row: SquadRow, season: number) => number | string;
  format?: (row: SquadRow, season: number) => string;
}

const attribute = (key: keyof Player['attributes'], label: string, title: string): Column => ({
  key,
  label,
  title,
  value: (r) => r.player.attributes[key],
});

const fitness: Column = { key: 'fitness', label: 'FIT', title: 'Fitness', value: (r) => r.player.fitness, format: (r) => `${r.player.fitness}%` };
const form: Column = { key: 'form', label: 'Form', title: 'Form', value: (r) => r.player.form };
const morale: Column = { key: 'morale', label: 'Morale', title: 'Morale', value: (r) => r.player.morale };

/** Columns shown in every preset, after the name. */
export const BASE_COLUMNS: Column[] = [
  { key: 'gender', label: 'G', title: 'Gender', value: (r) => r.player.gender },
  { key: 'role', label: 'Role', title: 'Preferred role', value: (r) => r.player.preferredRole },
  { key: 'ovr', label: 'OVR', title: 'Overall rating', value: (r) => r.ovr },
  { key: 'age', label: 'Age', title: 'Age', value: (r) => r.player.age },
  { key: 'contract', label: 'Contract', title: 'Last season of the contract', value: (r, s) => contractEndOf(r.player, s), format: (r, s) => `S${contractEndOf(r.player, s)}` },
  { key: 'training', label: 'Training', title: 'Personal training plan', value: (r) => r.player.trainingFocus ?? '' },
];

/** The line-up column doubles as the swap control, so the screen draws it itself. */
export const LINEUP_COLUMN: Column = {
  key: 'vak',
  label: 'Line-up',
  title: 'Line-up',
  value: (r) => (r.vak === 'vak1' ? 1 : r.vak === 'vak2' ? 2 : 3),
};

export const PRESET_COLUMNS: Record<ColumnPreset, Column[]> = {
  overview: [
    attribute('shooting', 'SHT', 'Shooting'),
    attribute('marking', 'MRK', 'Marking'),
    attribute('rebounding', 'REB', 'Rebounding'),
    fitness,
    { key: 'goals', label: 'Gls', title: 'Goals this season', value: (r) => r.season?.goals ?? 0 },
  ],
  attack: [
    attribute('shooting', 'Shoot', 'Shooting'),
    attribute('composure', 'Comp', 'Composure'),
    attribute('cutting', 'Cut', 'Cutting'),
    attribute('passing', 'Pass', 'Passing'),
    { key: 'assists', label: 'Ast', title: 'Assists this season', value: (r) => r.season?.assists ?? 0 },
  ],
  defense: [
    attribute('marking', 'Mark', 'Marking'),
    attribute('stealing', 'Steal', 'Stealing'),
    attribute('rebounding', 'Reb', 'Rebounding'),
    attribute('teamwork', 'Team', 'Teamwork'),
    { key: 'steals', label: 'Stl', title: 'Steals this season', value: (r) => r.season?.steals ?? 0 },
  ],
  physical: [
    { key: 'height', label: 'Ht', title: 'Height', value: (r) => r.player.heightCm, format: (r) => `${r.player.heightCm}cm` },
    attribute('stamina', 'Stam', 'Stamina'),
    attribute('pace', 'Pace', 'Pace'),
    fitness,
    form,
    morale,
  ],
};

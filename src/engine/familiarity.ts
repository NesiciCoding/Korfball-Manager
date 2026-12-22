import { TUNING } from './tuning';
import { playKey, vakPlays } from './match/playbook';
import type { Club, TeamTactics } from './types';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The attack and defense styles a set of tactics uses, one entry per vak and phase. */
function stylesOf(tactics: TeamTactics): string[] {
  return (['vak1', 'vak2'] as const).flatMap((vak) => [
    `attack:${tactics.vakTactics[vak].attackStyle}`,
    `defense:${tactics.vakTactics[vak].defenseStyle}`,
  ]);
}

/** How well the team knows these tactics, 0-100. Unpractised clubs sit at the neutral value. */
export function tacticalFamiliarity(club: Pick<Club, 'familiarity'>, tactics: TeamTactics): number {
  const styles = stylesOf(tactics);
  const total = styles.reduce((sum, s) => sum + (club.familiarity?.[s] ?? TUNING.familiarity.neutral), 0);
  return Math.round(total / styles.length);
}

/** Small match multiplier: below 1 for unfamiliar tactics, above 1 for well-drilled ones. */
export function familiarityEdge(club: Pick<Club, 'familiarity'>, tactics: TeamTactics): number {
  const c = TUNING.familiarity;
  const offset = (tacticalFamiliarity(club, tactics) - c.neutral) / (100 - c.neutral);
  return 1 + clamp(offset, -1, 1) * c.maxEdge;
}

/** Practising tactics raises the styles used and lets the unused ones fade. */
export function practiseTactics(club: Club, tactics: TeamTactics, gain: number): void {
  const c = TUNING.familiarity;
  const plays = (['vak1', 'vak2'] as const).flatMap((vak) =>
    vakPlays(tactics, tactics.vakTactics[vak]).map((p) => playKey(p.play.id)),
  );
  const used = new Set([...stylesOf(tactics), ...plays]);
  const next: Record<string, number> = { ...(club.familiarity ?? {}) };
  for (const style of Object.keys(next)) {
    if (!used.has(style)) next[style] = Math.max(c.floor, next[style]! - c.decay);
  }
  for (const style of used) {
    const isPlay = style.startsWith('play:');
    const start = isPlay ? TUNING.playbook.startFamiliarity : c.neutral;
    // A new career's drilled starting styles do not include plays, which are always learnt from scratch.
    next[style] = Math.max(isPlay ? start : 0, Math.min(100, (next[style] ?? start) + gain));
  }
  club.familiarity = next;
}

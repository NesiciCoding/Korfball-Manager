/** Squad list helpers shared by the Squad and Tactics screens. */
import { contractEndOf, isContractExpired } from './season/career';
import { isReserveProspect } from './season/reserves';
import { validateTeamTactics } from './match/tactics';
import { TUNING } from './tuning';
import type { Player, TeamTactics, VakId } from './types';

export type SquadViewId = 'all' | 'attention' | 'starters' | 'bench' | 'prospects' | 'expiring';

export const SQUAD_VIEWS: ReadonlyArray<{ id: SquadViewId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'attention', label: 'Needs attention' },
  { id: 'starters', label: 'Starters' },
  { id: 'bench', label: 'Bench' },
  { id: 'prospects', label: 'Prospects' },
  { id: 'expiring', label: 'Expiring' },
];

export interface AttentionReason {
  id: 'injured' | 'tired' | 'morale' | 'contract';
  label: string;
  urgent: boolean;
}

/** Why a player deserves a look this week. Empty when all is fine. */
export function attentionReasons(player: Player, season: number): AttentionReason[] {
  const reasons: AttentionReason[] = [];
  if (player.injuryMatches > 0) reasons.push({ id: 'injured', label: `Injured (${player.injuryMatches})`, urgent: true });
  else if (player.fitness < TUNING.squad.tiredBelow) reasons.push({ id: 'tired', label: 'Tired', urgent: true });
  if (player.morale < TUNING.morale.lowThreshold) reasons.push({ id: 'morale', label: 'Low morale', urgent: true });
  if (isContractExpired(player, season)) reasons.push({ id: 'contract', label: 'Contract ends', urgent: false });
  return reasons;
}

export function vakOf(tactics: TeamTactics, playerId: string): VakId | null {
  if (tactics.vak1.playerIds.includes(playerId)) return 'vak1';
  if (tactics.vak2.playerIds.includes(playerId)) return 'vak2';
  return null;
}

export function inSquadView(view: SquadViewId, player: Player, season: number, tactics: TeamTactics): boolean {
  switch (view) {
    case 'all':
      return true;
    case 'attention':
      return attentionReasons(player, season).length > 0;
    case 'starters':
      return vakOf(tactics, player.id) !== null;
    case 'bench':
      return vakOf(tactics, player.id) === null;
    case 'prospects':
      return isReserveProspect(player);
    case 'expiring':
      return contractEndOf(player, season) - season <= 1;
  }
}

/**
 * Exchanges two players' places in the line-up. Roles stay with the place, so the incoming
 * player takes over the job. Returns null when the swap is not possible: different genders,
 * or neither player is on court.
 */
export function swapLineup(tactics: TeamTactics, a: Player, b: Player): TeamTactics | null {
  const vakA = vakOf(tactics, a.id);
  const vakB = vakOf(tactics, b.id);
  if (a.id === b.id || a.gender !== b.gender || (!vakA && !vakB)) return null;
  const next = structuredClone(tactics);
  const roleA = vakA ? (next[vakA].roles[a.id] ?? a.preferredRole) : undefined;
  const roleB = vakB ? (next[vakB].roles[b.id] ?? b.preferredRole) : undefined;
  const indexA = vakA ? next[vakA].playerIds.indexOf(a.id) : -1;
  const indexB = vakB ? next[vakB].playerIds.indexOf(b.id) : -1;
  if (vakA) delete next[vakA].roles[a.id];
  if (vakB) delete next[vakB].roles[b.id];
  if (vakA) {
    next[vakA].playerIds[indexA] = b.id;
    next[vakA].roles[b.id] = roleA!;
  }
  if (vakB) {
    next[vakB].playerIds[indexB] = a.id;
    next[vakB].roles[a.id] = roleB!;
  }
  return next;
}

/**
 * The problems a change would add to a line-up. Problems that were already there (such as a
 * second injured starter) do not block fixing the first one.
 */
export function newLineupErrors(roster: readonly Player[], before: TeamTactics, after: TeamTactics): string[] {
  const old = new Set(validateTeamTactics(roster, before).errors);
  return validateTeamTactics(roster, after).errors.filter((e) => !old.has(e));
}

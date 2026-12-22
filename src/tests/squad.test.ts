import { describe, expect, it } from 'vitest';
import {
  attentionReasons,
  generateLeagueWorld,
  inSquadView,
  newLineupErrors,
  swapLineup,
  validateTeamTactics,
  vakOf,
} from '../engine';

const club = () => generateLeagueWorld(7).clubs[0]!;

describe('Squad helpers', () => {
  it('lists why a player needs attention', () => {
    const player = { ...club().roster[0]!, fitness: 50, morale: 10, injuryMatches: 0, contractEnd: 1 };
    expect(attentionReasons(player, 1).map((r) => r.id)).toEqual(['tired', 'morale', 'contract']);
    expect(attentionReasons({ ...player, injuryMatches: 2 }, 1)[0]!.id).toBe('injured');
    expect(attentionReasons({ ...player, fitness: 100, morale: 80, contractEnd: 4 }, 1)).toEqual([]);
  });

  it('splits starters from the bench', () => {
    const c = club();
    const starters = c.roster.filter((p) => inSquadView('starters', p, 1, c.defaultTactics));
    const bench = c.roster.filter((p) => inSquadView('bench', p, 1, c.defaultTactics));
    expect(starters).toHaveLength(8);
    expect(starters.length + bench.length).toBe(c.roster.length);
  });

  it('swaps a bench player in, keeping the role of the place and a valid line-up', () => {
    const c = club();
    const starter = c.roster.find((p) => c.defaultTactics.vak1.playerIds.includes(p.id))!;
    const sub = c.roster.find((p) => p.gender === starter.gender && !vakOf(c.defaultTactics, p.id))!;
    const next = swapLineup(c.defaultTactics, sub, starter)!;
    expect(vakOf(next, sub.id)).toBe('vak1');
    expect(vakOf(next, starter.id)).toBeNull();
    expect(next.vak1.roles[sub.id]).toBe(c.defaultTactics.vak1.roles[starter.id] ?? starter.preferredRole);
    expect(validateTeamTactics(c.roster, next).valid).toBe(true);
  });

  it('swaps across vaks and refuses mixed genders or two bench players', () => {
    const c = club();
    const [a, b] = [c.defaultTactics.vak1, c.defaultTactics.vak2].map((v) =>
      c.roster.find((p) => v.playerIds.includes(p.id) && p.gender === 'F')!,
    );
    const next = swapLineup(c.defaultTactics, a!, b!)!;
    expect([vakOf(next, a!.id), vakOf(next, b!.id)]).toEqual(['vak2', 'vak1']);
    expect(swapLineup(c.defaultTactics, a!, c.roster.find((p) => p.gender === 'M')!)).toBeNull();
    const benched = c.roster.filter((p) => p.gender === 'F' && !vakOf(c.defaultTactics, p.id));
    expect(swapLineup(c.defaultTactics, benched[0]!, benched[1]!)).toBeNull();
  });

  it('lets one injured starter be replaced while another is still injured', () => {
    const c = club();
    const injured = c.roster.filter((p) => c.defaultTactics.vak1.playerIds.includes(p.id) && p.gender === 'F');
    for (const p of injured) p.injuryMatches = 2;
    const sub = c.roster.find((p) => p.gender === 'F' && !vakOf(c.defaultTactics, p.id))!;
    const next = swapLineup(c.defaultTactics, injured[0]!, sub)!;
    expect(newLineupErrors(c.roster, c.defaultTactics, next)).toEqual([]);
    expect(newLineupErrors(c.roster, next, c.defaultTactics)).not.toEqual([]);
  });
});

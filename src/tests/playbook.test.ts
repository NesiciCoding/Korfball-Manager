import { describe, expect, it } from 'vitest';
import {
  CLUB_TEMPLATES,
  createClubRoster,
  SeededRng,
  buildDefaultTactics,
  generateLeagueWorld,
  KorfballMatchSimulator,
  playSharpness,
  practiseTactics,
  READY_PLAYS,
  simulateMatch,
  testPlay,
  TUNING,
  type Club,
  type Play,
  type TeamTactics,
} from '../engine';

// Two fixed squads, so the balance check does not depend on how the world is built.
const rng = new SeededRng(21);
const base = generateLeagueWorld(21);
const [a, b] = CLUB_TEMPLATES.slice(0, 2).map((template, i): Club => {
  const roster = createClubRoster(rng, `club-${i + 1}`, template.tier, template.culture);
  return { ...base.clubs[i]!, roster, defaultTactics: buildDefaultTactics(roster) };
}) as [Club, Club];

function withPlays(club: Club, plays: Play[], weight = 3): TeamTactics {
  const t = structuredClone(club.defaultTactics);
  t.playbook = structuredClone(plays);
  for (const vak of ['vak1', 'vak2'] as const) t.vakTactics[vak].plays = plays.map((p) => ({ id: p.id, weight }));
  return t;
}

const total = (seeds: number, tactics?: TeamTactics) => {
  let goals = 0;
  for (let seed = 1; seed <= seeds; seed++) goals += simulateMatch(a, b, { seed }, tactics).homeGoals;
  return goals / seeds;
};

describe('playbook', () => {
  it('runs plays in matches and counts them', () => {
    const result = simulateMatch(a, b, { seed: 3 }, withPlays(a, [...READY_PLAYS]));
    const stats = result.playStats!.home;
    expect(stats.length).toBe(3);
    const sum = (key: 'called' | 'freeShots' | 'goals') => stats.reduce((n, s) => n + s[key], 0);
    expect(sum('called')).toBeGreaterThan(10);
    expect(sum('freeShots')).toBeGreaterThan(0);
    expect(sum('goals')).toBeLessThanOrEqual(sum('freeShots'));
  });

  it('changes nothing for tactics without plays', () => {
    expect(simulateMatch(a, b, { seed: 4 })).toEqual(simulateMatch(a, b, { seed: 4 }, structuredClone(a.defaultTactics)));
    expect(simulateMatch(a, b, { seed: 4 }).playStats!.home).toEqual([]);
  });

  it('runs a called play on the next attack', () => {
    const tactics = withPlays(a, [READY_PLAYS[0]!], 1);
    for (const vak of ['vak1', 'vak2'] as const) delete tactics.vakTactics[vak].plays;
    const sim = new KorfballMatchSimulator(a, b, { seed: 5 }, tactics, b.defaultTactics);
    sim.callPlay('home', READY_PLAYS[0]!.id);
    for (let i = 0; i < 200; i++) sim.step();
    expect(sim.getLiveState().playStats.home[0]!.called).toBe(1);
  });

  it('keeps hand-made exploit plays from breaking the balance', () => {
    const exploit = (spot: { towards: number; side: number }): Play => ({
      id: 'x',
      name: 'x',
      steps: [{ ball: 0, spots: [spot, spot, spot, spot] }],
    });
    const free = total(40);
    for (const spot of [{ towards: -1, side: 0 }, { towards: 2, side: 0 }, { towards: 12, side: 9 }]) {
      expect(total(40, withPlays(a, [exploit(spot)]))).toBeLessThan(free * 1.3);
    }
    for (const play of READY_PLAYS) {
      const goals = total(40, withPlays(a, [play]));
      expect(goals).toBeGreaterThan(free * 0.7);
      expect(goals).toBeLessThan(free * 1.3);
    }
  });

  it('learns a play through practice', () => {
    const club = structuredClone(a);
    const tactics = withPlays(club, [READY_PLAYS[0]!]);
    expect(playSharpness(club, READY_PLAYS[0]!.id)).toBe(0);
    for (let i = 0; i < 40; i++) practiseTactics(club, tactics, TUNING.playbook.matchGain);
    expect(playSharpness(club, READY_PLAYS[0]!.id)).toBe(1);
  });

  it('tests a play against three defences', () => {
    const rows = testPlay(READY_PLAYS[0]!, a, b, 2);
    expect(rows.map((r) => r.defense)).toEqual(['standard', 'front', 'zone_switch']);
    expect(rows.every((r) => r.called > 0)).toBe(true);
  });
});

describe('playbook and line-up rebuilds', () => {
  it('keeps plays when the line-up is picked again', () => {
    const tactics = withPlays(a, [READY_PLAYS[0]!]);
    const rebuilt = buildDefaultTactics(a.roster, tactics);
    expect(rebuilt.playbook).toEqual(tactics.playbook);
    expect(rebuilt.vakTactics.vak2.plays).toEqual(tactics.vakTactics.vak2.plays);
  });
});

import { describe, expect, it } from 'vitest';
import {
  COURT,
  generateLeagueWorld,
  KorfballMatchSimulator,
  RULES,
  simulateMatch,
  validateTeamTactics,
} from '../engine';

describe('IKF Korfball Rules & Invariants', () => {
  const world = generateLeagueWorld(42);
  const home = world.clubs[0]!;
  const away = world.clubs[1]!;

  it('generates valid 2M+2F default tactics for all 20 clubs in both divisions', () => {
    expect(world.clubs).toHaveLength(20);
    expect(world.clubs.filter((c) => c.division === 1)).toHaveLength(10);
    expect(world.clubs.filter((c) => c.division === 2)).toHaveLength(10);
    for (const club of world.clubs) {
      const check = validateTeamTactics(club.roster, club.defaultTactics);
      expect(check.valid, `${club.name}: ${check.errors.join(', ')}`).toBe(true);
    }
  });

  it('rejects illegal gender balance or cross-gender matchups', () => {
    const bad = structuredClone(home.defaultTactics);
    const males = home.roster.filter((p) => p.gender === 'M');
    const females = home.roster.filter((p) => p.gender === 'F');
    // Put 3M + 1F in vak1.
    bad.vak1.playerIds = [males[0]!.id, males[1]!.id, males[2]!.id, females[0]!.id];
    const check = validateTeamTactics(home.roster, bad);
    expect(check.valid).toBe(false);
    expect(check.errors.some((e) => e.includes('2M + 2F'))).toBe(true);

    // Cross-gender matchup check.
    const cross = structuredClone(home.defaultTactics);
    const homeDefMale = home.roster.find(
      (p) => p.gender === 'M' && cross.vak1.playerIds.includes(p.id),
    )!;
    const awayAttFemale = away.roster.find(
      (p) => p.gender === 'F' && away.defaultTactics.vak1.playerIds.includes(p.id),
    )!;
    cross.matchups[homeDefMale.id] = awayAttFemale.id;
    const crossCheck = validateTeamTactics(home.roster, cross, away.roster);
    expect(crossCheck.valid).toBe(false);
    expect(crossCheck.errors.some((e) => e.includes('cross-gender'))).toBe(true);
  });

  it('is strictly deterministic for the same seed', () => {
    const r1 = simulateMatch(home, away, { seed: 1337, recordFrames: true });
    const r2 = simulateMatch(home, away, { seed: 1337, recordFrames: true });

    expect(r1.homeGoals).toBe(r2.homeGoals);
    expect(r1.awayGoals).toBe(r2.awayGoals);
    expect(r1.vakSwaps).toBe(r2.vakSwaps);
    expect(r1.events.length).toBe(r2.events.length);
    expect(r1.frames.length).toBe(r2.frames.length);
    expect(r1.frames[500]).toEqual(r2.frames[500]);
  });

  it('enforces exact 2-goal vak swaps, halftime end switch, valid coordinates, and shot clock bounds', () => {
    const result = simulateMatch(home, away, { seed: 777, recordFrames: true });
    const totalGoals = result.homeGoals + result.awayGoals;
    expect(result.vakSwaps).toBe(Math.floor(totalGoals / RULES.GOALS_PER_VAK_SWAP));

    const vakSwapEvents = result.events.filter((e) => e.type === 'vak_swap');
    expect(vakSwapEvents.length).toBe(result.vakSwaps);
    for (const ev of vakSwapEvents) {
      expect((ev.homeGoals + ev.awayGoals) % RULES.GOALS_PER_VAK_SWAP).toBe(0);
    }

    expect(result.events.some((e) => e.type === 'halftime')).toBe(true);
    expect(result.events.some((e) => e.type === 'fulltime')).toBe(true);

    // Every single recorded spatial frame must obey court bounds, 16 on-court players, and shot clock [0, 25].
    expect(result.frames.length).toBeGreaterThanOrEqual(RULES.TOTAL_REGULATION_SECONDS);
    for (let i = 0; i < result.frames.length; i += 10) {
      const frame = result.frames[i]!;
      expect(frame.players).toHaveLength(16);
      expect(frame.shotClock).toBeGreaterThanOrEqual(0);
      expect(frame.shotClock).toBeLessThanOrEqual(RULES.SHOT_CLOCK_SECONDS);
      for (const p of frame.players) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(COURT.LENGTH);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(COURT.WIDTH);
      }
    }
  });

  it('enforces substitution cap (8) and same-gender substitutions', () => {
    const sim = new KorfballMatchSimulator(home, away, {
      seed: 99,
      autoSubsHome: false,
      autoSubsAway: false,
    });
    const outMaleId = home.defaultTactics.vak1.playerIds.find(
      (id) => home.roster.find((p) => p.id === id)!.gender === 'M',
    )!;
    const benchFemale = home.roster.find(
      (p) =>
        p.gender === 'F' &&
        !home.defaultTactics.vak1.playerIds.includes(p.id) &&
        !home.defaultTactics.vak2.playerIds.includes(p.id),
    )!;
    const benchMale = home.roster.find(
      (p) =>
        p.gender === 'M' &&
        !home.defaultTactics.vak1.playerIds.includes(p.id) &&
        !home.defaultTactics.vak2.playerIds.includes(p.id),
    )!;

    // Cross-gender sub must fail.
    expect(
      sim.substitute({ team: 'home', vak: 'vak1', outPlayerId: outMaleId, inPlayerId: benchFemale.id }),
    ).toBe(false);

    // Valid same-gender sub succeeds.
    expect(
      sim.substitute({ team: 'home', vak: 'vak1', outPlayerId: outMaleId, inPlayerId: benchMale.id }),
    ).toBe(true);

    // Rapidly swap back & forth until hitting cap of 8 total subs.
    let currentOut = benchMale.id;
    let currentIn = outMaleId;
    let count = 1;
    while (count < 12) {
      const ok = sim.substitute({ team: 'home', vak: 'vak1', outPlayerId: currentOut, inPlayerId: currentIn });
      if (!ok) break;
      count++;
      [currentOut, currentIn] = [currentIn, currentOut];
    }
    expect(count).toBe(RULES.MAX_SUBSTITUTIONS);
  });

  it('resolves knockout ties with golden-goal overtime', () => {
    // Search for a seed that produces a tie in regulation between evenly matched clubs.
    const twinA = structuredClone(world.clubs[4]!);
    const twinB = structuredClone(world.clubs[4]!);
    twinB.id = 'club-clone';
    twinB.roster = twinB.roster.map((p) => ({ ...p, id: `clone-${p.id}` }));
    const remap = (id: string) => `clone-${id}`;
    twinB.defaultTactics = {
      ...twinB.defaultTactics,
      vak1: {
        playerIds: twinB.defaultTactics.vak1.playerIds.map(remap) as [string, string, string, string],
        roles: Object.fromEntries(
          Object.entries(twinB.defaultTactics.vak1.roles).map(([k, v]) => [remap(k), v]),
        ),
      },
      vak2: {
        playerIds: twinB.defaultTactics.vak2.playerIds.map(remap) as [string, string, string, string],
        roles: Object.fromEntries(
          Object.entries(twinB.defaultTactics.vak2.roles).map(([k, v]) => [remap(k), v]),
        ),
      },
    };

    let foundTie = false;
    for (let s = 1; s <= 120; s++) {
      const reg = simulateMatch(twinA, twinB, { seed: s, allowDraw: true });
      if (reg.homeGoals === reg.awayGoals) {
        const ko = simulateMatch(twinA, twinB, { seed: s, allowDraw: false });
        expect(ko.wentToOvertime).toBe(true);
        expect(ko.homeGoals).not.toBe(ko.awayGoals);
        expect(Math.abs(ko.homeGoals - ko.awayGoals)).toBe(1);
        foundTie = true;
        break;
      }
    }
    expect(foundTie).toBe(true);
  });
});

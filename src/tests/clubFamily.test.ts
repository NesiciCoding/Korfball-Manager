import { beforeEach, describe, expect, it } from 'vitest';
import {
  advanceWorldToNextSeason,
  callUp,
  callUpSources,
  familyTeams,
  generateLeagueWorld,
  SeededRng,
  squadStrength,
} from '../engine';
import type { Club, LeagueWorld } from '../engine';
import { useGameStore } from '../state/gameStore';
import { playSeason } from './playSeason';

const teamsOf = (world: LeagueWorld) => [...world.clubs, ...(world.affiliates ?? [])];
const teamOf = (world: LeagueWorld, id: string) => teamsOf(world).find((c) => c.id === id)!;

describe('Youth teams and the club pathway', () => {
  beforeEach(() => useGameStore.setState({ activeSave: null, statusMessage: null }));

  it('makes each younger age group weaker than the seniors of the same club', () => {
    const world = generateLeagueWorld(31);
    const average = (suffix: string) => {
      const squads = world.pyramid.teams
        .filter((t) => t.category === suffix && t.number === 1)
        .slice(0, 100);
      return squads.reduce((sum, t) => sum + t.strength, 0) / squads.length;
    };
    expect(average('u19')).toBeLessThan(average('first') - 3);
    expect(average('u17')).toBeLessThan(average('u19') - 3);
    expect(average('u15')).toBeLessThan(average('u17') - 3);

    const [u15, u17, u19, , first] = familyTeams(world.pyramid, 'club-1').map((t) => squadStrength(teamOf(world, t.id)));
    expect(u19!).toBeLessThan(first!);
    expect(u17!).toBeLessThan(u19!);
    expect(u15!).toBeLessThan(u17!);
  });

  it('gives a senior team the squads of its reserve and youth teams', () => {
    const world = generateLeagueWorld(32);
    expect(world.affiliates!.map((c) => c.classId!.split('-')[0])).toEqual(['u15', 'u17', 'u19', 'r']);
  });

  it('moves over-age players up to the next team of the club', () => {
    const world = generateLeagueWorld(33);
    playSeason(world);
    const [u15, u17, u19] = familyTeams(world.pyramid, 'club-1');
    const oldest = (id: string, age: number) => teamOf(world, id).roster.filter((p) => p.age === age).map((p) => p.id);
    const leavers = { u15: oldest(u15!.id, 14), u17: oldest(u17!.id, 16), u19: oldest(u19!.id, 18) };
    expect(leavers.u15.length).toBeGreaterThan(0);
    expect(leavers.u19.length).toBeGreaterThan(0);

    const { world: next, graduates } = advanceWorldToNextSeason(world, new SeededRng(1), { excludeClubId: 'club-1' });
    const where = (id: string) => teamsOf(next).find((c: Club) => c.roster.some((p) => p.id === id))?.id;
    // Full squads keep the better players, so not every leaver finds a place.
    const moved = (ids: string[]) => ids.map(where).filter(Boolean);
    expect(moved(leavers.u15).every((id) => id === u17!.id)).toBe(true);
    expect(moved(leavers.u17).every((id) => id === u19!.id)).toBe(true);
    expect(moved(leavers.u15).length + moved(leavers.u17).length).toBeGreaterThan(0);
    expect(leavers.u19.map(where)).not.toContain(u19!.id);
    for (const p of graduates) expect(where(p.id)).toBe('club-1');
    for (const [team, max] of [[u15!, 14], [u17!, 16], [u19!, 18]] as const) {
      expect(teamOf(next, team.id).roster.every((p) => p.age <= max)).toBe(true);
    }
  });

  it('lets a youth team call up younger players only', async () => {
    const clubId = generateLeagueWorld(34).pyramid.poules['u19-hk'][0]![0]!;
    await useGameStore.getState().startNewCareer({ managerName: 'Coach', clubId, seed: 34 });
    const { world } = useGameStore.getState().activeSave!;
    const sources = callUpSources(world, clubId);
    expect(sources.map((c) => c.classId!.split('-')[0])).toEqual(['u15', 'u17']);

    const managed = world.clubs.find((c) => c.id === clubId)!;
    const gender = sources[1]!.roster[0]!.gender;
    managed.roster.splice(managed.roster.findIndex((p) => p.gender === gender), 1);
    const player = sources[1]!.roster.find((p) => p.gender === gender)!;
    const after = callUp(world, clubId, player.id);
    const result = await useGameStore.getState().callUpPlayer(player.id);
    expect(result.ok).toBe(true);
    for (const w of [after, useGameStore.getState().activeSave!.world]) {
      expect(teamOf(w, clubId).roster.some((p) => p.id === player.id)).toBe(true);
      expect(teamOf(w, sources[1]!.id).roster.some((p) => p.id === player.id)).toBe(false);
    }
  });
});

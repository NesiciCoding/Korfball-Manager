# Dutch indoor pyramid

Engine code: `src/engine/season/pyramid/`. Tests: `src/tests/pyramid.test.ts`.

**Status:** standalone. The game still runs its two 10-club divisions; nothing in the UI, saves or career flow uses this module yet.

## Sources (season 2026-2027)

- [PD-regelingen](https://www.knkv.nl/kennisbank/pd-regelingen/): "Promotie- en degradatieregeling zaalkorfbalcompetitie 2026-2027" (mixed)
- [Reglement van Wedstrijden](https://www.knkv.nl/kennisbank/reglement-van-wedstrijden/), article 11: table order
- [Competitiehandboek](https://www.knkv.nl/kennisbank/competitiehandboek/), 7.4: team numbering
- [Indelingen](https://www.knkv.nl/kennisbank/indelingen/): the published draw, used to check team counts

## Classes

| Ladder | Classes (teams) |
| --- | --- |
| Standard | Korfbal League (10), Korfbal League 2 (10), Hoofdklasse (16), Overgangsklasse (32), 1e (64), 2e (64), 3e (80) |
| Reserve | the same names: 10, 10, 16, 32, 64, 128, 160 |
| U19 | Hoofdklasse (16), Overgangsklasse (32), 1e (64) |
| U17 | Hoofdklasse (32), 1e (64) |
| U15 | Hoofdklasse (32) |

Korfbal League classes are one poule of 10 (18 rounds). All others are poules of 8 (14 rounds).

## Choices the regulation does not make for us

- **3e klasse** has free entry. It is fixed at 80 teams, the size of the 2026-2027 draw.
- **Reserve teams.** The reserve classes hold 420 teams and there are 276 clubs, so every club has a second team and the strongest 144 also have a third.
- **Too many teams.** The regulation says who drops extra only for the reserve Korfbal League 2 and reserve Hoofdklasse. Lower reserve classes use the Hoofdklasse form (worst number 6 first).
- **Wildcards** go to the strongest team without a place. The KNKV judges each request.
- **Deciding matches** for fully level teams are replaced by a fixed order on team id.
- **U15 1e klasse** exists in the regulation but is not included, so U15 Hoofdklasse places are refilled from a pool.
- **Background results** come from a team strength rating. `simulatePyramidSeason` takes a `play` function, so the match engine can supply the managed team's results.

Not modelled: age limits for youth teams, player eligibility between teams (article 21), withdrawals.

## Still to do to make it playable

1. Names and identities for 276 clubs (the generator has about 48).
2. Squads: full player rosters for the managed club and its poule, a rating only for the rest, to keep saves small.
3. Career flow: replace the two divisions, the current play-offs and the promotion play-off.
4. Adapt the cup, Continental Cup, economy, board targets and AI transfers to the levels.
5. League screen for browsing classes and poules.
6. Save migration from format v18.

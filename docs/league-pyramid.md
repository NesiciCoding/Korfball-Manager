# Dutch indoor pyramid

Engine code: `src/engine/season/pyramid/`. Tests: `src/tests/pyramid.test.ts`.

**Status:** used by the game. Tests also in `src/tests/seasonEnd.test.ts`.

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
| U15 | Hoofdklasse (32), 1e (64) |

Korfbal League classes are one poule of 10 (18 rounds). All others are poules of 8 (14 rounds).

## Choices the regulation does not make for us

- **3e klasse** has free entry. It is fixed at 80 teams, the size of the 2026-2027 draw.
- **Reserve teams.** The reserve classes hold 420 teams and there are 276 clubs, so every club has a second team and the strongest 144 also have a third.
- **Too many teams.** The regulation says who drops extra only for the reserve Korfbal League 2 and reserve Hoofdklasse. Lower reserve classes use the Hoofdklasse form (worst number 6 first).
- **Wildcards** go to the strongest team without a place. The KNKV judges each request.
- **Deciding matches** for fully level teams are replaced by a fixed order on team id.
- **Background results** come from a team strength rating. `simulatePyramidSeason` takes a `play` function, so the match engine can supply the managed team's results.

Not modelled: age limits for youth teams, player eligibility between teams (article 21), withdrawals.

## How the game uses it

- `LeagueWorld.pyramid` holds every team and poule. `LeagueWorld.clubs` holds full squads only for the managed team's group: its poule, every poule of its class when the class has play-offs, and both top leagues together.
- Other classes get results from team strength. The same seed is used for the tables on screen and at the end of the season.
- Clubs, names and towns are fictional. The first 20 clubs are the game's original ones.
- The National Cup, Continental Cup and Super Cup exist only at Korfbal League and Korfbal League 2 level.
- Youth squads are below the senior level of their club: U19 6 rating points, U17 12 and U15 18 (`youthHandicap`).
- `LeagueWorld.affiliates` holds full squads for every other team of the managed club. All teams carry the club name with a team number or age group ("Name 1", "Name 2", "Name U19-1"). A team can call up from younger age groups and from lower teams of its own level. Over-age youth players (U19 18, U17 16, U15 14) move up to the next of these teams, youth teams get new young players, and the manager can call players up from teams below theirs. The managed club's academy raises the level of new youngsters in these teams. Youth teams do not trade.
- Only the strongest clubs have youth teams in the pyramid (150 U19, 130 U17 and U15), so small clubs have a shorter pathway.
- A manager moves up by promotion or by accepting a job, which starts next season.
- Saves older than format v19 cannot be loaded.

## Balance that still needs play-testing

Money, wages and job-offer reputation for levels below Korfbal League 2 are first estimates. The five-season economy test covers only the two top leagues.

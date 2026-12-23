# Korfball Manager

Korfball Manager is a browser game about managing an indoor korfball club. You take charge of one of 20 clubs in two divisions, the **Lowlands Premier League** and the **Lowlands Eerste Divisie**, and lead the club through league seasons, the National Cup and the Super Cup.

## Play now

Play the latest build in your browser on GitHub Pages: <https://nesicicoding.github.io/Korfball-Manager/>

The match engine simulates indoor korfball on an official 40 × 20 m court with IKF-style rules: two halves of 25 minutes, 2 male and 2 female players per vak, 2-goal swaps, a 25-second shot clock, free passes, penalties and substitutions. You can watch a live match in the broadcast view or quick-sim a round.

## Features

- **Two divisions with promotion and relegation.** 10 clubs per division play a double round robin of 18 rounds. The top 4 of the Premier League play semi-finals and a Grand Final. The 8th club of the Premier League plays the 3rd club of the Eerste Divisie in a promotion play-off. The bottom two of the Premier League go down.
- **National Cup and Super Cup.** All 20 clubs enter the National Cup. The cup winner meets the league champion in the Super Cup that opens the next season.
- **Continental Cup.** The best domestic clubs (top 6 of the Premier League, top 2 of the Eerste Divisie and the National Cup winner) play 8 guest clubs from other countries in a 16-club knockout. It adds extra matches, bigger crowds, round prizes and a bigger winner prize (€120k vs €30k for the National Cup). The winner enters the season history and the manager trophy case.
- **Tactics.** Pick players for each vak, choose attack and defence styles, set the sliders and pick your free-pass plays. Live matches and quick-sim use the same engine.
- **Squad screen.** Search, ready-made and saved views (needs attention, prospects, expiring and more), line-up swaps from the list, bulk training and renewals, side-by-side comparison and grouping by vak.
- **Squad and training.** Weekly club training focus (balanced, attack, defence, fitness or youth) plus a personal training plan per player, a weekly training report that shows who improved, player form, morale, growth, aging and injuries. Morale rises with wins and match time, falls when good players sit on the bench or the team keeps losing, and low morale hurts form, training and contract talks.
- **Transfers and contracts.** Sign free agents, sell players, and get bids from AI clubs for your players. Players have contracts with an end season, can ask for a higher wage after a strong season, and leave for free when a contract runs out unless you renew it. AI clubs renew or release their own players too.
- **Club economy.** Home match and gate income, attendance based on club tier and facility level, sponsor income, prize money, board bonuses, and player wages that scale with the division.
- **Board and career.** The board sets a league target and a cup target every season. Results change the board confidence. Low confidence gives a warning. Zero confidence means a sacking, after which you can take a job at another club. The manager has a reputation score that grows with wins, targets met and trophies. Bigger clubs offer the manager a job at the end of a season, and the Dashboard shows the manager career record (seasons, titles, cups, win rate).
- **Venue and campus.** Start in a rented municipal hall and field, then lease, buy your field, build your own hall and grow a campus. See it as an isometric drawing or a 3D model. Upgrades raise seats, income, recovery and training within small caps, and a better hall brings a better youth intake.
- **Supporters.** Season tickets, fan mood, community events and merchandise.
- **Calendar and reserves.** Preseason friendlies, a winter break with an optional training camp, and a reserve team that develops young and female players.
- **News and history.** A league news digest, a round review after each round, season awards, honours and records (roll of honour, club honours, all-time top scorers) and past-season tables. The History page shows the club season-by-season record (position, points, top scorer, target result) and a manager career trophy case.
- **Saves.** The game saves to IndexedDB, keeps multiple save slots, exports and imports JSON backups, and migrates older saves to the current format (v18).
- **Themes.** Three visual themes (Warm Indoor Arena, Sleek Tactical Dark Room, Crisp Editorial Daylight), table density options and a gender symbol option.

Match Day has a **3D** switch above the court. A research prototype with a frame rate benchmark opens with `?proto3d` in the address. See [docs/prototypes/3d-match.md](docs/prototypes/3d-match.md).

## Run locally

You need Node.js 20 or newer (tested on Node 22) and npm.

```bash
npm install
npm run dev
```

Open the URL that the terminal shows (by default `http://localhost:5173`). Pick a club, a manager name and a difficulty (easy, normal or hard), then start your career.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run build` | Typecheck and build the production app into `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npm run test` | Run all tests once with Vitest. |
| `npm run test:watch` | Run the tests in watch mode. |
| `npm run typecheck` | Run the TypeScript compiler without building. |

To run the five-season economy test with more seeds:

```bash
ECONOMY_SEEDS=1,2,3,4 npm run test -- src/tests/economy.test.ts
```

## Project structure

```
src/
  engine/       Game logic that does not depend on React
    generator/  Club, name and player generation
    match/      Spatial match engine, set pieces, tactics and commentary
    season/     Career flow, competitions, cup, Super Cup, play-offs, economy, news and honours
  state/        Game store (Zustand) and save persistence and migration
  ui/           React views, layout, pitch canvas and components
  tests/        Vitest test files
```

## Tests

`npm run test` runs 67 tests in 14 files. The suites cover:

- rules and the match engine balance
- the fixture scheduler and the cup
- career flows: wages, contracts, training, injuries, youth intake, AI facility upgrades, promotion and relegation, the promotion play-off, board confidence and sacking, honours and news
- player contracts: end seasons, renewal wage demands after strong seasons, free-agent exits, AI renewals and save migration
- individual training plans: personal player focus overriding the club focus, youth growth and rollover
- player morale: playing time, wins and losses, losing runs, bench time for good players, low-morale form and renewal effects
- manager career: reputation growth, job offers from bigger clubs, accepting or staying, and the manager match record
- club history and trophy case: per-club season records, manager trophies and the saved season history fields
- Continental Cup: draw and international clubs, domestic qualification, knockout progression, prize money, and the winner in history and the manager trophy case
- season-end store flows: the promotion play-off history patch, a sacking and a new job, and the youth intake news
- a five-season economy health check for both divisions, with two seeds by default
- a ten-season player quality soak test: average rating per division, retirements, youth intake and AI squad sizes

## Tech stack

React 19, TypeScript, Vite, Zustand and Tailwind CSS, with Vitest for the tests. There is no backend. Saves and settings stay in the browser, in IndexedDB.

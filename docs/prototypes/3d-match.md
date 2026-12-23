# 3D match view: prototype and decision (issue #40)

**Recommendation: go, but small.** Build it as an optional replay view of the existing 2D match, not as a new engine. Decide again after measuring on real phones.

## What was built

Open the game with `?proto3d` added to the address.

- A scripted, looping 4 against 4 on one half: passes, a missed shot, a rebound, a goal.
- True scale: 40 × 20 m court, korf at 3.5 m on the engine's post positions, ball arcs and jumps in metres.
- Broadcast camera (follows the ball) and orbit camera, high and low quality, top-down 2D fallback.
- It does not touch the match engine, saves or normal screens.

## Measurements

Headless Chromium at 1440 × 900 with **software WebGL (SwiftShader, no GPU)**. These are a floor, not what players will see.

| Setting | Frames per second | Draw calls | Triangles |
|---|---|---|---|
| High (antialiasing, shadows) | 22 | 25 | 3944 |
| Low | 60 | 25 | 3944 |

Three.js adds about 126 kB gzipped, in a separate chunk shared with the venue's 3D view. It is not downloaded until a 3D view is opened.

Not measured: real phones, real GPUs, battery use, a full 8 against 8.

## Measure on your own device

Open the game with `?proto3d` and press **Run 20 s benchmark**. It plays 16 players on high and then low quality, and shows a result you can copy into issue #40. The screen must stay visible.

## Readability

- Height is the clear gain: you can see whether a shot is rising or dropping onto the korf.
- Capsule players read well at this distance, but who is marking whom is easier to see from the top in 2D.
- The ball is small on screen. A real version needs a larger ball or a trail.

## Risks

- The 2D engine has positions on the floor only. Height, jumps and arcs would have to be invented by the renderer, so they could disagree with the commentary.
- Player models and animation are where the cost grows. Capsules are cheap; convincing athletes are not.
- Two match views must be kept in step.

## Effort for a first real version (rough)

1. Drive the scene from real `MatchFrame` data: small to medium.
2. Ball arcs and shot outcomes matched to match events: medium.
3. Simple animated players: large. Skip at first.

## Go / no-go criteria

Go if a mid-range phone holds 30 fps on low quality with 16 players, and testers follow shots at least as well as in 2D. Otherwise keep the 2D view.

## Phone measurement and next step (December 2026)

A phone held a stable 60 fps in all views at both quality settings, so the go criterion on performance is met.

First real version, in the game: Match Day has a 2D/3D switch (2D stays the default) with a TV camera and a free camera. Positions and passes come from the match frames. Shot arcs come from the match events, so a goal always drops through the korf and a miss bounces off the rim to the rebound. Penalties are drawn from the spot. The code is in `src/ui/match3d`.

Still open: animated players, the club's own hall around the court, and whether testers follow shots at least as well as in 2D.

Tester feedback: shots read almost as well as in 2D. The ball was made larger, and the flat rim became a deep basket.

## Players and hall (December 2026)

- Players are jointed figures built in code (`players.ts`, `pose.ts`): they run, face the ball, hold, pass, shoot, rebound and raise an arm to defend. All sixteen share instanced meshes.
- The home club's hall stands around the court (`hall.ts`): stands sized to the seats, the crowd at the real attendance, floor, lamps, scoreboard with the live score, time left and shot clock (also behind each end line) and hospitality balcony from the venue upgrades. Away matches show the host's hall.
- Frame rate with these has not yet been measured on a phone.

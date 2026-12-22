# Venue design record

Issue #30 asked for a design before building the hall and field upgrades. This records what was decided and built. The numbers live in `src/engine/tuning.ts` (`venue`) and `src/engine/season/venue.ts`.

## Answers to the open questions

| Question | Decision |
|---|---|
| Owned or rented? | Both, in steps: municipal rental, own field, club-managed lease, own hall, campus. A rented hall can be upgraded within limits (hall level 3, equipment and court floor). |
| Outdoor matches on the field? | Only preseason friendlies. Weather changes their gate, shooting, interceptions, stamina and injury risk. |
| Is capacity a hard cap? | Yes. Comfort raises demand, but the crowd never exceeds the seats. |
| Visual direction | Isometric 2D first, with a Three.js view behind a 2D/3D toggle. |
| Is Three.js acceptable? | Yes, loaded only when the 3D view is opened. |
| Effect on results | Very small: capped home advantage, more with a full hall and less with an empty one; lights and floor nudge shooting. Money, recovery, injuries and training matter more. |

## Model

- `club.venue`: tenure, part tiers, condition, maintenance, loan and naming choices. Old saves keep `facilityLevel` as the hall level.
- Every part has cost, upkeep, a minimum tenure and capped effects. Building works happen off-season; equipment at any time.
- Higher competitions need a minimum hall level; below it the club pays to hire a bigger hall.

## Delivered

#34 (data and ownership), #35 (2D screen), #36 (3D preview), #37 (lease and owned hall). Effects and campus: #38 and #39. Match simulation in 3D was only prototyped (#40, see `docs/prototypes`).

## Comfort, field and academy

- A run-down hall loses fans. A comfortable hall takes part of the sting out of expensive tickets.
- Changing rooms (hall and field), access and transport, and a storage shed are their own parts.
- A shared ground with a neighbouring club sits between the municipal field and an own field: it allows the first tier of the field parts, and its price counts towards an own field.
- The academy needs a shared or own field for level 2, and a better surface from level 3. Academies that are already higher keep their level.

## Not built

- Blocked home matches during construction: building works only happen off-season, so there is nothing to block.
- A field requirement for the reserve team: clubs already have one from the start, and taking it away would hurt old saves.

# WINDOW 02 — Goat Village (羊村) Full 3D Architecture & Props (7-Hour Mission)

- **Window ID**: `w02`
- **Branch**: `work/w02-goat-village`
- **Worktree**: `.worktrees/w02-goat-village`
- **Exclusive Write Zone**: `src/modules/w02-goat-village/**`, `tests/w02-goat-village/**`, `docs/reports/w02-report.md`

## Mission Goal
Build a jaw-dropping, lovingly faithful, fully enterable & tactical 3D recreation of **羊村 (Goat Village)** inside `POI_BY_ID.goat_village.reservedBounds` (`x ∈ [-260, -80]`, `z ∈ [-200, -20]`, ground `y = 8`)! Every landmark must feel unmistakably like *Pleasant Goat and Big Big Wolf* while playing like an iconic Fortnite POI (multiple entry routes, rooftop battles, enterable interiors, stairs, windows, destructible fences/crates, tactical cover, and rich loot spawns).

## Exact Coordinates (`GOAT_VILLAGE_SITES` from `@contracts/worldAtlas.ts`, y = 8)
- `mainGate`: `(-108, 8, -110)` — Iconic Goat Village Iron Gate + "羊村" Emblem Arch + Electric Fence Perimeter + Twin Guard Watchtowers
- `centralPlaza`: `(-170, 8, -110)` — Cobblestone Plaza + Golden Sheep Founder Statue / Fountain + Village Bell/Clock Tower
- `slowyLab`: `(-170, 8, -158)` — 慢羊羊村长实验室 (Dome/mushroom high-tech lab, rooftop radar/antenna dish, potion shelves, giant blueprint table, glowing invention tubes)
- `school`: `(-216, 8, -110)` — 大肥羊学校 (2-story schoolhouse with bell gable, enterable classroom with rows of desks, podium, green chalkboard, balcony stairs)
- `weslieHouse`: `(-146, 8, -72)` — 喜羊羊小屋 (Sky-blue roof, wind-bell porch, speed-boots trophy shelf, bed, balcony)
- `tibbieHouse`: `(-186, 8, -70)` — 美羊羊小屋 (Pink petal-trim cottage, flower boxes, vanity mirror, garden arch)
- `paddiHouse`: `(-206, 8, -146)` — 懒羊羊小屋 (Cream-yellow cozy cottage with giant ice-cream/cake roof topper, snack pile & hammock)
- `sparkyHouse`: `(-136, 8, -146)` — 沸羊羊小屋 (Orange-brick gym cottage, punching bag, dumbbell rack, basketball hoop outside)
- `jonieHouse`: `(-154, 8, -124)` — 暖羊羊小屋 (Warm coral cottage with sun-porch and potted plants)
- `warehouse`: `(-218, 8, -78)` — 羊村粮仓与物资仓库 (Barn/silo with hay bales, crates, upper loft catwalk, rooftop sniper perch)

## 7-Hour 6-Milestone Roadmap

### M1 (Hour 0–1): Modular Architecture Toolkit & Perimeter Fortress Wall
- Organize `src/modules/w02-goat-village/` cleanly: `villageBuilderUtils.ts`, `perimeterGate.ts`, `centralPlaza.ts`, `slowyLab.ts`, `sheepSchool.ts`, `sheepHouses.ts`, `villageProps.ts`, `index.ts`.
- Build reusable architectural helpers (enterable room builder with door/window cutouts + accurate wall AABB colliders so players can walk THROUGH doors and shoot THROUGH windows, sloped gable/dome roofs, staircases with stepped colliders, procedural painted plaster/shingle/brick CanvasTextures).
- Build the complete circular/octagonal **羊村铁栅栏围墙** (~64m radius around `(-170, -110)`) with electric-blue insulator coils, 4 corner watchtowers with climbable ramps/ladders, and the iconic **羊村大门** (giant iron arch, "羊" crest shield, rotating spotlight, animated pulsing electric fence energy arcs!).

### M2 (Hour 1–2.5): Central Plaza, Clock Tower & 慢羊羊实验室
- Build Central Plaza: radial cobblestone paving, flowerbeds, benches, wooden signpost, central **祖先软绵绵羊雕塑喷泉**, and climbable **羊村钟塔** (rotating clock hands + top sniper deck + launch pad!).
- Build **慢羊羊实验室**: iconic rounded dome laboratory + glass skylight + rotating roof satellite dish + enterable interior with lab benches, glowing cyan/lime beaker tubes, chalkboard equations, and upstairs catwalk!

### M3 (Hour 2.5–4): 大肥羊学校 & 羊村粮仓
- Build **大肥羊学校**: distinctive school entrance porch, bell tower, 2-floor enterable layout, classroom desks/chairs/chalkboard (destructible wooden furniture registered in `ctx.collisions`), wide windows for gunfights, and roof access!
- Build **羊村粮仓与风车谷仓**: tall wooden barn + cylindrical grain silo + animated spinning village windmill + interior hay-bale cover + upper loft loot spot.

### M4 (Hour 4–5.5): 6 Iconic Enterable Sheep Cottages (喜/美/懒/沸/暖/慢)
- Craft all 5 named sheep houses (`weslieHouse`, `tibbieHouse`, `paddiHouse`, `sparkyHouse`, `jonieHouse`) + Slowy's attached residential wing with distinct silhouettes, roof colors, balconies, signature exterior props (pink flowers, snack roof ornament, outdoor basketball hoop, wind chimes), and enterable furnished interiors!
- Every house has at least 2 entrances (front door + back door or rooftop skylight/balcony) for fluid Fortnite CQB combat.

### M5 (Hour 5.5–6.2): Tactical Gameplay Anchors, Destructibles & Animations
- Push 25+ well-placed `ctx.lootAnchors` (floor loot inside houses, glowing chests in Slowy's Lab / School attic / Watchtowers / Warehouse loft, vehicle spawn pad near Main Gate).
- Push 3 tactical `ctx.ziplineAnchors` (e.g., Slowy Lab roof ↔ Watchtower ↔ Clock Tower) and 2 `ctx.launchPads` (e.g., Clock Tower roof & Main Gate rampart).
- Register destructible crates, barrels, wooden fences, and desks into `ctx.collisions` (`destructible_prop`, `wood`/`stone`/`metal`).
- Animate windmill sails, radar dish rotation, electric gate energy flicker, fountain water droplets, and warm cottage window glow!

### M6 (Hour 6.2–7): Verification, Bounds Audit & Unit Tests
- Write comprehensive tests in `tests/w02-goat-village/`:
  - Every mesh and collider stays strictly inside `POI_BY_ID.goat_village.reservedBounds`.
  - Doorways are actually passable (no solid AABB blocking entrance centers!).
  - All 10 `GOAT_VILLAGE_SITES` landmarks exist in scene graph.
  - Loot anchors, ziplines, and launch pads are registered with valid coordinates (`y >= 8`).
- Run `npm run verify:window -- w02` and document full architecture & vertex/drawcall stats in `docs/reports/w02-report.md`.

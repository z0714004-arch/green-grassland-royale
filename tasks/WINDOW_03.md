# WINDOW 03 — Wolf Castle (狼堡) & 5 Wild Grassland Landmarks (7-Hour Mission)

- **Window ID**: `w03`
- **Branch**: `work/w03-wolf-castle`
- **Worktree**: `.worktrees/w03-wolf-castle`
- **Exclusive Write Zone**: `src/modules/w03-wolf-castle/**`, `tests/w03-wolf-castle/**`, `docs/reports/w03-report.md`

## Mission Goal
Build the unforgettable gothic-cartoon **狼堡 (Wolf Castle)** on the SE volcanic crag (`POI_BY_ID.wolf_castle`, `y = 22`) AND build **5 richly modeled tactical POIs** across Green Green Grassland so every drop zone on the 1000m×1000m map feels iconic, enterable, vertical, and packed with Fortnite action!

## Exact Owned POIs & Bounds (from `@contracts/worldAtlas.ts`)
1. **狼堡 (`wolf_castle`)**: `center (210, 22, 165)`, bounds `x ∈ [130, 290], z ∈ [85, 245]`
   - `drawbridge (162, 22, 146)`: Spiked portcullis gatehouse, timber drawbridge over glowing green/purple moat trench, iron chains.
   - `courtyard (188, 22, 156)`: Outer gothic curtain wall with battlements, wolf-banner poles, training dummies, vehicle garage bay for Wolf Steam Car.
   - `mainKeep (215, 22, 168)`: Iconic **giant stylized Wolf-Head Castle Tower** (pointed wolf ears silhouette, glowing amber window eyes, jagged crown parapet!), enterable 3-level interior:
     - Level 1: **煮羊大锅大厅** (Great Banquet Hall with giant bubbling iron cauldron over glowing fire, long dining table, Red Wolf's throne, chandelier, spiral/switchback stairs).
     - Level 2: Balcony ring + Armory + Trophy wall ("抓羊计划表" blackboard!).
     - Level 3 / Roof (`rooftopCannon`, `y = 40`): **屋顶狼堡巨炮台** + catapult + high-ground zipline/launch-pad escape!
   - `wolfLabWing (238, 22, 142)`: **灰太狼发明实验室** (Tesla coils, steam pipes, blueprint desk, failed robot prototypes, glowing vials).
   - `secretTunnelExit (146, 9, 202)`: Hidden cave-arch escape tunnel & rock ramp connecting castle lower dungeon to the hillside!
2. **大风车农场 (`windmill_farm`)**: `(-230, 12, 175)`, bounds `[-290,-170] × [115,235]` — Giant rotating Dutch-cartoon windmill tower (enterable spiral ramp), red farmhouse barn, wheat-field hay stacks, tractor, water tower.
3. **河畔木桥集市 (`river_market`)**: `(30, 3, -15)`, bounds `[-10,70] × [-55,25]` — Colorful merchant stalls with striped awnings, wooden riverside pier/dock, lantern strings, crate stacks, ferry boat.
4. **蘑菇森林营地 (`mushroom_camp`)**: `(185, 10, -190)`, bounds `[130,240] × [-245,-135]` — Giant traversable spotted-mushroom treehouses connected by rope bridges, campfire ring, scout tents, bouncy mushroom launch pads!
5. **狼族前哨站 (`wolf_outpost`)**: `(50, 14, 260)`, bounds `[5,95] × [215,305]` — Fortified iron-spike bunker, radar mast, sandbag trenches, fuel barrels, garage.
6. **悬崖瞭望台 (`cliff_observatory`)**: `(-30, 30, -285)`, bounds `[-75,15] × [-330,-240]` — Dramatic highland telescope dome, glass skywalk deck overlooking the entire 青青草原, jump pad & long-distance zipline down toward the meadow!

## 7-Hour 6-Milestone Roadmap

### M1 (Hour 0–1): Gothic Castle Builder Kit & Wolf Castle Curtain Wall / Drawbridge
- Split cleanly into `castleUtils.ts`, `wolfCastleMain.ts`, `wolfCastleInteriors.ts`, `windmillFarm.ts`, `riverMarket.ts`, `wildLandmarks.ts`, `index.ts`.
- Build Wolf Castle perimeter curtain walls, corner spike turrets, moat & walkable drawbridge, and enterable gatehouse with accurate wall/stair colliders.

### M2 (Hour 1–2.5): Iconic Wolf-Head Main Keep, Boiling Pot Hall & Lab Wing
- Sculpt the unmistakable **Wolf-Head Tower** silhouette (angled stone ears, glowing amber gothic eyes, snout balcony, iron crown spikes) using clean composite geometry.
- Furnish enterable 3-story Great Hall (bubbling cauldron with rising animated green-steam spheres, Red Wolf throne, banners, climbable stairs to level 2 & rooftop cannon deck) and Wolffy's Invention Lab Wing (animated Tesla arcs, spinning gears, steam pipes).
- Add Secret Escape Tunnel archway at `secretTunnelExit`.

### M3 (Hour 2.5–4): 大风车农场 & 河畔木桥集市
- Build `windmill_farm` (animated giant windmill blades, enterable barn with loft, hay bales, water tower, silo, destructible wooden fences).
- Build `river_market` (striped market stalls, wooden pier, moored cartoon rowboat, crates/barrels, lanterns, destructible cover).

### M4 (Hour 4–5.2): 蘑菇森林营地, 狼族前哨站 & 悬崖瞭望台
- Build `mushroom_camp` (giant multi-level walk-on mushroom caps + rope skybridges + tents + glowing spore lanterns + bouncy mushroom launch pads).
- Build `wolf_outpost` (fortified steel bunker, lookout tower, barricades, vehicle pad).
- Build `cliff_observatory` (brass/white cartoon telescope dome, panoramic balcony overlooking Goat Village & Wolf Castle, launch pad).

### M5 (Hour 5.2–6.2): Loot Anchors, Ziplines, Launch Pads & Live Animations
- Register 35+ `ctx.lootAnchors` across Wolf Castle + all 5 POIs (chests, floor loot, vehicle spawn pads at Wolf Castle garage, Windmill Farm, Wolf Outpost).
- Register tactical `ctx.ziplineAnchors` & `ctx.launchPads` (e.g., Wolf Castle Rooftop → Outpost, Cliff Observatory → Central Meadow, Mushroom caps).
- Animate windmill sails, cauldron steam bubbles, flickering castle torches, rotating observatory telescope, waving wolf banners!

### M6 (Hour 6.2–7): Bounds Verification, Perf Optimization & Tests
- Merge static decorative meshes where sensible or reuse materials via `getStylizedMaterial` to keep draw calls lean.
- Write thorough tests in `tests/w03-wolf-castle/`:
  - Verify all 6 owned POIs populate the scene and stay strictly within their `reservedBounds`.
  - Verify Wolf Castle rooftop height, drawbridge collider, and secret tunnel coordinates.
  - Verify loot anchors, ziplines, and launch pads registration.
- Run `npm run verify:window -- w03` and document everything in `docs/reports/w03-report.md`.

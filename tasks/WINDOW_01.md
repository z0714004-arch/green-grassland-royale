# WINDOW 01 — World Terrain, River, Biome Props & Atmosphere (7-Hour Mission)

- **Window ID**: `w01`
- **Branch**: `work/w01-world-terrain`
- **Worktree**: `.worktrees/w01-world-terrain`
- **Exclusive Write Zone**: `src/modules/w01-world-terrain/**`, `tests/w01-world-terrain/**`, `docs/reports/w01-report.md`

## Mission Goal
Transform the 1000m × 1000m **青青草原 (Green Green Grassland)** into a vivid, stylized Fortnite-meets-cartoon world running at 60 FPS: crisp multi-biome terrain faithful to frozen `sampleTerrainHeight(x, z)`, animated Qingqing River with 3 bridges & cliffside waterfall, dirt/cobble road network connecting Goat Village to Wolf Castle and POIs, lush instanced stylized trees/bushes/flowers/boulders/fences (harvestable/destructible!), dynamic sky dome with drifting stylized clouds, and smooth day/night lighting.

## Strict Spatial Rules
- MUST sample exact ground heights via `sampleTerrainHeight(x, z)` from `@contracts/index`.
- NEVER place trees, boulders, or props inside any `POI_ZONES` `flatRadius` (especially `goat_village` and `wolf_castle`) or on top of roads/riverbeds.
- Register harvestable trees/boulders/bushes into `ctx.collisions` with `tag: 'destructible_prop'`, `destructible: true`, `hp`, `material` (`wood` for trees, `stone` for rocks), `ownerWindow: 'w01'`, and listen to `combat:damage` / `build:destroyed` or collider HP drop to animate shrinking/falling & hide destroyed instances!

## 7-Hour 6-Milestone Roadmap

### M1 (Hour 0–1): High-Resolution Stylized Terrain & Road Network
- Split `src/modules/w01-world-terrain/` into `terrainMesh.ts`, `waterSystem.ts`, `foliageSystem.ts`, `skyAtmosphere.ts`, `roadsAndBridges.ts`, `index.ts`.
- Upgrade terrain to 220×220 (or chunked 4×4 LOD terrain tiles) with rich vertex-color + procedural CanvasTexture blending (lush meadow greens, sunlit highland grass, sandy riverbanks, dark volcanic Wolf Crag stone, dirt paths connecting `goat_village`, `river_market`, `windmill_farm`, `wolf_castle`, `mushroom_camp`).
- Ensure seamless normals across chunks and zero z-fighting with POI foundations.

### M2 (Hour 1–2.5): Qingqing River, Waterfalls & 3 Tactical Bridges
- Stylized animated water surface along Qingqing River with subtle flowing wave shimmer, foam edges near riverbanks, and shallow wading stones.
- Build **3 iconic crossing bridges** across Qingqing River (1 central wooden bridge near `river_market`, 1 northern stone arch bridge toward `mushroom_camp`, 1 southern rickety wolf-territory bridge toward `wolf_outpost`) with proper walkable colliders in `ctx.collisions` (`tag: 'building_static'`).
- Add a dramatic perimeter cliff waterfall feeding the river + animated foam spray particles.

### M3 (Hour 2.5–4): Instanced Stylized Foliage, Flowers & Harvestable Props
- Use `THREE.InstancedMesh` (seeded via `SeededRandom`) for:
  - 350+ stylized cartoon pine/oak/mushroom trees (multi-tier rounded canopies in vibrant greens, autumn golds, and dark dead-trees in Wolf Crag) — each registered as a harvestable `wood` destructible prop!
  - 200+ stylized boulders & crystal crag outcrops — registered as harvestable `stone` destructible props!
  - 1,500+ instanced grass tufts, daisies, clovers, bushes, wooden pasture fences, and roadside lanterns/signposts ("← 羊村", "狼堡 →").
- Implement destructible prop feedback: wobble on hit, hide/collapse instance when HP hits 0!

### M4 (Hour 4–5): Sky Dome, Drifting Stylized Clouds & Dynamic Time-of-Day
- Custom stylized gradient sky dome (day sky blue, golden sunset, twilight purple, starry moonlit night) synced to `ITerrainService.setTimeOfDay(hours)`.
- 35+ fluffy cartoon 3D puff-clouds drifting gently overhead at varied altitudes.
- Dynamic sun/moon disc, directional shadow frustum following the active player position so crisp shadows follow you everywhere across the 1000m map!

### M5 (Hour 5–6): Tactical World Connectors & Atmosphere Polish
- Add scenic ziplines (`ctx.ziplineAnchors.push(...)`) and bouncing grassland mushrooms (`ctx.launchPads.push(...)`) connecting elevated ridges (`cliff_observatory`, riverbanks, hills) for high-freedom traversal!
- Add floating pollen/dandelion motes in meadow & dark ash embers in Wolf Crag.
- Profile draw calls (keep W01 under ~35 draw calls total via instancing & geometry merging).

### M6 (Hour 6–7): Comprehensive Tests & Verification
- Add thorough tests in `tests/w01-world-terrain/`:
  - Terrain mesh vertices match `sampleTerrainHeight(x, z)` within tolerance.
  - Zero foliage/boulder placements intrude into `goat_village` or `wolf_castle` `flatRadius`.
  - Bridge colliders span river and support raycast/AABB queries.
  - `setTimeOfDay` updates sun lighting cleanly across 0..24h.
  - Destructible prop damage & removal updates state cleanly.
- Run `npm run verify:window -- w01` and write final handoff notes to `docs/reports/w01-report.md`.

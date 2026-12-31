# Window 01 (w01) Completion Report — World Terrain, River Bridges, Foliage & Atmosphere

- **Branch**: `work/w01-world-terrain`
- **Exclusive Ownership**: `src/modules/w01-world-terrain/**`, `tests/w01-world-terrain/**`, `docs/reports/w01-report.md`
- **Status**: **ALL M1–M6 Milestones Complete & Verified (100% PASS)**

## 1. Architecture & Created Files

| File | Responsibility |
| :--- | :--- |
| `src/modules/w01-world-terrain/geometryUtils.ts` | Zero-dependency `mergeBufferGeometries`, vertex-color tinting, headless-safe procedural `CanvasTexture` factory, and strict POI `flatRadius` / `reservedBounds` spatial guards. |
| `src/modules/w01-world-terrain/terrainMesh.ts` | **M1**: 2×2 chunked high-resolution stylized terrain (`224×224` effective grid, ~4.46m vertex spacing, 4 draw calls) strictly faithful to frozen `sampleTerrainHeight(x, z)` with analytical seamless `sampleTerrainNormal(x, z)`, multi-biome painterly vertex coloring, procedural grass-grain detail texture, and zero-z-fighting road blending. |
| `src/modules/w01-world-terrain/roadsAndBridges.ts` | **M1–M2**: 6-corridor dirt/cobble/wolf-trail road network connecting all 8 POIs (`sampleRoadProximity`) + **3 iconic crossing bridges** across Qingqing River (`w01-bridge-central-wood`, `w01-bridge-north-stone`, `w01-bridge-south-wolf`) with merged stylized geometry (4 draw calls total) and 30 segmented walkable `building_static` AABB colliders in `ctx.collisions`. |
| `src/modules/w01-world-terrain/waterSystem.ts` | **M2**: Animated Qingqing River water mesh with shoreline foam vertex coloring & scrolling procedural wave texture, instanced shallow riverbank wading stones, and a dramatic NE perimeter cliff waterfall with sculpted rock headwall, animated falling water curtain, and rising mist spray particles. |
| `src/modules/w01-world-terrain/foliageSystem.ts` | **M3**: Seeded instanced stylized world dressing strictly skipping every `POI_ZONES` `flatRadius`, major POI `reservedBounds`, roads, and riverbeds: **385** multi-tier cartoon trees (`wood`), **225** faceted boulders & Wolf Crag crystal outcrops (`stone`), **1,150** grass tufts, **480** wildflowers, **180** bushes, pasture fences, and **6** texture-atlased bilingual roadside signposts (`← 羊村`, `狼堡 →`, etc.) with glowing lanterns. Every tree and boulder is registered as `destructible_prop` in `ctx.collisions` with hit wobble, explosion splash support, and collapse/hide animation. |
| `src/modules/w01-world-terrain/skyAtmosphere.ts` | **M4**: Custom GLSL gradient Sky Dome (day/dawn/sunset/starry night), dynamic Sun & Moon discs, **42** drifting 3D puff-clouds (1 `InstancedMesh`), dynamic fog/lighting synced to `ITerrainService.setTimeOfDay(hours)` and `sandbox:command`, plus a texel-snapped player-following directional shadow frustum across the 1000m world. |
| `src/modules/w01-world-terrain/worldConnectors.ts` | **M5**: **6** scenic tactical ziplines pushed to `ctx.ziplineAnchors` with merged anchor towers & catenary cables, **8** bouncy grassland mushrooms pushed to `ctx.launchPads` with playful breathing animation, plus floating meadow pollen motes and rising Wolf Crag ash embers. |
| `src/modules/w01-world-terrain/index.ts` | Orchestrates M1–M5 subsystems, registers `ctx.services.terrain`, handles `sandbox:command`, exposes `getDiagnostics()`, and performs full zero-leak `dispose()`. |
| `tests/w01-world-terrain/worldTerrain.test.ts` | **M6**: Comprehensive Vitest suite covering terrain height/normal accuracy, road proximity & 3-bridge raycast/AABB colliders, strict POI exclusion across all 610+ props, destructible hit wobble / direct harvest collapse / explosion splash, 0–24h lighting & player-following shadow frustum, tactical connectors, draw-call budget (`<= 35`), and clean disposal. |

## 2. Performance & Spatial Metrics

- **Terrain Grid**: `224×224` (2×2 seamless chunks, 4 draw calls, `|vertexY - sampleTerrainHeight| < 1e-4`)
- **Total W01 Renderable Draw Calls**: **32** (strictly within the `<= 35` budget via `InstancedMesh`, texture atlasing, and geometry merging)
- **Destructible Harvestable Props**: `385` trees (`wood`) + `225` boulders/crystals (`stone`) = `610` interactive `destructible_prop` colliders
- **Ambient World Dressing**: `1,150` grass tufts + `480` wildflowers + `180` bushes + pasture fences + `6` bilingual signposts + `42` 3D clouds + `480` ambient/waterfall particles
- **Traversal Anchors**: `3` walkable river bridges (`30` static deck colliders), `6` ziplines (`ctx.ziplineAnchors`), `8` bouncy mushrooms (`ctx.launchPads`)
- **Zero Hot-Loop Allocations**: Pre-allocated `THREE.Vector3` / `Matrix4` / `Quaternion` / `Color` scratch objects and typed arrays in all `update(ctx, dt)` paths.

## 3. Integration Notes for Other Windows

- **W02 / W03**: Zero W01 trees, boulders, bushes, fences, signposts, ziplines, or bounce mushrooms intrude into any `POI_ZONES` `flatRadius` or `goat_village` / `wolf_castle` `reservedBounds`.
- **W05 (Player & Mobility)**: Query `ctx.ziplineAnchors` (6 W01 ziplines) and `ctx.launchPads` (8 W01 bouncy mushrooms); bridge decks are solid `building_static` AABB colliders in `ctx.collisions`.
- **W06 / W07 (Building & Weapons)**: Harvest W01 trees (`material: 'wood'`) and boulders (`material: 'stone'`) either via `ctx.collisions.damageCollider(id, dmg)` directly or via `combat:damage` / `combat:explosion` events — W01 automatically detects both paths to play wobble & collapse animations and hide destroyed instances.
- **W09 / W10 (Sandbox & HUD)**: Call `ctx.services.terrain?.setTimeOfDay(hours)` or emit `sandbox:command` (`update_settings` with `timeOfDayHours`) to drive the sky dome, clouds, fog, sun/moon, and lighting smoothly across 0..24h.

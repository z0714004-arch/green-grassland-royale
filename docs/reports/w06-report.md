# Window 06 Report — Fortnite Free Building, 3×3 Grid Editing & Destructible Environment

- **Window ID**: `w06`
- **Branch**: `work/w06-building-destruction`
- **Status**: Complete (M1–M6 + Deep Polish Pass)

## 1. Architecture & File Breakdown

All code is strictly contained within the authorized write zone:

| File | Responsibility |
| :--- | :--- |
| `src/modules/w06-building-destruction/gridMath.ts` | `4m × 3.6m × 4m` grid snapping, canonical wall edge/interior occupancy keys (preventing duplicate cells and shared-edge overlaps), multi-AABB passable collision decomposition for edited pieces, terrain + `building_static` grounding checks, and material specifications. |
| `src/modules/w06-building-destruction/pieceGeometry.ts` | Procedural `CanvasTexture` generators for Wood planks, Stone bricks, and Riveted Metal (gracefully guarded for jsdom/headless), hologram cyan/red preview builder, 3×3 dynamic geometry builders (Wall, Floor, Ramp/U-Turn, Pyramid/Dorito Roof), progressive build-up scaffold, and 4-tier HP darkening + crack overlays. |
| `src/modules/w06-building-destruction/editSystem.ts` | Real-time `F`-key 3×3 Grid Edit Mode controller with interactive glowing blue/grey/hover tiles, ray-plane tile picking, click-drag selection, Right-Click reset, and canonical shape classification (doors, windows, archways, half-walls, corner triangles, half-floors, half/U-turn ramps, dorito/sloped roofs). |
| `src/modules/w06-building-destruction/structuralGraph.ts` | Adjacency support graph (1D edge / 2D face contact check + ramp slope verification), BFS reachability from grounded anchors, and `0.12s`/hop cascading collapse queue with rescue support if reconnected before crumble. |
| `src/modules/w06-building-destruction/debrisSystem.ts` | Capped (`160` max), shared-geometry pooled debris burst system for placement pops, hit chips, harvesting splinters, and structural collapse crumbles. |
| `src/modules/w06-building-destruction/harvestSystem.ts` | `harvest_pan` melee harvesting on `destructible_prop` and `building_player` with floating blue critical weak-spot ring (`2×` crit damage + `2×` Wood/Stone/Metal via `harvest:gained`), plus `combat:explosion` radial destruction handler. |
| `src/modules/w06-building-destruction/prefabs.ts` | Instant Sandbox prefabs (`tower_1x1`, `ramp_rush`, `mini_fort`) and normalized versioned JSON `exportBlueprintJson()` / `importBlueprintJson()` (with legacy array compatibility). |
| `src/modules/w06-building-destruction/index.ts` | `IGameModule` + `IBuildingService` orchestrator, `Q`/`Z`/`X`/`C`/`V`/`R`/`T`/`F` controls, hold-Left-Click turbo-building (`0.06s` cadence), `sandbox:command` listener, and clean `dispose()`. |
| `tests/w06-building-destruction/building.test.ts` | Comprehensive Vitest unit & integration suite covering M1–M6 and edge cases. |

## 2. Milestones Delivered (M1–M6)

- **M1 — Grid Math, Hologram & Turbo-Build**: Exact `4m × 3.6m × 4m` snapping, canonical occupancy keys allowing full 1×1 boxes (4 walls + floor + ramp) while rejecting duplicate/shared-edge walls, live translucent cyan/red hologram ghost preview with wireframe outline, `Q`/`Z`/`X`/`C`/`V`/`R`/`T` controls, hold-Left-Click turbo-building, and 10-material cost deduction (respecting `ctx.sandboxSettings.infiniteMaterials`).
- **M2 — Procedural Materials, Build-Up & Damage Feedback**: Cached `256×256` procedural `CanvasTexture`s for Wood/Stone/Metal (fallback-safe in jsdom), progressive build-up starting at `30%` HP and scaling/regenerating to `100%` over `1.2s / 2.2s / 3.5s`, hit wobble animation, and 4-tier HP crack/darkening feedback.
- **M3 — Real-Time `F`-Key 3×3 Grid Editing**: Interactive glowing 3×3 tile overlay on player-owned pieces with click/drag tile toggling, Right-Click reset, `F` confirm, and dynamic rebuild of both 3D geometry and multi-AABB passable `ctx.collisions` entries. Sub-colliders (`pieceId#n`) automatically route weapon damage back to the parent piece.
- **M4 — Structural Integrity Graph (BFS) & Explosions**: Grounded anchors (terrain elevation + `building_static` contact) feed a real-time adjacency graph; destroying supports triggers BFS hop-by-hop cascading collapse (`0.12s`/hop) with debris bursts and `build:destroyed` events. `combat:explosion` applies distance-attenuated radial `buildingDamage` to all builds and `destructible_prop`s in blast radius.
- **M5 — Harvesting Weak-Spots, Prefabs & Blueprint JSON**: `harvest_pan` spawns a pulsing blue critical weak-spot ring on hit props/builds (`2×` damage & `2×` Wood/Stone/Metal yield via `harvest:gained`); rich prefabs (`tower_1x1` 17 pcs, `ramp_rush` 12 pcs, `mini_fort` 21 pcs) and normalized JSON export/import round-trip preserving all `editMask`s.
- **M6 — Verification & Stress Tests**: Tested multi-story collapse, 12-piece skybridge cascade with zero leaked colliders, doorway/archway/half-floor/half-ramp raycast passability, weak-spot crits, radial explosions, prefab spawning, and JSON round-trip.

## 3. Inter-Module Integration Notes

- **W07 (Weapons)**: `damagePiece` resolves both canonical IDs (`build-1`) and edited multi-AABB sub-collider IDs (`build-1#0`), so hitscan/projectile hits against edited pillars/lintels work automatically while shots through open doorways/windows pass cleanly.
- **W08 (AI Bots)**: `ctx.services.building.placePiece(...)` works seamlessly for AI panic-walls/ramps using the same grid snapping and structural graph.
- **W09 / W10 (Sandbox & HUD)**: Listens to `sandbox:command` (`spawn_prefab`, `export_builds`, `import_builds`) and publishes non-breaking live state (`buildKind`, `buildMaterial`, `buildRotationQuarter`, `buildEditing`) on `player.meta`.

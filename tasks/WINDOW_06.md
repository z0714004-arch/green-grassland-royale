# WINDOW 06 — Fortnite Free Building, Editing & Destructible Environment (7-Hour Mission)

- **Window ID**: `w06`
- **Branch**: `work/w06-building-destruction`
- **Worktree**: `.worktrees/w06-building-destruction`
- **Exclusive Write Zone**: `src/modules/w06-building-destruction/**`, `tests/w06-building-destruction/**`, `docs/reports/w06-report.md`

## Mission Goal
Deliver a **crisp, ultra-responsive, high-freedom Fortnite building & destruction engine**: translucent blueprint snapping preview (`4m × 3.6m × 4m` grid), Wall / Floor / Ramp / Pyramid Roof pieces, **real-time `F`-key 3×3 Grid Editing** (cut doorways, windows, archways, half-walls, diagonal half-floors, spiral ramps!), Wood/Stone/Metal materials with procedural textures & progressive construction animations, **structural support graph with cascading collapse** when base pieces break, harvesting/pickaxe damage on world props, and Sandbox instant prefabs + JSON blueprint save/load!

## 7-Hour 6-Milestone Roadmap

### M1 (Hour 0–1): Grid Math, Blueprint Hologram & Precision Placement
- Split `src/modules/w06-building-destruction/` into `gridMath.ts`, `pieceGeometry.ts`, `editSystem.ts`, `structuralGraph.ts`, `harvestSystem.ts`, `prefabs.ts`, `index.ts`.
- Live translucent cyan/red hologram ghost mesh when `player.isBuildingMode === true` showing exact snapped position, piece type (`Z` Wall / `X` Floor / `C` Ramp / `V` Roof), rotation (`R` 90°), and material (`T` Wood/Stone/Metal).
- Turbo-building: hold Left-Click while moving/turning to place continuous walls/ramps seamlessly!
- Deduct 10 material per piece (unless `ctx.sandboxSettings.infiniteMaterials === true`).

### M2 (Hour 1–2.5): Procedural Materials, Progressive Build-Up & Damage Cracks
- Generate rich procedural CanvasTextures for **Wood** (warm timber planks & nails), **Stone** (stacked grey blocks & mortar), **Metal** (riveted steel plates & welds).
- Progressive build animation (piece starts at 30% HP and builds up to 100% over 1.2s/2.2s/3.5s with scaling/wireframe-to-solid transition and subtle particle burst).
- Visual HP degradation (darken/crack overlay & wobble on bullet/explosion/pickaxe hits).

### M3 (Hour 2.5–4): Real-Time Fortnite 3×3 Grid Editing (`F` Key)
- Pressing `F` while looking at any player-owned build piece enters **Edit Mode**: displays interactive 3×3 glowing blue edit tiles overlaid on the piece!
- Click/drag tiles to toggle cutouts, press `F` again to confirm (or Right-Click to reset), generating real passable geometry + updated `ctx.collisions` AABBs:
  - Wall: Center Doorway, Side Doorway, Single/Double Window, Low Half-Wall, Archway, Corner Triangle!
  - Floor: Half-Floor, Corner Balcony cutout!
  - Ramp: Half-Ramp, U-Turn Stair!
  - Roof: Dorito/Sloped Roof variants!

### M4 (Hour 4–5.2): Structural Integrity Graph & Cascading Collapse
- Maintain an adjacency support graph connecting every `BuildPieceState` to grounded anchor pieces (touching terrain or `building_static`).
- Whenever a piece is destroyed (by weapons, explosions, or harvesting), run BFS from grounded pieces: any disconnected floating island cascades and crumbles piece-by-piece over 0.12s hops with debris bursts & `build:destroyed` events!
- Subscribe to `combat:explosion` to apply radial `buildingDamage` to all builds & destructible props in blast radius!

### M5 (Hour 5.2–6.2): Harvesting Feedback, Sandbox Prefabs & Blueprint JSON
- Enhance melee harvesting (`harvest_pan` hitting `destructible_prop` or `building_player`): floating blue critical weak-spot ring that doubles harvest damage & grants bonus Wood/Stone/Metal (`harvest:gained` event)!
- Implement rich `spawnPrefab` presets (`tower_1x1` 3-story fort with ramps & roof parapet, `ramp_rush` reinforced 4-step ramp/wall/floor push, `mini_fort` 2×2 Goat-Village bunker) and clean `exportBlueprintJson()` / `importBlueprintJson()`.

### M6 (Hour 6.2–7): Stress Tests & Verification
- Tests in `tests/w06-building-destruction/`: grid snapping, duplicate-cell rejection, edit masks updating passability, BFS structural collapse of unsupported upper floors, explosion radial destruction, JSON export/import round-trip.
- Run `npm run verify:window -- w06` and complete `docs/reports/w06-report.md`.

# AGENTS.md — Mandatory Rules for 10-Window Parallel Autonomous Codex Development

You are one of **10 autonomous Codex agents** developing **Green Grassland Royale (青青草原大乱斗)** simultaneously for a **7-hour long-horizon sprint**. Follow every rule below with zero exceptions so all 10 branches merge with **0 conflicts**.

## 1. Ironclad File Ownership Law (ZERO EXCEPTIONS)

When assigned Window `wXX` (e.g., `w01` through `w10`) on branch `work/wXX-<slug>`, you may **ONLY create, edit, or delete files inside**:

1. `src/modules/wXX-<slug>/**`
2. `tests/wXX-<slug>/**`
3. `docs/reports/wXX-report.md`

### Strictly FORBIDDEN to Modify (FROZEN on `main`)
- `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/style.css`
- `src/contracts/**`
- `src/core/**`
- `src/app/**`
- `scripts/**`
- `AGENTS.md`, `ARCHITECTURE.md`, `README.md`, `tasks/**`
- Any other window's directory (`src/modules/wYY-*`, `tests/wYY-*`, `docs/reports/wYY-report.md`)

**NEVER** install new npm packages. Everything you need (`three`, `@types/three`, `vitest`, `jsdom`, `vite`) is already installed.
**NEVER** import files from another window's module folder (`@modules/wYY-...`). Communicate ONLY via `@contracts/*`, `@core/*`, `ctx.services.*`, `ctx.events`, `ctx.collisions`, `ctx.combatants`, `ctx.lootAnchors`, `ctx.ziplineAnchors`, and `ctx.launchPads`.

## 2. World Coordinate & Spatial Guarantees

- Coordinate system: **Right-handed Y-up**, `1 unit = 1 meter`, map spans `[-500, +500]` on X and Z.
- Ground elevation is ALWAYS computed by the frozen deterministic function `sampleTerrainHeight(x, z)` from `@contracts/index`.
- Respect `POI_ZONES` and `reservedBounds` in `src/contracts/worldAtlas.ts`:
  - **W01** owns terrain mesh, river, roads, natural foliage/rocks OUTSIDE `goat_village` and `wolf_castle` building footprints (always skip placing trees/rocks inside any `POI_ZONES` `flatRadius` except designated parks!).
  - **W02** places all Goat Village architecture strictly within `POI_BY_ID.goat_village.reservedBounds` (`x ∈ [-260, -80]`, `z ∈ [-200, -20]`, ground `y = 8`).
  - **W03** places Wolf Castle strictly within `wolf_castle.reservedBounds` and secondary POIs within their own `reservedBounds`.

## 3. Visual Quality & Engineering Standards

- **Art Direction**: Vibrant, crisp cartoon-PBR ("Fortnite meets Pleasant Goat & Big Big Wolf"). Bright grass greens, sky blues, warm plaster & wood for Goat Village; dramatic gothic dark slate, crimson/purple accents, iron spikes & glowing potion vats for Wolf Castle.
- **No External Binary Asset Dependencies**: All 3D models, textures, and audio must be 100% procedural TypeScript (`THREE.BufferGeometry`, composite meshes, `CanvasTexture`, `InstancedMesh`, Web Audio API) so the build is self-contained, fast, and Git-friendly.
- **Performance Budget**: Target 60 FPS across the integrated 10-module game.
  - Use `THREE.InstancedMesh` for repeated items (grass tufts, trees, fence posts, rocks, bullets, roof tiles).
  - Share materials via `getStylizedMaterial` from `@core/index` or module-level material caches; avoid creating new `THREE.Material` or `THREE.Vector3` objects inside `update(ctx, dt)` hot loops!
  - Dispose temporary geometries/materials when destroying dynamic objects.
- **Strict TypeScript**: `tsconfig.json` enforces `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noUncheckedIndexedAccess: true`. Keep zero TS warnings/errors at all times.

## 4. 7-Hour Long-Horizon Autonomous Execution Protocol

Do NOT stop after implementing a bare-minimum prototype. Work methodically through all **6 Milestones (M1–M6)** defined in your `tasks/WINDOW_XX.md` brief:

1. **Read** `ARCHITECTURE.md`, `src/contracts/*`, `src/core/*`, and your `tasks/WINDOW_XX.md` completely first.
2. **Design & Modularize** cleanly inside `src/modules/wXX-<slug>/` (split into focused sub-files — do not dump 3,000 lines into a single `index.ts`).
3. **Checkpoint after EVERY Milestone (M1..M6)**:
   - Write/expand unit & integration tests under `tests/wXX-<slug>/`.
   - Run `npm run verify:window -- wXX` (runs ownership check + `tsc --noEmit` + `vitest` + `vite build`).
   - Fix every single failure before moving on.
   - Commit with a clear message: `feat(wXX): M<n> - <milestone summary>`.
   - Update `docs/reports/wXX-report.md` with completed features, geometry/perf metrics, and integration notes.
4. **If a milestone finishes early**, do a **Deep Polish & Freedom Pass**: enrich architectural interiors, add interactive props/easter eggs, refine procedural textures, tune game feel, add edge-case tests, and optimize draw calls until your module feels truly AAA-indie quality.
5. **Final Handoff**: Ensure `git status` is clean, `npm run verify:window -- wXX` passes 100%, and `docs/reports/wXX-report.md` is complete.

# Window 02 Engineering Report — Goat Village (羊村) Full 3D Architecture & Props

- **Window ID**: `w02`
- **Branch**: `work/w02-goat-village`
- **Exclusive Write Zone**: `src/modules/w02-goat-village/**`, `tests/w02-goat-village/**`, `docs/reports/w02-report.md`
- **Spatial Envelope**: Strictly inside `POI_BY_ID.goat_village.reservedBounds` (`x ∈ [-260, -80]`, `z ∈ [-200, -20]`, plateau `y = 8`)

---

## 1. Module Architecture

All Goat Village geometry, textures, colliders, animations, and tactical anchors are cleanly modularized under `src/modules/w02-goat-village/`:

| File | Milestone | Responsibility |
| :--- | :---: | :--- |
| `villageBuilderUtils.ts` | M1 | Reusable enterable room builder (`buildEnterableRoom`), real wall door/window cutouts (`buildWallWithOpenings`) with automatic passable doorway audit tracking, stepped climbable staircases (`buildSteppedStairs`), floor slabs with stairwell holes (`buildFloorSlab`), gable roofs with walkable roof-tier colliders (`buildGableRoof`), procedural cartoon-PBR `CanvasTexture` generators (plaster, shingles, brick, wood planks, cobblestone, chalkboard, signs, clock dial; jsdom-safe), and anchor registration helpers. |
| `perimeterGate.ts` | M1 | 16-segment octagonal/curved **羊村铁栅栏围墙** (`InstancedMesh` posts, iron pickets, glowing blue insulator coils), iconic **羊村铁门 (`mainGate`)** with twin turreted gatehouse pillars, open folded double iron gates, sky-blue arch, **"羊村"** plaque, golden **"羊"** horned crest shield, climbable rampart bridge, rotating guard spotlight, animated electric fence pulses, 2 flanking sally-ports, and 4 climbable corner watchtowers (NE/SE/SW/NW). |
| `centralPlaza.ts` | M2 | Radial cobblestone **羊村广场 (`centralPlaza`)** with connecting boulevards, flowerbeds, 4 destructible park benches, village directional signpost, centerpiece **祖先软绵绵羊雕塑喷泉** with `InstancedMesh` animated water droplets (36 particles), and climbable 3-tier **羊村钟塔** (`(-184, 8, -124)`) featuring interior switchback stairs up to a `y = 17.0` sniper & launch deck, swinging golden bell, and 4 animated rotating clock faces. |
| `slowyLab.ts` | M2 | **慢羊羊实验室 (`slowyLab`)** featuring a 14m × 12m enterable laboratory hall (3 entrances), interior stairs to the roof terrace (`y = 12.8`), white/mint geodesic dome with glowing skylight, animated rotating rooftop radar dish, central blueprint workbench with floating hologram crystal, 4 animated bubbling cyan/lime beaker tubes, green equations chalkboard, potion shelves, and covered-breezeway connected **慢羊羊村长起居侧翼**. |
| `sheepSchool.ts` | M3 | 2-story enterable **大肥羊学校 (`school`)** with East columned porch, bell gable cupola with swinging brass bell, classroom podium, green chalkboard, 6 destructible wooden desk-and-chair sets, interior staircase to 2F library & East balcony overlooking the plaza, and exterior roof access; plus **羊村粮仓与风车谷仓 (`warehouse`)** with double-door grain barn, interior hay-bale cover, climbable upper loft (`y = 11.4`), cylindrical grain silo, and animated 4-blade **羊村大风车**. |
| `sheepHouses.ts` | M4 | All 5 named enterable Sheep Cottages (`weslieHouse`, `tibbieHouse`, `paddiHouse`, `sparkyHouse`, `jonieHouse`), each with distinct silhouettes, dual entrances (`>= 2` doors), shuttered shoot-through windows, glowing attic windows, furnished destructible interiors, and signature IP props (Weslie's wind-bell porch, trophy shelf & lookout balcony; Tibbie's pink garden rose arch, flower boxes & vanity mirror; Paddi's giant swirled ice-cream/cupcake roof topper, hammock & snack counter; Sparky's brick gym, outdoor basketball court/hoop, swaying punching bag & dumbbell rack; Jonie's coral sun-porch, potted sunflowers & tea table). |
| `villageProps.ts` | M5 | Instanced street lanterns (16 lamps), instanced wildflower clusters (20), scattered destructible tactical cover (crates, barrels, picket fences), **28 `ctx.lootAnchors`**, **3 `ctx.ziplineAnchors`** with 3D pylons & tensioned cables, **2 `ctx.launchPads`** with pulsing jump-pad rings, and ambient cottage window glow animation. |
| `index.ts` | M1–M6 | Exports `createW02GoatVillageModule(): IGameModule`, orchestrates M1–M5 initialization, executes zero-allocation per-frame animations in `update(ctx, dt)`, automatically hides destructible prop meshes when removed from `ctx.collisions`, exposes `w02Audit` metadata, and implements clean `dispose()`. |

---

## 2. Architecture, Collision & Gameplay Metrics

- **Landmarks Built**: 10 / 10 `GOAT_VILLAGE_SITES` (`mainGate`, `centralPlaza`, `slowyLab`, `school`, `weslieHouse`, `tibbieHouse`, `paddiHouse`, `sparkyHouse`, `jonieHouse`, `warehouse`) + Slowy's attached residential wing + Clock Tower + 4 corner watchtowers.
- **Passable Doorways Audited**: **26** real cut-out doorways verified with `0` blocking colliders in `CollisionRegistry`.
- **Climbable Verticality**: 60+ stepped stair colliders across Main Gate rampart, 4 Watchtowers, Clock Tower (2 flights), Slowy Lab, School (1F→2F & 2F→Roof), Warehouse loft, and Weslie's balcony.
- **Destructible Props**: **54** interactive `destructible_prop` entries (`wood` & `metal`) synchronized live with `ctx.collisions` removal.
- **Instanced Geometry Groups**: **8** `THREE.InstancedMesh` batches (perimeter posts, pickets, electric coils, fountain water droplets, street lantern poles/bulbs, wildflower stems/petals) + shared material & procedural texture caches.
- **Gameplay Anchors**:
  - **28 `ctx.lootAnchors`**: 10 high-tier `chest`, 16 `floor`, 2 `vehicle` spawn pads near Main Gate.
  - **3 `ctx.ziplineAnchors`**: Clock Tower ↔ Slowy Lab roof, Slowy Lab roof ↔ NE Watchtower, Clock Tower ↔ School 2F Balcony.
  - **2 `ctx.launchPads`**: Clock Tower Sniper Deck (`y = 17.12`, impulse `(14, 24, 6)`) and Main Gate Rampart Bridge (`y = 15.32`, impulse `(24, 22, 0)`).

---

## 3. Verification & Integration Notes

- **Vitest Suite (`tests/w02-goat-village/goatVillage.test.ts`)**: 7 comprehensive test suites covering all 10 landmarks, strict `reservedBounds` audit across every `Mesh`, `InstancedMesh` instance, and `ColliderEntry`, passable doorway AABB & raycast checks, window shoot-through raycasts, dual-entrance cottage checks, breezeway connectivity, anchor counts/coordinates, destructible collision sync, live animations, and `dispose()` cleanup.
- **Full Gate (`node scripts/verify-window.mjs w02`)**:
  - Ownership Guard: **PASS** (0 forbidden files touched)
  - TypeScript Strict Check (`tsc --noEmit`): **PASS**
  - Vitest Suite (`vitest run`): **PASS** (12 / 12 tests across 2 test files)
  - Vite Production Build (`vite build`): **PASS**
- **Integration Compatibility**: Zero cross-window imports; communicates strictly via `@contracts/index`, `@core/index`, `ctx.scene`, `ctx.collisions`, `ctx.lootAnchors`, `ctx.ziplineAnchors`, and `ctx.launchPads`.

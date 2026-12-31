# Window 03 Report — Wolf Castle (狼堡) & 5 Wild Grassland Landmarks

- **Window ID**: `w03`
- **Branch**: `work/w03-wolf-castle`
- **Exclusive Ownership**: `src/modules/w03-wolf-castle/**`, `tests/w03-wolf-castle/**`, `docs/reports/w03-report.md`
- **Status**: ALL Milestones M1–M6 Complete & Verified (`node scripts/verify-window.mjs w03` PASS)

## 1. Architecture & File Breakdown

| File | Responsibility |
| :--- | :--- |
| `src/modules/w03-wolf-castle/castleUtils.ts` | Shared build context (`W03BuildContext`), procedural `CanvasTexture` generator with headless fallback, shared cartoon-PBR material palette, bottom-anchored `addBox` / `addCylinder` / `addWallWithDoorway` / `addStaircase`, `InstancedMesh` batchers, launch pad & zipline builders, zero-alloc animation registries |
| `src/modules/w03-wolf-castle/wolfCastleMain.ts` | M1: Wolf Castle outer gothic curtain walls, climbable parapet wall-walks, 4 corner spiked turrets with waving banners, glowing green/purple moat trench, walkable drawbridge with iron chains, spiked portcullis gatehouse, Wolf Steam Car garage bay, sheep-target training dummies, "抓羊铁笼" cage easter egg |
| `src/modules/w03-wolf-castle/wolfCastleInteriors.ts` | M2: Giant stylized **Wolf-Head Main Keep** (pointed wolf ears rising to `y=54`, glowing amber window eyes + brow ridges, projecting snout balcony + fangs + iron whiskers, jagged brass/iron crown), enterable 3-level interior (L1 **煮羊大锅大厅** with animated bubbling cauldron, Red Wolf crimson throne + golden frying pan trophy, banquet table, hanging chandelier; L2 Armory mezzanine balcony + procedural **"抓羊计划表"** chalkboard; L3 **屋顶狼堡巨炮台** at `y=40` with sweeping mega-cannon, siege catapult, cannonball stack, launch pad & zipline), **灰太狼发明实验室** (twin pulsing Tesla coils, spinning wall gears, copper steam pipes, glowing potion vials, failed sheep-catcher robot prototype), and **秘密逃生通道** cave-arch portal + climbable hillside rock ramp at `WOLF_CASTLE_SITES.secretTunnelExit` |
| `src/modules/w03-wolf-castle/windmillFarm.ts` | M3: **大风车农场** — giant rotating 4-blade Dutch-cartoon windmill tower with enterable base & climbable balcony deck, enterable red farmhouse barn with climbable hayloft, grain silo, wooden water tower, stylized green farm tractor, scarecrow, golden hay bale stacks, destructible wooden pasture fences |
| `src/modules/w03-wolf-castle/riverMarket.ts` | M3: **河畔木桥集市** — walkable parabolic arched wooden bridge spanning directly across the Qingqing River channel (`z = -12..+17`), 6 colorful striped-awning merchant stalls on the dry NW plaza, wooden riverside pier/dock with stairs down to water level, bobbing moored cartoon rowboat on `WATER_LEVEL (-1.5)`, overhead festoon lantern strings, destructible crates & barrels |
| `src/modules/w03-wolf-castle/wildLandmarks.ts` | M4: **蘑菇森林营地** (4 giant multi-level walk-on spotted mushrooms, walkable rope skybridges, campfire ring + log benches, 3 scout tents, instanced glowing fairy mushrooms, 3 cyan bouncy mushroom launch pads), **狼族前哨站** (enterable fortified iron-spike steel bunker with glowing war-map table, rotating radar mast, watchtower zipline landing deck, vehicle garage canopy, sandbag barricades & red fuel barrels), **悬崖瞭望台** (enterable white/brass observatory hall with spinning astrolabe, rotating brass telescope dome, cantilevered translucent cyan Glass Skywalk overlooking 青青草原 with brass spyglasses, jump pad & long meadow zipline) |
| `src/modules/w03-wolf-castle/index.ts` | Module assembly, zero-allocation `update(ctx, dt)` animation loop, destructible visual-collider synchronization, complete geometry/collider cleanup in `dispose()` |
| `tests/w03-wolf-castle/wolfCastle.test.ts` | Comprehensive Vitest suite covering all 6 POIs, strict `reservedBounds`, enterability/walkability raycasts, loot/zipline/launchPad contracts, animations, destructibles, `InstancedMesh` batching, and `dispose()` cleanup |

## 2. Spatial & Gameplay Integration Summary

- **Owned POIs (6/6 strictly inside `reservedBounds`)**:
  1. `wolf_castle` (`[130, 290] × [85, 245]`, `y = 22`, rooftop `y = 40`)
  2. `windmill_farm` (`[-290, -170] × [115, 235]`, `y = 12`)
  3. `river_market` (`[-10, 70] × [-55, 25]`, `y = 3`, river water `y = -1.5`)
  4. `mushroom_camp` (`[130, 240] × [-245, -135]`, `y = 10`)
  5. `wolf_outpost` (`[5, 95] × [215, 305]`, `y = 14`)
  6. `cliff_observatory` (`[-75, 15] × [-330, -240]`, `y = 30`)
- **Loot Anchors (`ctx.lootAnchors`)**: **39** total (`ownerWindow: 'w03'`) across all 6 POIs — 11 chests, 23 floor spawns, 2 high-ground supply spots, and **3 vehicle spawn pads** (Wolf Castle garage, Windmill Farm yard, Wolf Outpost garage).
- **Tactical Ziplines (`ctx.ziplineAnchors`)**: **3** descending high-ground lines:
  - Wolf Castle Rooftop (`207.5, 42.4, 178.5`) → Wolf Outpost Watchtower (`64, 21.5, 246`)
  - Cliff Observatory Skywalk (`-30, 32.4, -253.5`) → Central Meadow North Ridge (`-38, 7.0, -130`)
  - Mushroom Camp Tall North Cap (`183, 22.6, -204`) → River Market Plaza (`42, 6.2, -32`)
- **Launch Pads (`ctx.launchPads`)**: **6** total (Wolf Castle Rooftop, Windmill Farm Balcony, Cliff Observatory Terrace, plus 3 bouncy cyan mushroom pads at Mushroom Camp).
- **Destructible Props**: **35+** tagged `destructible_prop` across all 6 POIs (crates, barrels, hay bales, training dummies, sheep cage, barn/farm tractor, scarecrow, market stalls, sandbag trenches, fuel barrels, banquet table, robot prototype, tents, log benches), automatically hidden when W06/W07 destroys their collider.

## 3. Performance & Verification

- **Draw-Call Hygiene**: Shared materials via `getStylizedMaterial` + cached procedural `CanvasTexture`s; **7 `InstancedMesh` batches** (castle merlons, castle iron spikes, farm fence posts, market stall posts, giant mushroom cap spots, mini glowing fairy mushrooms, outpost perimeter spikes).
- **Zero-Allocation Hot Loop**: `update(ctx, dt)` mutates pre-indexed transforms directly with clamped `dt` (no per-frame `Vector3` / material / geometry allocations).
- **Verification Gates (`node scripts/verify-window.mjs w03`)**:
  - Ownership Guard: PASS (0 violations)
  - TypeScript Strict Check (`tsc --noEmit`): PASS (0 errors)
  - Vitest Suite: PASS (2 test files, 14 tests — 9 W03 tests + 5 core contract tests)
  - Vite Production Build: PASS

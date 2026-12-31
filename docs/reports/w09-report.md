# Window 09 Report — Game Modes (BR / TDM / Creative Sandbox) & Net Protocol

- **Window**: `w09`
- **Branch**: `work/w09-modes-rules`
- **Scope**: `src/modules/w09-modes-rules/**`, `tests/w09-modes-rules/**`, `docs/reports/w09-report.md`

## Completed Milestones (M1–M6)

### M1: Mode Director Architecture & Match State Machine (`modeDirector.ts`, `index.ts`)
- Modularized W09 into 7 focused modules: `modeDirector.ts`, `airshipBus.ts`, `stormSystem.ts`, `supplyDrops.ts`, `tdmControl.ts`, `sandboxDirector.ts`, `netProtocol.ts`, plus public entry `index.ts`.
- Implemented full lifecycle state machine (`menu` → `airship_drop` → `active` → `victory` / `defeat`) for all 3 modes (`battle_royale`, `tdm`, `sandbox`).
- Emits typed events (`match:start`, `match:snapshot`, `storm:updated`, `supply:drop`, `match:end`, `hud:toast`, `audio:play`) and cleanly disposes all listeners, meshes, geometries, materials, and textures.

### M2: 3D Flying 慢羊羊天空飞艇 (Airship Bus) & Skydive Drop (`airshipBus.ts`)
- Procedural 3D sheep-themed Slowy Sky Airship featuring woolly blimp hull, sprout grass leaf on crest, curved golden horns & glasses, 4 tail stabilizer fins, hanging glowing-window wooden gondola, fluttering striped banner flag, and twin counter-rotating spinning propellers.
- Cruises linearly across the 1000m 青青草原 map at `y = 145` during `airship_drop`.
- Local player rides inside the gondola and presses `Space` at any moment (or auto-ejects at end of flight path) to skydive; glider auto-deploys at/below `y = 45` emitting `player:gliderToggled` and `audio:play: 'glider_open'`.

### M3: 5-Phase Shrinking Storm Ring & Glowing 3D Purple Dome (`stormSystem.ts`)
- 5-stage Battle Royale storm schedule (`520m → 320m → 180m → 85m → 30m → 0m`, DPS `1 → 2 → 5 → 8 → 15`) with deterministic seeded inner safe-zone centers clamped inside playable terrain.
- Semi-transparent glowing 3D violet storm cylinder wall (`DoubleSide`, additive shimmer, animated UV scroll, pulsing opacity), glowing ground boundary rim, and cyan/white next-safe-zone preview ring.
- Applies periodic 1 Hz storm damage to combatants outside `currentRadius` (respecting `godMode`), emitting `combat:damage`, `audio:play: 'storm_warning'`, and `combat:eliminated` on lethal ticks.

### M4: Parachute Supply Drops & TDM Capture Beacons (`supplyDrops.ts`, `tdmControl.ts`)
- **Parachute Supply Drops**: Spawns every 45s in BR inside the safe zone (and on demand); glowing blue crate suspended under a swaying striped parachute with tall sky-beam beacon. On landing, collapses parachute, activates pooled rising smoke flare puffs, pushes a `supply` `LootAnchor`, spawns legendary world loot, and emits `supply:drop`. Approaching player claims legendary weapon +50 shield +150 Wood/Stone/Metal (`chest:opened`).
- **TDM (羊族 vs 狼族)**: 3 glowing 3D Capture Beacons (`羊村大门信标`, `河畔木桥集市信标`, `狼堡吊桥信标`) with animated crystal obelisks, halos, capture radius rings, and sky beams flipping between Neutral, Sheep-Blue, Wolf-Crimson, and Contested-Amber. Awards kill (+1) and beacon-hold score ticks up to 30 points, with 4s respawn loop at faction bases and 3s spawn invulnerability.

### M5: Creative Sandbox Director & Net Delta Protocol (`sandboxDirector.ts`, `netProtocol.ts`)
- **Sandbox Director**: Handles all 10 `SandboxCommand` variants (`spawn_weapon`, `spawn_vehicle`, `spawn_bot`, `clear_bots`, `teleport_poi`, `switch_character`, `spawn_prefab`, `update_settings` with `gravityScale` clamped `[0.2, 2.0]` & `timeOfDayHours` synced to `terrain.setTimeOfDay`, `export_builds`, `import_builds`) plus continuous enforcement of `godMode`, `infiniteMaterials`, and `botAutoRespawn`.
- **Net Protocol**:
  - Deterministic quantized `NetDeltaPacket` builder (`createNetDeltaPacket`).
  - Zero-loss JSON (`encodeNetDeltaJson` / `decodeNetDeltaJson`) and compact binary `GGR1` (`encodeNetDeltaBinary` / `decodeNetDeltaBinary`) codecs.
  - Delta compression (`computeDeltaPatch` / `applyDeltaPatch`), world state applier (`applyNetDelta`), client prediction input queue (`NetInputQueue`), snapshot interpolation buffer (`SnapshotInterpolationBuffer`), and pluggable `INetTransport` (`WebSocketNetTransport` + `LoopbackNetTransport`).

### M6: Automated Verification & Test Suite (`tests/w09-modes-rules/`)
- **Test Suites**:
  - `tests/w09-modes-rules/battleRoyale.test.ts` (6 tests): airship cruise/eject/auto-glider, auto-eject + menu transition, 5-phase storm shrink & damage & godMode, timed supply drops & pickup, BR Victory Royale & Defeat, IGameModule baseline boot.
  - `tests/w09-modes-rules/tdmAndSandbox.test.ts` (4 tests): TDM capture beacons + kill scoring to 30 + 4s respawn + 3s spawn invulnerability, contested beacon pause + Wolf victory/player defeat, sandbox bot auto-respawn, all 10 `SandboxCommand` variants & continuous enforcement.
  - `tests/w09-modes-rules/netProtocol.test.ts` (5 tests): JSON & binary `GGR1` round-trip, delta compression/reconstruction, `applyNetDelta` with local-player guard, `NetInputQueue` & `SnapshotInterpolationBuffer`, live `LoopbackNetTransport` streaming via `ModeDirector`.
- **Verification**: Ownership Guard, TypeScript Strict Check (`tsc --noEmit`), Vitest Suite (20/20 total tests passing, 15 new W09 tests), and Vite Production Build all PASS 100%.

## Performance & Integration Notes
- Zero per-frame `THREE.Vector3` or `THREE.Material` allocations inside `update(ctx, dt)` hot loops.
- Shared stylized materials via `getStylizedMaterial` and shared geometries across supply drops and TDM beacons.
- Full `dispose()` cleanup for all owned geometries, materials, procedural canvas textures, and event listeners.
- All cross-module calls use optional chaining on `ctx.services.*` for full resilience during standalone testing and 10-window integration.

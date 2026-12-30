# WINDOW 09 — Game Modes (BR / TDM / Creative Sandbox) & Net Protocol (7-Hour Mission)

- **Window ID**: `w09`
- **Branch**: `work/w09-modes-rules`
- **Worktree**: `.worktrees/w09-modes-rules`
- **Exclusive Write Zone**: `src/modules/w09-modes-rules/**`, `tests/w09-modes-rules/**`, `docs/reports/w09-report.md`

## Mission Goal
Own the complete **game loop, world rules, extreme-freedom Creative Sandbox director, and future-ready Multiplayer Net Protocol**! Make all 3 modes deeply playable and replayable:
1. **青青草原大逃杀 (Battle Royale)** — 3D flying **慢羊羊天空飞艇 (Airship Bus)** cruising across 青青草原 so the player chooses when to jump (`Space`) & skydive anywhere, 5-phase shrinking glowing purple **Storm Dome**, timed **Parachute Supply Drops** with smoke flares, alive counter, and **Victory Royale** celebration!
2. **羊狼大作战 (Village vs Castle TDM)** — 羊族 (Goat Village) vs 狼族 (Wolf Castle), first faction to 30 eliminations (or capturing 3 grassland control beacons: 羊村大门 / 河畔集市 / 狼堡桥头) wins, with 4s respawn & spawn invulnerability!
3. **无限自由沙盒 (Creative Sandbox)** — Ultimate high-freedom playground: toggle Infinite Mats / Infinite Ammo / God Mode / Gravity Slider (0.2x Moon Jump to 2.0x Heavy) / Time-of-Day (Dawn/Noon/Sunset/Night), instant POI teleport, instant character skin swap, spawn weapons/vehicles/AI squads/building prefabs, and JSON build blueprint export/import!
4. **Multiplayer Protocol Adapter (`netProtocol.ts`)** — Clean deterministic state snapshot/delta codec + optional WebSocket transport interface ready for Phase-2 online play.

## 7-Hour 6-Milestone Roadmap

### M1 (Hour 0–1): Mode Director Architecture & Match State Machine
- Split `src/modules/w09-modes-rules/` into `modeDirector.ts`, `airshipBus.ts`, `stormSystem.ts`, `supplyDrops.ts`, `tdmControl.ts`, `sandboxDirector.ts`, `netProtocol.ts`, `index.ts`.
- Clean lifecycle transitions (`menu` → `airship_drop` → `active` → `victory` / `defeat`) emitting `match:start`, `match:snapshot`, `storm:updated`, `match:end`, and `hud:toast` notifications.

### M2 (Hour 1–2.5): 3D Flying 慢羊羊飞艇 (Battle Bus) & Skydive Drop
- Build a charismatic 3D procedural **慢羊羊天空飞艇** (giant sheep-themed blimp with spinning twin propellers, hanging gondola, banner flags) that flies linearly across the 1000m map at `y = 145` during `airship_drop`!
- Player rides along the airship flight path and presses `Space` at ANY moment to eject (`isGliding = true` auto-deploy below `y = 45`), letting them drop right onto Goat Village, Wolf Castle, or any landmark!

### M3 (Hour 2.5–4): Multi-Phase Shrinking Storm Ring & Visual Purple Dome
- 5-stage Battle Royale storm schedule (Radius `520m → 320m → 180m → 85m → 30m → 0m`) with randomized inner safe-zone centers inside the map!
- Render a dramatic, semi-transparent glowing **3D Storm Cylinder Wall** (pulsing purple/violet barrier with vertical shimmer shader/opacity) so players can clearly see the approaching storm wall from across 青青草原!
- Apply periodic storm damage to any combatant outside `currentRadius` (respecting `godMode`), emitting `combat:damage` & `audio:play: 'storm_warning'`.

### M4 (Hour 4–5.2): Parachute Supply Drops & TDM Capture Beacons
- **Supply Drops**: Every 45s in BR (or on demand), spawn a glowing blue crate suspended under a colorful striped parachute descending slowly toward a random spot inside the safe zone, with a tall sky-beam beacon & landing smoke puff! Emits `supply:drop` on touchdown!
- **TDM Mode**: Build 3 glowing Capture Beacons (羊村广场外 / 河畔木桥集市 / 狼堡吊桥前) that flip Sheep-Blue or Wolf-Crimson when contested, awarding score ticks + kill score to 30 points + smooth respawn loop!

### M5 (Hour 5.2–6.2): Ultimate Freedom Sandbox Director & Net Delta Codec
- Wire ALL `SandboxCommand` variants (`spawn_weapon`, `spawn_vehicle`, `spawn_bot`, `clear_bots`, `teleport_poi`, `switch_character`, `spawn_prefab`, `update_settings`, `export_builds`, `import_builds`) cleanly with toast feedback!
- Implement `netProtocol.ts`: compact binary/JSON delta encoder/decoder, input-command queue buffer, and pluggable `INetTransport` WebSocket skeleton (`serializeNetDelta()`, `applyNetDelta()`, interpolation buffer) cleanly decoupled from local play.

### M6 (Hour 6.2–7): Mode Rules & Protocol Unit Tests
- Tests in `tests/w09-modes-rules/`:
  - BR storm shrinks through all 5 phases, shrinks radius monotonically, damages combatants outside radius.
  - BR victory triggers when only player survives; defeat triggers when player eliminated.
  - TDM tracks sheep vs wolf scores accurately and triggers victory at target score.
  - Sandbox commands update gravity/time/godMode/infiniteAmmo and teleport accurately.
  - `netProtocol` round-trips `NetDeltaPacket` with zero data loss.
- Run `npm run verify:window -- w09` and write `docs/reports/w09-report.md`.

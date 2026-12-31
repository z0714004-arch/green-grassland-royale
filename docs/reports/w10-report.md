# Window 10 Report — Stylized HUD, Tactical Map, Sandbox Drawer, Procedural Audio & QA

- **Window ID**: `w10`
- **Branch**: `work/w10-hud-audio-qa`
- **Status**: Complete (M1–M6 implemented and verified)

## 1. Completed Milestones (M1–M6)

### M1: Scoped Design System, Main/Pause Menu & Scoreboard
- **Files**: `src/modules/w10-hud-audio-qa/styles.ts`, `catalog.ts`, `mainMenu.ts`
- Injected scoped `<style id="w10-hud-styles">` with Fortnite-inspired skewed badges, crisp Chinese + English typography, glassmorphic dark-navy panels, and strict `pointer-events` discipline (passive overlays stay `pointer-events: none`; modals enable `.w10-interactive` only while open and release pointer lock cleanly).
- Built Main/Pause Menu (`Esc` toggle or `ctx.services.hud.showMenu`) featuring:
  - 3-mode selector (`大逃杀 / Battle Royale`, `羊狼团竞 / TDM`, `无限自由沙盒 / Unlimited Sandbox`)
  - All 9 iconic Sheep & Wolf character cards from `CHARACTER_ROSTER` with faction badges and signature colors
  - Master Volume slider, Mute toggle, BGM toggle, Mouse Sensitivity slider, and Controls Quick-Reference cheat-sheet
- Added live `Tab` Scoreboard overlay sorting combatants by alive status and eliminations.

### M2: Live Combat HUD, Hotbars & Juicy Hit Feedback
- **File**: `src/modules/w10-hud-audio-qa/combatHud.ts`
- Top-center/top-right: Alive counter, Kills badge, Storm phase/shrinking countdown pill, TDM Sheep-vs-Wolf score bar, Airship drop prompt, animated Toast banner stack, and auto-expiring 5-entry Killfeed with weapon icons & headshot badges.
- Bottom-left: Layered Shield (cyan) & Health (green/critical red) bars with smooth damage-trail transition, player character/faction header, live status tags (Building/Gliding/Aiming/God Mode/Infinite Ammo), and Vehicle Speedometer (`km/h`).
- Bottom-right: Wood/Stone/Metal counters (`∞` in infinite materials mode), Build Piece bar (`Z` Wall / `X` Floor / `C` Ramp / `V` Roof + `T`/`F`/`R` hints), and 6-slot Rarity Weapon Hotbar with rarity-colored glow borders and active slot highlight.
- Center reticle: Dynamic 4-tick expanding Crosshair (`weapon:fired` bloom, ADS tighten, build-mode tint), crisp white Hitmarker & gold/red Headshot burst + floating damage pop, and directional red Damage Arc computed from attacker angle relative to player yaw.

### M3: Real-Time 2D Canvas Minimap & `M`-Key Fullscreen Tactical Map
- **File**: `src/modules/w10-hud-audio-qa/minimap.ts`
- Pre-renders 青青草原 elevation contours, biome coloring, and Qingqing River once into a cached `200×200` offscreen canvas via `sampleTerrainHeight` and `sampleBiome` (gracefully guarded when jsdom/headless lacks 2D canvas).
- Composites live Storm safe-zone exterior + dashed white next-zone circle, all 8 labeled POIs (`羊村`, `狼堡`, `青青大草坪`, `河畔木桥集市`, `大风车农场`, `蘑菇森林营地`, `狼族前哨站`, `悬崖瞭望台`), Supply Drops, teammates/combatants, rotated local player arrow, and click-to-ping markers with toast notification.

### M4: `B`-Key High-Freedom Sandbox Creative Toolbox Drawer
- **File**: `src/modules/w10-hud-audio-qa/sandboxDrawer.ts`
- Slide-in drawer (`B` key or `ctx.services.hud.toggleSandboxPanel`) emitting **all 10 `SandboxCommand` variants**:
  - 8 POI one-click teleports (`teleport_poi`)
  - 9 Character instant swaps (`switch_character`)
  - 14 Weapons & gadgets with 5-tier rarity picker (`spawn_weapon`)
  - 2 Drivable vehicles (`sheep_buggy`, `wolf_steam_car`) (`spawn_vehicle`)
  - AI squad spawner (9 characters × 2 factions, +1 / +5 `spawn_bot` & `clear_bots`)
  - 3 Building prefabs (`tower_1x1`, `ramp_rush`, `mini_fort`) (`spawn_prefab`) + Blueprint JSON modal (`export_builds` / `import_builds`)
  - Live rules toggles (`godMode`, `infiniteMaterials`, `infiniteAmmo`, `botAutoRespawn`) and sliders (`gravityScale` 0.25x–2.0x, `timeOfDayHours` 0h–24h) (`update_settings`)

### M5: 100% Procedural Web Audio Engine & Adaptive BGM
- **File**: `src/modules/w10-hud-audio-qa/audioEngine.ts`
- Zero external audio dependencies; uses Web Audio API with a shared pre-generated white-noise buffer and graceful silent fallback when `AudioContext` is absent (jsdom/headless).
- Exhaustive `Record<AudioEventId, SynthPatch>` covering **all 28 `AudioEventId`s** (AR, Shotgun, SMG, Sniper, RPG, Minigun, Freeze Gun, resonant inharmonic Frying Pan *CLANG!*, footsteps across grass/wood/stone/metal, jump, glider, reload, hitmarker, headshot, elimination, explosion, build place/edit/break, chest open, shield drink, launch pad, storm warning, victory fanfare, UI click) with spatial distance attenuation.
- Toggleable procedural Grassland/Combat synth BGM loop with clean mute/volume/dispose lifecycle.

### M6: QA Overlay (`F3`/`F4`), Victory/Defeat Screen & Verification Tests
- **Files**: `src/modules/w10-hud-audio-qa/qaOverlay.ts`, `index.ts`, `tests/w10-hud-audio-qa/*`
- `F3` live performance monitor (FPS sparkline, frame time, draw calls, triangles, combatants, colliders, builds, world coords & biome, audio status) + 0.5s `debug:metrics` EventBus telemetry.
- `F4` Photo Mode hides all HUD layers (`.w10-photo-mode`) and enables smooth `WASD`/`QE`/mouse free-cam with automatic camera restore on exit.
- Victory ("大吉大利，青青草原第一！") and Defeat ("下次一定回来！") summary overlays on `match:end` with Play Again & Back to Menu actions.

## 2. Integration Notes
- Registered services: `ctx.services.hud` (`IHudService`) and `ctx.services.audio` (`IAudioService`).
- Subscribed events: `audio:play`, `weapon:fired`, `combat:damage`, `combat:eliminated`, `hud:toast`, `match:snapshot`, `storm:updated`, `supply:drop`, `loot:picked`, `harvest:gained`, `match:end`, `sandbox:command`.
- Emitted events: `match:start`, `sandbox:command`, `hud:toast`, `debug:metrics`.
- Typing guard prevents `M`/`B`/`Tab`/`F3`/`F4` from firing while focused inside `<input>`/`<textarea>`/`<select>`.
- All DOM nodes, `<style>` tags, window listeners, timers, and Web Audio contexts are cleaned up cleanly in `dispose()`.

## 3. Verification Results
- Command: `node scripts/verify-window.mjs w10`
- Ownership Guard: PASS (`0 violations`)
- TypeScript Strict Check (`tsc --noEmit`): PASS (`0 errors`)
- Vitest Suite (`vitest run`): PASS (`3 test files`, `14 tests passed` — `9` W10 jsdom tests + `5` core contract tests)
- Vite Production Build (`vite build`): PASS (`dist/assets/index-*.js` built cleanly)
